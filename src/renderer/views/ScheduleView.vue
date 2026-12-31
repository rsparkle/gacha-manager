<template>
    <div id="scheduleApp">
        <div v-if="isMobile" class="schedule-month-bar">
            <button
                type="button"
                class="schedule-month-step"
                aria-label="Previous month"
                :style="{ visibility: canGoPrev ? 'visible' : 'hidden' }"
                @click="stepMonth(-1)"
            >
                <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <polyline points="15 18 9 12 15 6" />
                </svg>
            </button>

            <button
                type="button"
                class="schedule-month-orb"
                :class="{ 'schedule-month-orb--away': !isCurrentMonth }"
                :aria-label="
                    isCurrentMonth ? `${monthName} ${currentYear}` : `${monthName} ${currentYear}, back to today`
                "
                @click="goToToday"
            >
                {{ monthShort }} <span class="year">{{ currentYear }}</span>
            </button>

            <button
                type="button"
                class="schedule-month-step"
                aria-label="Next month"
                :style="{ visibility: canGoNext ? 'visible' : 'hidden' }"
                @click="stepMonth(1)"
            >
                <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <polyline points="9 18 15 12 9 6" />
                </svg>
            </button>
        </div>

        <div ref="filtersPanel" class="schedule-header" :class="{ 'schedule-header--open': filtersOpen }">
            <div ref="monthNavEl" class="schedule-month-nav">
                <button
                    class="nav-btn"
                    type="button"
                    aria-label="Previous month"
                    :style="{ visibility: canGoPrev ? 'visible' : 'hidden' }"
                    @click="prevMonth"
                >
                    &#8592;
                </button>

                <div class="schedule-month-label">
                    {{ monthName }}
                    <span class="year">{{ currentYear }}</span>
                </div>

                <button
                    class="nav-btn"
                    type="button"
                    aria-label="Next month"
                    :style="{ visibility: canGoNext ? 'visible' : 'hidden' }"
                    @click="nextMonth"
                >
                    &#8594;
                </button>
            </div>

            <div ref="serverSelectEl" class="server-select">
                <button
                    v-for="server in servers"
                    :key="server"
                    type="button"
                    class="server-btn"
                    :class="{ active: selectedServer === server }"
                    @click="selectedServer = server"
                >
                    {{ server }}
                </button>
            </div>

            <div ref="scheduleNavEl" class="schedule-nav">
                <div
                    ref="gameBadgesEl"
                    class="schedule-nav-games"
                    :class="{ 'schedule-nav-games--hidden': badgesHidden }"
                    :aria-hidden="badgesHidden || undefined"
                    :inert="badgesHidden || undefined"
                >
                    <button
                        v-for="game in shownGames"
                        :key="game"
                        type="button"
                        class="game-badge"
                        :style="{ '--gc': gameColor(game) }"
                        :class="{ 'game-badge--disabled': !selectedGames.includes(game) }"
                        :aria-pressed="selectedGames.includes(game)"
                        @click="toggleSelectedGames(game)"
                    >
                        <img v-if="gameIcons[game]" :src="gameIcons[game]" :alt="game" class="game-badge-icon" />
                        <span class="game-badge-name">{{ gameAbbr(game) }}</span>
                    </button>
                    <button
                        type="button"
                        class="game-badge game-badge--birthdays"
                        :class="{ 'game-badge--disabled': !showBirthdays }"
                        :aria-pressed="showBirthdays"
                        aria-label="Character birthdays"
                        title="Character birthdays"
                        @click="toggleBirthdays"
                    >
                        <IconCake class="game-badge-icon" aria-hidden="true" />
                    </button>
                </div>
                <button
                    v-if="!isMobile"
                    ref="filterBtnEl"
                    type="button"
                    class="game-badge game-badge--filter"
                    aria-label="Choose schedule games"
                    title="Choose schedule games"
                    @click="openGameSettings"
                >
                    <svg
                        class="game-badge-icon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <line x1="4" y1="7" x2="20" y2="7" />
                        <line x1="4" y1="17" x2="20" y2="17" />
                        <circle cx="9" cy="7" r="2.4" fill="var(--panel)" />
                        <circle cx="15" cy="17" r="2.4" fill="var(--panel)" />
                    </svg>
                </button>
            </div>
        </div>

        <div class="schedule-body">
            <div class="calendar-grid" @touchstart.passive="onSwipeStart" @touchend="onSwipeEnd">
                <div class="week-header">
                    <div
                        v-for="day in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']"
                        :key="day"
                        class="header-cell"
                    >
                        {{ day }}
                    </div>
                </div>

                <div ref="weeksEl" class="calendar-weeks">
                    <div v-for="(week, wi) in weeks" :key="wi" class="week">
                        <div
                            v-for="(day, di) in week"
                            :key="di"
                            class="cell"
                            :class="{
                                empty: !day,
                                today: day && isToday(day.date),
                                'cell--has-art': day && day.releases.length > 0,
                                'cell--has-birthdays': day && day.birthdays.length > 0,
                                'cell--selected': isMobile && day && day.key === selectedDay?.key,
                            }"
                            @click="day && selectDay(day)"
                        >
                            <template v-if="day">
                                <span class="day-number">{{ day.date.getDate() }}</span>

                                <div
                                    v-if="day.birthdays.length"
                                    class="day-birthdays"
                                >
                                    <template
                                        v-for="birthday in day.birthdays"
                                        :key="`${birthday.game}-${birthday.id}`"
                                    >
                                        <img
                                            v-if="imageUrls[birthday.icon]"
                                            :src="imageUrls[birthday.icon]"
                                            :alt="birthday.name"
                                            class="day-birthday-face"
                                            :style="{ '--gc': birthday.color }"
                                            @mouseenter="!isMobile && onEventEnter(birthday, $event)"
                                            @mouseleave="onEventLeave"
                                        />
                                    </template>
                                </div>

                                <div class="cell-content">
                                    <div v-if="day.releases.length" class="cell-art">
                                        <div class="cell-art-images">
                                            <button
                                                v-for="(release, ri) in day.releases"
                                                :key="`${release.game}-${release.label}-${ri}`"
                                                type="button"
                                                class="cell-art-slice"
                                                :class="{ 'cell-art-slice--tile': isTile(day, release) }"
                                                :style="{
                                                    '--gc': release.color,
                                                    backgroundImage: isTile(day, release)
                                                        ? undefined
                                                        : getBackgroundImageWithFallbacks(release),
                                                }"
                                                :aria-label="`${release.label}, ${formatEventTime(release)}`"
                                                @mouseenter="onEventEnter(release, $event)"
                                                @mouseleave="onEventLeave"
                                                @focus="onEventEnter(release, $event)"
                                                @blur="onEventLeave"
                                                @click="togglePinnedEvent(release, $event)"
                                            >
                                                <template v-if="isTile(day, release)">
                                                    <img
                                                        v-if="gameIcons[release.game]"
                                                        :src="gameIcons[release.game]"
                                                        alt=""
                                                        class="cell-art-tile-icon"
                                                    />
                                                    <span v-else class="cell-art-tile-name">
                                                        {{ release.source ?? gameAbbr(release.game) }}
                                                    </span>
                                                </template>
                                                <CoverImage
                                                    v-else
                                                    :key="getImageUrls(release).join()"
                                                    :urls="getImageUrls(release)"
                                                />
                                            </button>
                                        </div>

                                        <div v-if="isMobile" class="cell-art-shade" />
                                    </div>

                                    <div class="cell-pills" :class="{ 'cell-pills--over-art': day.releases.length }">
                                        <div
                                            v-if="releasePills[day.key]"
                                            class="release-pills"
                                            :class="`release-pills--${releasePills[day.key].size}`"
                                            aria-hidden="true"
                                        >
                                            <span
                                                v-for="(label, li) in releasePills[day.key].labels"
                                                :key="li"
                                                class="release-pill-slot"
                                            >
                                                <EventPill
                                                    v-if="label"
                                                    as="span"
                                                    :event="day.releases[li]"
                                                    :label="label"
                                                    :icon="gameIcons[day.releases[li].game]"
                                                    :abbr="pillAbbr(day.releases[li])"
                                                    :show-icon="showsIcon(releasePills[day.key].size)"
                                                />
                                            </span>
                                        </div>

                                        <div v-if="day.pills.length" class="events-list" :data-day="day.key">
                                            <EventPill
                                                v-for="(event, ei) in visibleEvents(day)"
                                                :key="`${event.game}-${event.label}-${event.date.getTime()}-${ei}`"
                                                :event="event"
                                                :label="eventLabels[day.key]?.[ei]"
                                                :icon="gameIcons[event.game]"
                                                :abbr="pillAbbr(event)"
                                                :show-icon="fitsWithIcon(eventLabels[day.key]?.[ei] ?? event.title)"
                                                :aria-label="`${event.label}, ${formatEventTime(event)}`"
                                                @mouseenter="onEventEnter(event, $event)"
                                                @mouseleave="onEventLeave"
                                                @focus="onEventEnter(event, $event)"
                                                @blur="onEventLeave"
                                                @click="togglePinnedEvent(event, $event)"
                                            />
                                            <button
                                                v-if="hiddenCounts[day.key]"
                                                type="button"
                                                class="events-more"
                                                :aria-label="`${hiddenCounts[day.key]} more events`"
                                                @mouseenter="hoverMore(day, $event)"
                                                @mouseleave="scheduleMoreClose"
                                                @focus="hoverMore(day, $event)"
                                                @blur="scheduleMoreClose"
                                                @click="toggleMore(day, $event)"
                                            >
                                                +{{ hiddenCounts[day.key] }}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </template>
                        </div>
                    </div>
                </div>

                <div class="calendar-footer">
                    Dates are estimated based on patch trends and may be subject to change
                </div>
            </div>

            <section v-if="isMobile && selectedDay" class="day-agenda">
                <p class="day-agenda-title">
                    {{ formatDayTitle(selectedDay.date) }}
                    <span v-if="isToday(selectedDay.date)" class="day-agenda-today">Today</span>
                </p>

                <p v-if="!selectedDay.birthdays.length && !selectedDay.events.length" class="day-agenda-empty">
                    Nothing scheduled
                </p>

                <div
                    v-for="(event, ei) in [...selectedDay.events, ...selectedDay.birthdays]"
                    :key="`${event.game}-${event.label}-${event.date.getTime()}-${ei}`"
                    class="day-agenda-event"
                    :class="{ estimated: !event.confirmed }"
                    :style="{ '--gc': event.color }"
                >
                    <img
                        v-if="event.icon && imageUrls[event.icon]"
                        :src="imageUrls[event.icon]"
                        alt=""
                        class="day-agenda-icon"
                    />
                    <img
                        v-else-if="gameIcons[event.game]"
                        :src="gameIcons[event.game]"
                        alt=""
                        class="day-agenda-icon"
                    />
                    <span v-else class="day-agenda-icon day-agenda-icon--abbr">
                        {{ event.source ?? gameAbbr(event.game) }}
                    </span>
                    <span class="day-agenda-text">
                        <span class="day-agenda-label">{{ event.label }}</span>
                        <span v-if="event.note" class="day-agenda-note">{{ event.note }}</span>
                    </span>
                    <ReportFlag v-if="event.key" class="day-agenda-flag" :context="eventReportContext(event)" />
                    <span class="day-agenda-meta">
                        <span v-if="event.type !== 'birthday'" class="day-agenda-time">
                            {{ formatEventTime(event) }}
                        </span>
                        <span v-if="!event.confirmed" class="day-agenda-estimated">Estimated</span>
                    </span>
                </div>
            </section>
        </div>

        <button
            v-if="isMobile"
            ref="filtersOrb"
            type="button"
            class="schedule-filters-orb"
            :class="{ 'schedule-filters-orb--open': filtersOpen }"
            :aria-expanded="filtersOpen"
            aria-label="Games and server"
            @click="filtersOpen = !filtersOpen"
        >
            <svg
                v-if="!filtersOpen"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="17" x2="20" y2="17" />
                <circle cx="9" cy="7" r="2.4" fill="var(--panel)" />
                <circle cx="15" cy="17" r="2.4" fill="var(--panel)" />
            </svg>
            <svg
                v-else
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
            >
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
        </button>

        <Teleport to="body">
            <Transition name="event-tooltip">
                <div
                    v-if="morePopover"
                    class="schedule-more-popover"
                    :style="morePopoverStyle"
                    @mouseenter="cancelMoreClose"
                    @mouseleave="scheduleMoreClose"
                >
                    <EventPill
                        v-for="(event, ei) in morePopover.events"
                        :key="`${event.game}-${event.label}-${event.date.getTime()}-${ei}`"
                        :event="event"
                        :icon="gameIcons[event.game]"
                        :abbr="pillAbbr(event)"
                        :aria-label="`${event.label}, ${formatEventTime(event)}`"
                        @mouseenter="onEventEnter(event, $event)"
                        @mouseleave="onEventLeave"
                        @focus="onEventEnter(event, $event)"
                        @blur="onEventLeave"
                        @click="togglePinnedEvent(event, $event)"
                    />
                </div>
            </Transition>

            <Transition name="event-tooltip">
                <div
                    v-if="activeEvent"
                    class="schedule-event-tooltip"
                    :class="{
                        'schedule-event-tooltip--portrait': activeEventIsPortrait,
                        'schedule-event-tooltip--landscape': !activeEventIsPortrait,
                        'schedule-event-tooltip--pinned': pinned,
                    }"
                    :style="tooltipStyle"
                    role="tooltip"
                >
                    <div
                        v-if="activeEventHasImage"
                        class="schedule-event-tooltip-hero"
                        :style="{ backgroundImage: getBackgroundImageWithFallbacks(activeEvent) }"
                    >
                        <CoverImage :key="getImageUrls(activeEvent).join()" :urls="getImageUrls(activeEvent)" />
                        <div class="schedule-event-tooltip-hero-shade" />
                    </div>

                    <div class="schedule-event-tooltip-body">
                        <img
                            v-if="activeEvent.type === 'birthday' && imageUrls[activeEvent.icon]"
                            :src="imageUrls[activeEvent.icon]"
                            alt=""
                            class="schedule-event-tooltip-face"
                        />

                        <div class="schedule-event-tooltip-topline">
                            <span
                                v-if="!activeEventHasImage"
                                class="schedule-event-tooltip-game schedule-event-tooltip-game--inline"
                            >
                                {{ activeEvent.source ?? gameAbbr(activeEvent.game) }}
                            </span>
                            <span class="schedule-event-tooltip-date">
                                {{ formatEventDate(activeEvent) }}
                            </span>
                        </div>

                        <div class="schedule-event-tooltip-title-row">
                            <div class="schedule-event-tooltip-title">
                                {{ activeEvent.label }}
                            </div>
                            <ReportFlag
                                v-if="pinned && activeEvent.key"
                                class="schedule-event-tooltip-flag"
                                :context="reportContext"
                                @click="hideEventTooltip"
                            />
                        </div>

                        <div v-if="activeEvent.type !== 'birthday'" class="schedule-event-tooltip-meta">
                            <div class="schedule-event-tooltip-time">
                                {{ formatEventTime(activeEvent) }}
                            </div>

                            <div v-if="!activeEvent.confirmed" class="schedule-event-tooltip-estimated">
                                <img v-if="estimatedSticker" :src="estimatedSticker" class="estimated-sticker" alt="" />
                                <span class="estimated-label">Estimated</span>
                            </div>
                        </div>

                        <div v-if="activeEvent.note" class="schedule-event-tooltip-note">
                            <span class="schedule-event-tooltip-note-label">Note</span>
                            <span class="schedule-event-tooltip-note-text">{{ activeEvent.note }}</span>
                        </div>

                        <div v-if="activeCountdown" class="schedule-event-tooltip-countdown">
                            <span class="schedule-event-tooltip-countdown-label">
                                {{ activeCountdown.prefix }}
                            </span>
                            <span class="schedule-event-tooltip-countdown-value">
                                {{ activeCountdown.value }}
                            </span>
                        </div>
                    </div>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<script setup>
import '../styles/schedule.css';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import platform from '#platform';
import { OTHERS, OTHERS_COLOR, createScheduleProcessor } from '../lib/scheduleProcessor.js';
import { birthdaysInMonth } from '../lib/birthdays.js';
import { createTextMeasure } from '../lib/canvasFont.js';
import { EVENT_EXTRA_WIDTH, fitEventLabels, fitReleasePills, showsIcon } from '../lib/schedulePills.js';
import { useSettings } from '../composables/useSettings.js';
import { useAccounts } from '../composables/useAccounts.js';
import { slugify, formatCountdown, thumbnailPath } from '../../shared/format.js';
import { SCHEDULE_SERVERS } from '../../shared/gameData.js';
import { earliestPatchStart } from '../../shared/patches.js';
import { themeAsset } from '../themes.js';
import { IconCake } from '@tabler/icons-vue';
import CoverImage from '../components/CoverImage.vue';
import EventPill from '../components/EventPill.vue';
import ReportFlag from '../components/ReportFlag.vue';
import { useIsMobile } from '../composables/useIsMobile.js';

const { settings, saveSettings, openSettings } = useSettings();
const { gameConfig, independentEvents, gamesWithAccounts, orderGames } = useAccounts();
const { isMobile: isNarrowMobile, isShort } = useIsMobile();
const isMobile = computed(() => isNarrowMobile.value || isShort.value);
const GAME_CONFIG = computed(() => gameConfig.value ?? {});

const gameColor = (game) => (game === OTHERS ? OTHERS_COLOR : GAME_CONFIG.value[game]?.color);
const gameAbbr = (game) => (game === OTHERS ? OTHERS : (GAME_CONFIG.value[game]?.abbr ?? game));

const pillAbbr = (event) => event.source?.[0] ?? gameAbbr(event.game);

const birthdayItems = reactive({});
const pendingBirthdayItems = new Set();

let computeScheduleData;
let clockTimer;
let scheduleBuiltAt = 0;

const SCHEDULE_REBUILD_MS = 60 * 60 * 1000;
const EVENT_LIST_MARGIN = 16;
const EVENT_LIST_MARGIN_OVER_ART = 10;
const SWIPE_MIN_DISTANCE = 50;
const SWIPE_MAX_MS = 600;

const now = ref(new Date());
const currentYear = ref(now.value.getFullYear());
const currentMonth = ref(now.value.getMonth());

const servers = SCHEDULE_SERVERS;
const selectedServer = ref(settings.value?.server ?? 'America');

const scheduleData = ref({});
const selectedGames = computed(() => [
    ...(Array.isArray(settings.value.scheduleGames) ? settings.value.scheduleGames : gamesWithAccounts.value),
    ...(settings.value.scheduleOthers === false ? [] : [OTHERS]),
]);
const showBirthdays = computed(() => settings.value.scheduleBirthdays === true);
const keptGames = reactive(new Set());
let headerToggled = null;
const gameIcons = reactive({});
const imageUrls = reactive({});
const missingImages = reactive({});

const activeEvent = ref(null);
const pinned = ref(false);
const tooltipPosition = ref({ left: 0, top: 0, placement: 'above' });

const filtersOpen = ref(false);
const filtersPanel = ref(null);
const filtersOrb = ref(null);
const monthNavEl = ref(null);
const serverSelectEl = ref(null);
const scheduleNavEl = ref(null);
const gameBadgesEl = ref(null);
const filterBtnEl = ref(null);
const badgesHidden = ref(false);
let headerObserver;
const weeksEl = ref(null);
let weeksObserver;
const cellWidth = ref(0);
const fontsLoaded = ref(false);
const measurePillText = createTextMeasure(600, 11);
const hiddenCounts = reactive({});
const morePopover = ref(null);
let moreCloseTimer = 0;
let fitRun = 0;
const selectedDayKey = ref(null);
let swipeStart = null;
let dismissedAt = 0;

const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

const monthName = computed(() => monthNames[currentMonth.value]);
const monthShort = computed(() => monthName.value.slice(0, 3));

const isCurrentMonth = computed(
    () => currentYear.value === now.value.getFullYear() && currentMonth.value === now.value.getMonth(),
);
const gameList = computed(() => orderGames(Object.keys(scheduleData.value)));
const shownGames = computed(() => gameList.value.filter((game) => keptGames.has(game)));

const widthOf = (element) => element?.offsetWidth ?? 0;

const gapOf = (element) => (element ? parseFloat(getComputedStyle(element).columnGap) || 0 : 0);

const fitBadges = () => {
    const header = filtersPanel.value;

    if (!header || isMobile.value) {
        badgesHidden.value = false;
        return;
    }

    const style = getComputedStyle(header);
    const available =
        header.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        widthOf(monthNavEl.value) -
        widthOf(serverSelectEl.value) -
        gapOf(header) * 2 -
        widthOf(filterBtnEl.value) -
        gapOf(scheduleNavEl.value);

    badgesHidden.value = widthOf(gameBadgesEl.value) > available;
};

const openGameSettings = () => {
    filtersOpen.value = false;
    hideEventTooltip();
    openSettings('scheduleGames');
};

const minDate = computed(() => {
    const starts = Object.values(GAME_CONFIG.value).map(earliestPatchStart).filter(Boolean).sort();

    if (!starts.length) return new Date(now.value.getFullYear(), now.value.getMonth() - 1, 1);

    const [year, month] = starts[0].split('-').map(Number);

    return new Date(year, month - 1, 1);
});

const canGoPrev = computed(() => new Date(currentYear.value, currentMonth.value, 1) > minDate.value);

const maxDate = computed(() => new Date(now.value.getFullYear(), now.value.getMonth() + 2, 1));

const canGoNext = computed(() => new Date(currentYear.value, currentMonth.value, 1) < maxDate.value);

watch(
    () => now.value.getFullYear() * 12 + now.value.getMonth(),
    (month, previous) => {
        if (currentYear.value * 12 + currentMonth.value !== previous) return;

        currentYear.value = Math.floor(month / 12);
        currentMonth.value = month % 12;
    },
);

const activeEventHasImage = computed(() => {
    if (!activeEvent.value) return false;
    return Boolean(activeEvent.value.imgFiles?.length);
});

const isPortrait = (event) => Boolean(event?.portrait) && !missingImages[event.imgFiles?.[0]];

const isTile = (day, release) => day.releases.length > 1 && !isPortrait(release);

const activeEventIsPortrait = computed(() => isPortrait(activeEvent.value));

const tooltipStyle = computed(() => {
    const color = { '--gc': activeEvent.value?.color ?? 'var(--accent)' };

    if (isMobile.value) return color;

    return {
        ...color,
        left: `${tooltipPosition.value.left}px`,
        top: `${tooltipPosition.value.top}px`,
        maxHeight: `${tooltipPosition.value.maxHeight}px`,
        transform:
            tooltipPosition.value.placement === 'above'
                ? 'translate(-50%, calc(-100% - 10px))'
                : 'translate(-50%, 10px)',
    };
});

const activeCountdown = computed(() => {
    if (!activeEvent.value?.date || activeEvent.value.allDay) return null;

    const diff = activeEvent.value.date.getTime() - now.value.getTime();

    if (diff > 0) {
        return {
            prefix: 'starts in',
            value: formatCountdown(diff),
        };
    }

    return {
        prefix: 'started',
        value: `${formatCountdown(Math.abs(diff))} ago`,
    };
});

const estimatedSticker = computed(() => themeAsset(settings.value.theme, 'estimated'));

const loadGameIcons = () =>
    Promise.all(
        gameList.value
            .filter((game) => game !== OTHERS && !gameIcons[game])
            .map(async (game) => {
                try {
                    const url = await platform.images.getUrl(`games/${slugify(game)}_icon.webp`);

                    if (url) gameIcons[game] = url;
                } catch (err) {
                    console.error(`Failed to load ${game} icon:`, err);
                }
            }),
    );

const visibleImageFiles = computed(
    () =>
        new Set(
            weeks.value
                .flat()
                .filter(Boolean)
                .flatMap((day) => day.events)
                .flatMap((event) => event.imgFiles ?? []),
        ),
);

const pendingImages = new Set();

const loadImages = (files, resolveUrl) =>
    Promise.all(
        [...files]
            .filter((file) => !imageUrls[file] && !pendingImages.has(file))
            .map(async (file) => {
                pendingImages.add(file);

                try {
                    const url = await resolveUrl(file);

                    if (url) {
                        imageUrls[file] = url;
                        delete missingImages[file];
                    } else {
                        missingImages[file] = true;
                    }
                } catch (err) {
                    missingImages[file] = true;
                    console.error(`Failed to load ${file}:`, err);
                } finally {
                    pendingImages.delete(file);
                }
            }),
    );

const loadEventImages = () =>
    loadImages(
        visibleImageFiles.value,
        async (file) => (await platform.images.getUrl(thumbnailPath(file))) ?? (await platform.images.getUrl(file)),
    );

const loadBirthdayItems = () =>
    Promise.all(
        Object.keys(GAME_CONFIG.value)
            .filter(
                (game) => selectedGames.value.includes(game) && !birthdayItems[game] && !pendingBirthdayItems.has(game),
            )
            .map(async (game) => {
                pendingBirthdayItems.add(game);

                try {
                    birthdayItems[game] = (await platform.items.get(game)) ?? {};
                } catch (err) {
                    console.error(`Failed to load ${game} items:`, err);
                } finally {
                    pendingBirthdayItems.delete(game);
                }
            }),
    );

const birthdayIconFiles = computed(() => [
    ...new Set(Object.values(birthdaysByDay.value).flatMap((day) => day.map((b) => b.icon))),
]);

const loadBirthdayIcons = (files) =>
    loadImages(
        files.filter((file) => !missingImages[file]),
        (file) => platform.images.getUrl(file),
    );

const getImageUrls = (event) => (event?.imgFiles ?? []).map((file) => imageUrls[file]).filter(Boolean);

const getBackgroundImageWithFallbacks = (event) =>
    getImageUrls(event)
        .map((url) => `url('${url}')`)
        .join(', ');

const isToday = (date) => {
    const current = now.value;

    return (
        date.getFullYear() === current.getFullYear() &&
        date.getMonth() === current.getMonth() &&
        date.getDate() === current.getDate()
    );
};

const toggleSelectedGames = (game) => {
    hideEventTooltip();

    const selected = selectedGames.value.includes(game)
        ? selectedGames.value.filter((name) => name !== game)
        : [...selectedGames.value, game];

    headerToggled = game;
    settings.value.scheduleGames = selected.filter((name) => name !== OTHERS);
    settings.value.scheduleOthers = selected.includes(OTHERS);
    saveSettings(true);
};

const toggleBirthdays = () => {
    settings.value.scheduleBirthdays = !showBirthdays.value;
    saveSettings(true);
};

const filteredScheduleData = computed(() => {
    return Object.fromEntries(
        Object.entries(scheduleData.value).filter(([game]) => selectedGames.value.includes(game)),
    );
});

const eventsByDay = computed(() => {
    const map = {};

    for (const [game, events] of Object.entries(filteredScheduleData.value)) {
        const color = gameColor(game);

        for (const [eventKey, eventData] of Object.entries(events)) {
            const key = eventData.date.toDateString();
            (map[key] ??= []).push({ ...eventData, key: eventKey, game, color });
        }
    }

    for (const events of Object.values(map)) {
        events.sort((a, b) => a.date - b.date);
    }

    return map;
});

const birthdaysByDay = computed(() => {
    if (!showBirthdays.value) return {};

    const games = Object.keys(GAME_CONFIG.value)
        .filter((game) => selectedGames.value.includes(game) && birthdayItems[game])
        .map((game) => ({ game, abbr: gameAbbr(game), items: birthdayItems[game] }));
    const byDay = birthdaysInMonth(
        orderGames(games, (entry) => entry.game),
        currentYear.value,
        currentMonth.value,
    );

    return Object.fromEntries(
        Object.entries(byDay).map(([day, birthdays]) => {
            const date = new Date(currentYear.value, currentMonth.value, Number(day));

            return [
                date.toDateString(),
                birthdays.map((birthday) => ({
                    ...birthday,
                    type: 'birthday',
                    title: birthday.name,
                    label: `${birthday.name}'s birthday`,
                    date,
                    allDay: true,
                    confirmed: true,
                    color: gameColor(birthday.game),
                })),
            ];
        }),
    );
});

const weeks = computed(() => {
    const start = new Date(currentYear.value, currentMonth.value, 1);
    const end = new Date(currentYear.value, currentMonth.value + 1, 0);
    const days = [];

    for (let i = 0; i < start.getDay(); i++) days.push(null);

    for (let d = 1; d <= end.getDate(); d++) {
        const date = new Date(currentYear.value, currentMonth.value, d);
        const key = date.toDateString();
        const events = eventsByDay.value[key] ?? [];
        const birthdays = birthdaysByDay.value[key] ?? [];
        const releases = events.filter((event) => event.type === 'release' && event.imgFiles?.length);
        const pills = isMobile.value ? events : events.filter((event) => !releases.includes(event));
        days.push({ key, date, events, birthdays, releases, pills });
    }

    const result = [];
    for (let i = 0; i < days.length; i += 7) result.push(days.slice(i, i + 7));

    while (result[result.length - 1].length < 7) {
        result[result.length - 1].push(null);
    }

    return result;
});

const visibleEvents = (day) => day.pills.slice(0, day.pills.length - (hiddenCounts[day.key] ?? 0));

const pillTextWidth = computed(() => (fontsLoaded.value, (text) => measurePillText(text)));

const fitsWithIcon = (label) =>
    pillTextWidth.value(label) + EVENT_EXTRA_WIDTH + EVENT_LIST_MARGIN <= cellWidth.value;

const eventLabels = computed(() => {
    if (isMobile.value) return {};

    return Object.fromEntries(
        weeks.value
            .flat()
            .filter((day) => day?.pills.length)
            .map(({ key, releases, pills }) => {
                const margin = releases.length ? EVENT_LIST_MARGIN_OVER_ART : EVENT_LIST_MARGIN;

                return [key, fitEventLabels(pills, cellWidth.value - margin, pillTextWidth.value)];
            }),
    );
});

const releasePills = computed(() => {
    if (isMobile.value) return {};

    return Object.fromEntries(
        weeks.value
            .flat()
            .filter((day) => day?.releases.length)
            .map(({ key, releases }) => {
                const pictureWidth = (cellWidth.value - releases.length + 1) / releases.length;

                return [key, fitReleasePills(releases, pictureWidth, pillTextWidth.value)];
            }),
    );
});

const isClipped = (list) => {
    const first = list.firstElementChild;

    return Boolean(first) && first.getBoundingClientRect().top < list.getBoundingClientRect().top - 0.5;
};

const fittingCount = (list) => {
    const listTop = Math.round(list.getBoundingClientRect().top);
    const tops = [...list.children].map((pill) => Math.round(pill.getBoundingClientRect().top));
    const lines = [...new Set(tops)].sort((a, b) => a - b);
    const shownLines = lines.filter((top) => top >= listTop).length;

    if (!shownLines) return 0;

    return tops.filter((top) => top <= lines[shownLines - 1]).length;
};

const fitEvents = async () => {
    const run = ++fitRun;

    closeMore();
    for (const key of Object.keys(hiddenCounts)) delete hiddenCounts[key];

    if (isMobile.value) return;

    await nextTick();
    if (run !== fitRun || !weeksEl.value) return;

    let pending = [...weeksEl.value.querySelectorAll('.events-list')].filter(isClipped).map((list) => {
        const key = list.dataset.day;
        const total = list.children.length;

        hiddenCounts[key] = total - fittingCount(list);

        return { list, key, total };
    });

    while (pending.length) {
        await nextTick();
        if (run !== fitRun) return;

        pending = pending.filter(({ list, key, total }) => {
            if (!list.isConnected || !isClipped(list) || hiddenCounts[key] >= total) return false;

            hiddenCounts[key]++;
            return true;
        });
    }
};

const MORE_POPOVER_WIDTH = 200;

const morePopoverStyle = computed(() => {
    const popover = morePopover.value;

    if (!popover) return {};

    return {
        left: `${popover.left}px`,
        top: `${popover.top}px`,
        transform: popover.below ? 'translate(-50%, 6px)' : 'translate(-50%, calc(-100% - 6px))',
    };
});

const cancelMoreClose = () => window.clearTimeout(moreCloseTimer);

const closeMore = () => {
    cancelMoreClose();
    morePopover.value = null;
};

const scheduleMoreClose = () => {
    if (morePopover.value?.pinned) return;

    cancelMoreClose();
    moreCloseTimer = window.setTimeout(closeMore, 150);
};

const openMore = (day, domEvent, pinned = false) => {
    cancelMoreClose();

    const rect = domEvent.currentTarget.getBoundingClientRect();
    const events = day.pills.slice(visibleEvents(day).length);
    const half = MORE_POPOVER_WIDTH / 2;
    const left = Math.min(Math.max(rect.left + rect.width / 2, half + 12), window.innerWidth - half - 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const below = spaceBelow >= events.length * 29 + 24 || spaceBelow > rect.top;

    morePopover.value = { key: day.key, events, left, top: below ? rect.bottom : rect.top, below, pinned };
};

const hoverMore = (day, domEvent) => {
    if (!morePopover.value?.pinned) openMore(day, domEvent);
};

const toggleMore = (day, domEvent) => {
    if (morePopover.value?.pinned && morePopover.value.key === day.key) {
        closeMore();
        return;
    }

    openMore(day, domEvent, true);
};

const nextMonth = () => {
    if (!canGoNext.value) return false;

    hideEventTooltip();

    if (currentMonth.value === 11) {
        currentMonth.value = 0;
        currentYear.value++;
    } else {
        currentMonth.value++;
    }

    return true;
};

const prevMonth = () => {
    if (!canGoPrev.value) return false;

    hideEventTooltip();

    if (currentMonth.value === 0) {
        currentMonth.value = 11;
        currentYear.value--;
    } else {
        currentMonth.value--;
    }

    return true;
};

const slideWeeks = (direction) => {
    weeksEl.value?.animate(
        [
            { transform: `translateX(${direction * 36}px)`, opacity: 0.2 },
            { transform: 'translateX(0)', opacity: 1 },
        ],
        { duration: 200, easing: 'ease-out' },
    );
};

const nudgeWeeks = (direction) => {
    weeksEl.value?.animate(
        [
            { transform: 'translateX(0)' },
            { transform: `translateX(${direction * -14}px)` },
            { transform: 'translateX(0)' },
        ],
        { duration: 220, easing: 'ease-out' },
    );
};

const stepMonth = (direction) => {
    const moved = direction === 1 ? nextMonth() : prevMonth();

    if (moved) slideWeeks(direction);
    else nudgeWeeks(direction);
};

const onSwipeStart = (domEvent) => {
    if (domEvent.touches.length !== 1) {
        swipeStart = null;
        return;
    }

    const touch = domEvent.touches[0];
    swipeStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
};

const onSwipeEnd = (domEvent) => {
    if (!swipeStart) return;

    const touch = domEvent.changedTouches[0];
    const dx = touch.clientX - swipeStart.x;
    const dy = touch.clientY - swipeStart.y;
    const elapsed = Date.now() - swipeStart.time;

    swipeStart = null;

    if (elapsed > SWIPE_MAX_MS || Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    stepMonth(dx < 0 ? 1 : -1);
};

const goToToday = () => {
    if (isCurrentMonth.value) {
        selectedDayKey.value = now.value.toDateString();
        return;
    }

    const direction =
        currentYear.value * 12 + currentMonth.value < now.value.getFullYear() * 12 + now.value.getMonth() ? 1 : -1;

    hideEventTooltip();
    currentYear.value = now.value.getFullYear();
    currentMonth.value = now.value.getMonth();
    slideWeeks(direction);
};

const monthDays = computed(() => weeks.value.flat().filter(Boolean));

const defaultSelectedDay = () => {
    const days = monthDays.value;

    return days.find((day) => isToday(day.date)) ?? days.find((day) => day.events.length) ?? days[0];
};

const selectedDay = computed(
    () => monthDays.value.find((day) => day.key === selectedDayKey.value) ?? defaultSelectedDay() ?? null,
);

const selectDay = (day) => {
    if (!isMobile.value || Date.now() - dismissedAt < 400) return;

    hideEventTooltip();
    selectedDayKey.value = day.key;
};

const formatDayTitle = (date) =>
    date.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
    });

const formatEventTime = (event) =>
    event.allDay
        ? 'All day'
        : event.date.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
          });

const formatEventDate = (event) =>
    event.date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });

const showEventTooltip = (event, domEvent) => {
    const target = domEvent.currentTarget;
    const rect = target?.getBoundingClientRect?.();

    if (!rect) return;

    const portrait = isPortrait(event);
    const tooltipWidth = portrait ? 220 : 290;
    const tooltipHalfWidth = tooltipWidth / 2;
    const viewportPadding = 12;
    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.min(
        Math.max(centerX, tooltipHalfWidth + viewportPadding),
        window.innerWidth - tooltipHalfWidth - viewportPadding,
    );

    const hasImage = Boolean(event.imgFiles?.length);

    const estimatedHeight =
        (hasImage ? (portrait ? 430 : 245) : 170) + (event.note ? 50 : 0) + (event.type === 'birthday' ? 90 : 0);

    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;

    const placeAbove = spaceAbove >= estimatedHeight || spaceAbove > spaceBelow;

    tooltipPosition.value = {
        left: clampedX,
        top: placeAbove ? rect.top : rect.bottom,
        placement: placeAbove ? 'above' : 'below',
        maxHeight: Math.floor((placeAbove ? spaceAbove : spaceBelow) - 10 - viewportPadding),
    };

    activeEvent.value = event;
};

const hideEventTooltip = () => {
    activeEvent.value = null;
    pinned.value = false;
};

const onEventEnter = (event, domEvent) => {
    if (!pinned.value) showEventTooltip(event, domEvent);
};

const onEventLeave = () => {
    if (!pinned.value) hideEventTooltip();
};

const isSameEvent = (a, b) => a?.game === b?.game && a?.key === b?.key;

const togglePinnedEvent = (event, domEvent) => {
    if (pinned.value && isSameEvent(activeEvent.value, event)) {
        hideEventTooltip();
        return;
    }

    showEventTooltip(event, domEvent);
    pinned.value = true;
};

const onPinnedPointerDown = (domEvent) => {
    if (
        filtersOpen.value &&
        !filtersPanel.value?.contains(domEvent.target) &&
        !filtersOrb.value?.contains(domEvent.target)
    ) {
        filtersOpen.value = false;
        dismissedAt = Date.now();
    }

    if (morePopover.value && !domEvent.target.closest?.('.schedule-more-popover, .events-more')) closeMore();

    if (!pinned.value) return;
    if (domEvent.target.closest?.('.schedule-event-tooltip, .event, .cell-art-slice')) return;

    hideEventTooltip();
    dismissedAt = Date.now();
};

const onPinnedKeydown = (domEvent) => {
    if (domEvent.key !== 'Escape') return;

    filtersOpen.value = false;
    closeMore();
    if (pinned.value) hideEventTooltip();
};

const eventReportContext = (event) => ({
    game: event?.game,
    topic: 'schedule',
    targetId: event?.key,
    targetLabel: event?.label,
    server: selectedServer.value,
});

const reportContext = computed(() => eventReportContext(activeEvent.value));

const loadSchedule = () => {
    if (!computeScheduleData) return;

    hideEventTooltip();

    try {
        scheduleData.value = computeScheduleData(selectedServer.value, {
            previousLivestreams: settings.value.schedulePreviousLivestreams !== false,
        });
        scheduleBuiltAt = Date.now();
    } catch (err) {
        console.error('Failed to build schedule:', err);
        return;
    }

    loadGameIcons();
};

watch(
    [gameConfig, independentEvents],
    ([config, events]) => {
        if (!config) return;

        ({ computeScheduleData } = createScheduleProcessor(config, events));
        loadSchedule();
    },
    { immediate: true },
);

watch(() => settings.value.schedulePreviousLivestreams, loadSchedule);

watch(visibleImageFiles, () => loadEventImages(), { immediate: true });

watch(
    [showBirthdays, selectedGames, GAME_CONFIG],
    () => {
        if (showBirthdays.value) loadBirthdayItems();
    },
    { immediate: true },
);

watch(birthdayIconFiles, loadBirthdayIcons, { immediate: true });

watch(
    selectedGames,
    (games, previous = []) => {
        if (!('scheduleOthers' in settings.value)) return;

        games.forEach((game) => keptGames.add(game));
        previous
            .filter((game) => !games.includes(game) && game !== headerToggled)
            .forEach((game) => keptGames.delete(game));
        headerToggled = null;
    },
    { immediate: true },
);

watch([currentYear, currentMonth], () => {
    selectedDayKey.value = null;
});

watch(
    isMobile,
    (mobile) => {
        if (!mobile) filtersOpen.value = false;
        hideEventTooltip();
        fitBadges();
        fitEvents();
    },
    { flush: 'post' },
);

watch(weeks, () => fitEvents(), { flush: 'post' });

watch(selectedServer, (server) => {
    settings.value.server = server;
    saveSettings(true);
    loadSchedule();
});

onMounted(() => {
    document.addEventListener('pointerdown', onPinnedPointerDown);
    document.addEventListener('keydown', onPinnedKeydown);

    clockTimer = window.setInterval(() => {
        now.value = new Date();

        if (!activeEvent.value && Date.now() - scheduleBuiltAt >= SCHEDULE_REBUILD_MS) {
            loadSchedule();
            return;
        }

        loadGameIcons();
        loadEventImages();
    }, 30_000);

    headerObserver = new ResizeObserver(fitBadges);
    [filtersPanel.value, gameBadgesEl.value, serverSelectEl.value].filter(Boolean).forEach((element) => {
        headerObserver.observe(element);
    });

    weeksObserver = new ResizeObserver(() => {
        cellWidth.value = weeksEl.value.querySelector('.cell').clientWidth;
        fitEvents();
    });
    if (weeksEl.value) weeksObserver.observe(weeksEl.value);

    document.fonts.ready.then(() => {
        fontsLoaded.value = true;
        fitEvents();
    });
});

onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onPinnedPointerDown);
    document.removeEventListener('keydown', onPinnedKeydown);
    if (clockTimer) window.clearInterval(clockTimer);
    cancelMoreClose();
    headerObserver?.disconnect();
    weeksObserver?.disconnect();
});
</script>
