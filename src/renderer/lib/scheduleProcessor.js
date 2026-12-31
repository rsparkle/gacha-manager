import {
    DAY,
    isDateOnly,
    localDate,
    parseClock,
    shiftDate,
    toDateKey,
    weekdayOf,
    zonedInstant,
} from '../../shared/serverTime.js';
import {
    currentPatchIndex,
    isDated,
    patchEndDate,
    patchSecondPhaseDate,
    patchSettings,
    patchStartDate,
    settingsClock,
} from '../../shared/patches.js';
import { slugify } from '../../shared/format.js';

export const OTHERS = 'Others';
export const OTHERS_COLOR = '#A07CC5';

const INDEPENDENT_TYPES = { release: 'Release', livestream: 'Livestream' };
const INDEPENDENT_UTC_OFFSET = 8;
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^\d{2}:\d{2}$/;

export function createScheduleProcessor(GAME_CONFIG, INDEPENDENT_EVENTS = []) {
    const CLOCKS = Object.fromEntries(
        Object.entries(GAME_CONFIG).map(([game, data]) => [game, settingsClock(game, data)]),
    );

    function defaultImg(game) {
        return `games/${slugify(game)}_default.webp`;
    }

    function characterImg(game, name) {
        return `characters/${slugify(game)}_${slugify(name)}.webp`;
    }

    function gameImg(game, version) {
        return `games/${slugify(game)}_${version}.webp`;
    }

    function livestreamImg(game, version) {
        return `games/${slugify(game)}_${version}_livestream.webp`;
    }

    function getPhaseCharacters(patchData, phase) {
        return (patchData.phase_characters?.[phase] ?? []).filter(Boolean);
    }

    function withNote(patch, kind) {
        const note = patch?.notes?.[kind];
        return typeof note === 'string' && note ? { note } : {};
    }

    function formatCharacterLabel(characters) {
        return characters.join(' & ');
    }

    function buildTimeline(game, gameData, clock, server, now) {
        const globalAt = (dateKey, minutes) => zonedInstant(dateKey, minutes, clock.globalOffset);

        const settingsOf = (patch) => patchSettings(gameData, patch);
        const clockOf = (patch) => settingsClock(game, settingsOf(patch));

        const openAt = (dateKey, patchClock) =>
            globalAt(
                dateKey,
                patchClock.maintenance.first_phase.startMinutes + patchClock.maintenance.first_phase.durationMinutes,
            );

        const secondPhaseAt = (dateKey, patchClock) => {
            const zone = patchClock.secondPhase.scope === 'server' ? clock.servers[server].zone : clock.globalOffset;

            return zonedInstant(dateKey, patchClock.secondPhase.minutes, zone);
        };

        const patches = gameData.patches;
        const current = currentPatchIndex(gameData, now);
        const currentVersion = patches[current].version;

        const imgsFor = (version, index) => [
            ...new Set([
                gameImg(game, version),
                ...(index > current ? [gameImg(game, currentVersion)] : []),
                defaultImg(game),
            ]),
        ];

        const entries = [];
        let startConfirmed = true;

        for (const [index, patch] of patches.entries()) {
            if (!isDated(patch)) break;

            if (index > current) {
                startConfirmed = startConfirmed && Boolean(patches[index - 1].is_version_duration_confirmed);
            }

            const start = patchStartDate(patch);
            const second = patchSecondPhaseDate(patch);
            const successor = patches[index + 1] ?? null;
            const patchClock = clockOf(patch);

            entries.push({
                index,
                patch,
                successor,
                settings: settingsOf(patch),
                clock: patchClock,
                successorSettings: successor && settingsOf(successor),
                successorClock: successor && clockOf(successor),
                relation: Math.sign(index - current),
                start,
                second,
                end: patchEndDate(patch),
                open: openAt(start, patchClock),
                secondPhase: secondPhaseAt(second, patchClock),
                startConfirmed,
                imgs: imgsFor(patch.version, index),
            });
        }

        const last = entries.at(-1);
        const following = last && patches[last.index + 1];
        const upcoming =
            following && !isDated(following)
                ? {
                      index: last.index + 1,
                      patch: following,
                      open: openAt(last.end, clockOf(following)),
                      startConfirmed: last.startConfirmed && Boolean(last.patch.is_version_duration_confirmed),
                      imgs: imgsFor(following.version, last.index + 1),
                  }
                : null;

        return { globalAt, secondPhaseAt, entries, upcoming, imgsFor, now };
    }

    function getLivestreamDateKey(gameData, anchorDate, overrideDate = null) {
        if (overrideDate) return overrideDate;

        if (gameData.livestream.schedule === 'hoyo') {
            const weekLater = shiftDate(anchorDate, 7);
            return shiftDate(weekLater, (5 - weekdayOf(weekLater) + 7) % 7 || 7);
        }

        if (gameData.livestream.schedule === 'distance') {
            return shiftDate(anchorDate, gameData.livestream.distance);
        }

        return anchorDate;
    }

    function livestreamKeyFor(entry) {
        const settings = entry.successorSettings;
        const override = settings.livestream.date;

        if (!settings.livestream.is_predictable && !override) return null;

        const anchor = settings.livestream.schedule === 'hoyo' ? entry.second : entry.start;
        const overrideKey =
            override && !isDateOnly(override)
                ? toDateKey(localDate(new Date(override), settings.global_utc_offset))
                : override;

        return getLivestreamDateKey(settings, anchor, overrideKey);
    }

    function buildCharacterTrailers(game, gameData, timeline) {
        if (!gameData.character_trailer) return {};

        const { globalAt } = timeline;
        const characterTrailers = {};

        for (const entry of timeline.entries) {
            const { patch, settings, clock } = entry;
            const phases = [
                { phaseKey: 'phase1', date: entry.start, characters: getPhaseCharacters(patch, '1') },
                { phaseKey: 'phase2', date: entry.second, characters: getPhaseCharacters(patch, '2') },
                ...(patch.special_phases ?? []).map(({ date, characters }, index) => ({
                    phaseKey: `special${index + 1}`,
                    date,
                    characters,
                })),
            ];

            for (const { phaseKey, date, characters } of phases) {
                if (characters.length === 0) continue;

                const groups =
                    characters.length > 1
                        ? characters.map((name, index) => ({
                              key: `${phaseKey}_${index + 1}`,
                              characters: [name],
                              daysBefore: characters.length - 1 - index,
                          }))
                        : [{ key: phaseKey, characters, daysBefore: 0 }];

                for (const group of groups) {
                    const label = `${formatCharacterLabel(group.characters)} Trailer`;
                    const rumored = label.includes('?');
                    const dateKey = shiftDate(date, -settings.character_trailer.distance - group.daysBefore);

                    characterTrailers[`v${patch.version}_trailer_${group.key}`] = {
                        date: globalAt(dateKey, clock.trailerMinutes),
                        type: 'trailer',
                        portrait: !rumored,
                        label,
                        title: label,
                        imgFiles: rumored ? entry.imgs : [characterImg(game, group.characters[0]), ...entry.imgs],
                        confirmed: false,
                        ...withNote(patch, 'trailer'),
                    };
                }
            }
        }

        return characterTrailers;
    }

    function phaseReleaseEvents(game, gameData, entry, { phaseDate, phaseNum, baseKey, confirmed }) {
        const { patch } = entry;
        const characters = getPhaseCharacters(patch, phaseNum);
        const version = patch.version;
        const isPhase1 = phaseNum === '1';
        const title = isPhase1 ? version : `${version} 2nd Phase`;
        const labels = { title, version, ...(!isPhase1 && { shortTitle: `${version} P2` }) };
        const note = withNote(patch, isPhase1 ? 'release' : 'second_phase');
        const events = {};

        if (characters.length > 1) {
            for (const character of characters) {
                events[`${baseKey}_${slugify(character)}`] = {
                    date: phaseDate,
                    type: 'release',
                    portrait: true,
                    label: `${character} Release`,
                    ...labels,
                    imgFiles: [characterImg(game, character), ...entry.imgs],
                    confirmed,
                    ...note,
                };
            }
        } else if (characters.length === 1) {
            const [character] = characters;
            events[baseKey] = {
                date: phaseDate,
                type: 'release',
                portrait: true,
                label: isPhase1
                    ? `${gameData.abbr} ${version} - ${character} Release`
                    : `${gameData.abbr} ${version} 2nd Phase - ${character} Release`,
                ...labels,
                imgFiles: [characterImg(game, character), ...entry.imgs],
                confirmed,
                ...note,
            };
        } else {
            events[baseKey] = {
                date: phaseDate,
                type: isPhase1 ? 'release' : 'phase',
                portrait: false,
                label: `${gameData.abbr} ${version}${isPhase1 ? ' Release' : ' Second Phase'}`,
                ...labels,
                imgFiles: [gameImg(game, version), defaultImg(game)],
                confirmed,
                ...note,
            };
        }

        return events;
    }

    function buildPhaseReleaseEvents(game, gameData, timeline) {
        const now = timeline.now.getTime();
        const releaseEvents = {};

        for (const entry of timeline.entries) {
            const { patch, relation, startConfirmed } = entry;
            const durationConfirmed = Boolean(patch.is_version_duration_confirmed);

            Object.assign(
                releaseEvents,
                phaseReleaseEvents(game, gameData, entry, {
                    phaseDate: entry.open,
                    phaseNum: '1',
                    baseKey: `v${patch.version}_release`,
                    confirmed: relation <= 0 || startConfirmed || entry.open.getTime() <= now,
                }),
                phaseReleaseEvents(game, gameData, entry, {
                    phaseDate: entry.secondPhase,
                    phaseNum: '2',
                    baseKey: `v${patch.version}_secondPhase`,
                    confirmed:
                        relation < 0 || entry.secondPhase.getTime() <= now || (startConfirmed && durationConfirmed),
                }),
            );
        }

        return releaseEvents;
    }

    function buildUpcomingRelease(game, gameData, timeline) {
        const { upcoming } = timeline;

        if (!upcoming || upcoming.patch.show_patch === false) return {};

        return phaseReleaseEvents(game, gameData, upcoming, {
            phaseDate: upcoming.open,
            phaseNum: '1',
            baseKey: `v${upcoming.patch.version}_release`,
            confirmed: upcoming.startConfirmed || upcoming.open.getTime() <= timeline.now.getTime(),
        });
    }

    function buildSpecialPhaseEvents(game, gameData, timeline) {
        const specialEvents = {};

        for (const entry of timeline.entries) {
            const { patch } = entry;
            const confirmed = patch.special_phase_confirmed ?? true;
            const note = withNote(patch, 'special_phase');

            for (const [index, { date, characters }] of (patch.special_phases ?? []).entries()) {
                const phaseDate = timeline.secondPhaseAt(date, entry.clock);
                const baseKey = `v${patch.version}_specialPhase${index + 1}`;
                const title = `${patch.version} Special Phase`;
                const fullTitle = `${gameData.abbr} ${title}`;

                if (characters.length === 0) {
                    specialEvents[baseKey] = {
                        date: phaseDate,
                        type: 'phase',
                        portrait: false,
                        label: fullTitle,
                        title,
                        imgFiles: [gameImg(game, patch.version), defaultImg(game)],
                        confirmed,
                        ...note,
                    };
                    continue;
                }

                for (const character of characters) {
                    specialEvents[`${baseKey}_${slugify(character)}`] = {
                        date: phaseDate,
                        type: 'release',
                        portrait: true,
                        label: characters.length > 1 ? `${character} Release` : `${fullTitle} - ${character} Release`,
                        title,
                        version: patch.version,
                        imgFiles: [characterImg(game, character), ...entry.imgs],
                        confirmed,
                        ...note,
                    };
                }
            }
        }

        return specialEvents;
    }

    function buildPatchTrailers(game, gameData, timeline) {
        if (!gameData.patch_trailer_distance) return {};

        const trailers = {};

        for (const entry of timeline.entries) {
            const { successor, successorSettings, successorClock } = entry;

            if (!isDated(successor) || !successorSettings.patch_trailer_distance) continue;
            if (successorSettings.livestream.is_predictable || successorSettings.livestream.date) continue;

            trailers[`v${successor.version}_patchTrailer`] = {
                date: timeline.globalAt(
                    shiftDate(entry.end, -successorSettings.patch_trailer_distance),
                    successorClock.trailerMinutes,
                ),
                type: 'trailer',
                portrait: false,
                label: `${gameData.abbr} ${successor.version} Trailer`,
                title: `${successor.version} Trailer`,
                imgFiles: timeline.imgsFor(successor.version, entry.index + 1),
                confirmed: true,
                ...withNote(successor, 'trailer'),
            };
        }

        return trailers;
    }

    function buildDripMarketing(game, gameData, timeline) {
        if (!gameData.drip) return {};

        const { globalAt } = timeline;
        const dripMarketingDates = {};

        for (const entry of timeline.entries) {
            const { successor, successorSettings, successorClock } = entry;

            if (!successor) continue;

            const { anchor, distance, same_day, confirmed, versions_ahead = 1 } = successorSettings.drip;
            const targetIndex = entry.index + versions_ahead;
            const target = gameData.patches[targetIndex];

            if (!target) continue;

            const anchorDate = {
                patch: entry.start,
                secondPhase: entry.second,
                livestream: livestreamKeyFor(entry),
            }[anchor];

            if (!anchorDate) continue;

            const imgFiles = isDated(target) ? timeline.imgsFor(target.version, targetIndex) : entry.imgs;

            const base = shiftDate(anchorDate, distance);

            for (let dayOffset = 0; dayOffset < (same_day ? 1 : 2); dayOffset++) {
                dripMarketingDates[`v${target.version}_drip_day${dayOffset + 1}`] = {
                    date: globalAt(shiftDate(base, dayOffset), successorClock.dripMinutes),
                    type: 'drip',
                    portrait: false,
                    label: `${gameData.abbr} ${target.version} 5★ Drip Marketing`,
                    title: `${target.version} Drip`,
                    imgFiles,
                    confirmed: confirmed ?? null,
                    ...withNote(successor, 'drip'),
                };
            }
        }

        return dripMarketingDates;
    }

    function livestreamEvent(game, gameData, patch, { date, imgs, confirmed }) {
        const label = `${gameData.abbr} ${patch.version} Livestream`;

        return {
            [`v${patch.version}_livestream`]: {
                date,
                type: 'livestream',
                portrait: false,
                label,
                title: `${patch.version} Livestream`,
                shortTitle: `${patch.version} Stream`,
                imgFiles: [livestreamImg(game, patch.version), ...imgs],
                confirmed,
                ...withNote(patch, 'livestream'),
            },
        };
    }

    function buildFirstLivestream(game, gameData, timeline) {
        const [first] = timeline.entries;
        const exactDate = first?.patch.overrides?.livestream?.date;

        if (!exactDate) return {};

        const date = isDateOnly(exactDate)
            ? timeline.globalAt(exactDate, first.clock.livestreamMinutes)
            : new Date(exactDate);

        const confirmed = first.settings.livestream.confirmed !== false || date.getTime() <= timeline.now.getTime();

        return livestreamEvent(game, gameData, first.patch, { date, imgs: first.imgs, confirmed });
    }

    function buildLivestreamEvents(game, gameData, timeline) {
        const now = timeline.now.getTime();
        const livestreamEvents = buildFirstLivestream(game, gameData, timeline);

        for (const entry of timeline.entries) {
            const { patch, successor, successorSettings, successorClock, relation, startConfirmed } = entry;

            if (!successor) continue;

            const dateKey = livestreamKeyFor(entry);

            if (!dateKey) continue;

            const exactDate = successorSettings.livestream.date;
            const hasDate = Boolean(exactDate);

            if (relation > 0 && !hasDate && !(startConfirmed && patch.is_version_duration_confirmed)) continue;

            const date =
                hasDate && !isDateOnly(exactDate)
                    ? new Date(exactDate)
                    : timeline.globalAt(dateKey, successorClock.livestreamMinutes);

            const confirmed = hasDate
                ? successorSettings.livestream.confirmed !== false || date.getTime() <= now
                : relation < 0 || (relation === 0 && date.getTime() - now <= 3 * DAY);

            Object.assign(
                livestreamEvents,
                livestreamEvent(game, gameData, successor, {
                    date,
                    imgs: entry.imgs,
                    confirmed,
                }),
            );
        }

        return livestreamEvents;
    }

    function currentOnward(events, timeline) {
        const cutoff = timeline.entries.find((entry) => entry.relation === 0)?.open;

        if (!cutoff) return events;

        return Object.fromEntries(Object.entries(events).filter(([, event]) => event.date >= cutoff));
    }

    function buildGameSchedule(game, gameData, region, now, previousLivestreams) {
        const clock = CLOCKS[game];
        const server = Object.keys(clock.servers).find((name) => clock.servers[name].region === region);

        if (clock.secondPhase.scope === 'server' && !server) {
            return {};
        }

        const timeline = buildTimeline(game, gameData, clock, server, now);
        const livestreams = buildLivestreamEvents(game, gameData, timeline);

        return {
            ...currentOnward(buildCharacterTrailers(game, gameData, timeline), timeline),
            ...currentOnward(buildPatchTrailers(game, gameData, timeline), timeline),
            ...buildPhaseReleaseEvents(game, gameData, timeline),
            ...buildUpcomingRelease(game, gameData, timeline),
            ...buildSpecialPhaseEvents(game, gameData, timeline),
            ...currentOnward(buildDripMarketing(game, gameData, timeline), timeline),
            ...(previousLivestreams ? livestreams : currentOnward(livestreams, timeline)),
        };
    }

    function buildIndependentEvents() {
        const events = {};

        for (const entry of Array.isArray(INDEPENDENT_EVENTS) ? INDEPENDENT_EVENTS : []) {
            const typeLabel = INDEPENDENT_TYPES[entry?.type];
            const match = DATE_KEY.exec(entry?.date ?? '');

            if (!typeLabel || !match || typeof entry.game !== 'string' || !entry.game) continue;

            const label = `${entry.game} ${typeLabel}`;
            let date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
            let allDay = true;

            if (CLOCK.test(entry.time ?? '')) {
                try {
                    date = zonedInstant(
                        entry.date,
                        parseClock(entry.time, 'independent event time'),
                        INDEPENDENT_UTC_OFFSET,
                    );
                    allDay = false;
                } catch {
                    continue;
                }
            }

            events[`${slugify(entry.game)}_${entry.type}_${entry.date}`] = {
                date,
                allDay,
                source: entry.game,
                type: entry.type,
                portrait: false,
                label,
                title: label,
                imgFiles: [`games/${slugify(entry.game)}_${entry.type}.webp`],
                confirmed: true,
            };
        }

        return events;
    }

    function computeScheduleData(region, { now = new Date(), previousLivestreams = true } = {}) {
        const entries = Object.entries(GAME_CONFIG).map(([game, gameData]) => {
            try {
                return [game, buildGameSchedule(game, gameData, region, now, previousLivestreams)];
            } catch (err) {
                console.error(`Failed to build ${game} schedule:`, err);
                return [game, {}];
            }
        });

        const independent = buildIndependentEvents();

        if (Object.keys(independent).length > 0) entries.push([OTHERS, independent]);

        return Object.fromEntries(entries);
    }

    return { computeScheduleData };
}
