import { DAY, MINUTE, localDate, parseClock, shiftDate, toDateKey, zonedInstant } from './serverTime.js';
import {
    anchoredWindow,
    applyResetWindow,
    dailyWindow,
    getLastDailyReset,
    monthlyWindow,
    weeklyWindow,
} from './resetWindows.js';
import {
    currentPatch,
    patchEndDate,
    patchOn,
    patchSecondPhaseDate,
    patchSettings,
    patchStartDate,
    settingsClock,
    settingsOn,
    validatePatches,
    maintenanceMinutes,
} from './patches.js';

const LITERAL_TIME = /^(\d{1,2}:\d{2})@(server|global)$/;
const PATCH_DATE = /^(patchStart|secondPhase|patchEnd)([+-]\d+)?$/;
const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

const TIMES = ['dailyReset', 'maintenanceStart', 'maintenanceEnd', 'secondPhase', 'eventStart', 'eventEnd'];
const ESTIMATE = { minutes: 0, zone: 8, estimated: true };

const KIND_FIELDS = {
    daily: [],
    weekly: ['weekday'],
    monthly: ['monthDays'],
    interval: ['anchor', 'intervalDays', 'startTime', 'patchCollision'],
    window: ['startDate', 'endDate', 'startTime', 'endTime'],
};

const validDate = (value) => typeof value === 'string' && PLAIN_DATE.test(value) && Number.isFinite(Date.parse(value));

const OVERRIDE_KINDS = ['weekly', 'monthly', 'interval'];
const OVERRIDE_FIELDS = ['days', 'endDate', 'endTime', 'off'];

export function createResetProcessor(GAME_CONFIG, GAME_TASKS) {
    const CLOCKS = new Map();

    function literalTime(time) {
        const match = LITERAL_TIME.exec(time);

        return match ? { minutes: parseClock(match[1], 'time'), scope: match[2] } : null;
    }

    function clockFor(time, { clock, server }) {
        const scoped = (spec) => ({
            minutes: spec.minutes,
            zone: spec.scope === 'server' ? server.zone : clock.globalOffset,
        });

        const literal = literalTime(time);

        if (literal) return scoped(literal);

        const maintenance = clock.maintenance.first_phase;

        switch (time) {
            case 'maintenanceStart':
                return { minutes: maintenance.startMinutes, zone: clock.globalOffset };
            case 'maintenanceEnd':
                return { minutes: maintenance.startMinutes + maintenance.durationMinutes, zone: clock.globalOffset };
            case 'secondPhase':
                return scoped(clock.secondPhase);
            case 'eventStart':
                return clock.eventStart ? scoped(clock.eventStart) : ESTIMATE;
            case 'eventEnd':
                return clock.eventEnd ? scoped(clock.eventEnd) : ESTIMATE;
            default:
                return { minutes: server.resetMinutes, zone: server.zone };
        }
    }

    function resolveAt(label, time, context) {
        const dateKey = toDateKey(label);
        const clock = settingsClock(context.gameName, settingsOn(context.gameConfig, dateKey));
        const { minutes, zone, estimated = false } = clockFor(time, { ...context, clock });

        return { at: zonedInstant(dateKey, minutes, zone), estimated };
    }

    function atLabel(label, time, context) {
        return resolveAt(label, time, context).at;
    }

    function windowPatch({ gameConfig, now, reset }) {
        if (PLAIN_DATE.test(reset.startDate)) return patchOn(gameConfig, reset.startDate);

        if (PLAIN_DATE.test(reset.endDate ?? '')) return patchOn(gameConfig, shiftDate(reset.endDate, -1));

        return currentPatch(gameConfig, now);
    }

    function resolveDate(value, context, patch = currentPatch(context.gameConfig, context.now)) {
        const match = PATCH_DATE.exec(value);

        if (!match) return value;

        const base = {
            patchStart: patchStartDate(patch),
            secondPhase: patchSecondPhaseDate(patch),
            patchEnd: patchEndDate(patch),
        }[match[1]];

        return shiftDate(base, Number(match[2] ?? 0));
    }

    function getPatchMaintenanceStarts(context) {
        return ['patchStart', 'patchEnd'].map((label) =>
            atLabel(resolveDate(label, context), 'maintenanceStart', context),
        );
    }

    function getIntervalWindow(context) {
        const { now, reset } = context;

        const startTime = reset.startTime ?? 'dailyReset';
        const { zone } = clockFor(startTime, context);
        const anchor = atLabel(reset.anchor, startTime, context);

        let { last, next } = anchoredWindow({ now, anchor, intervalDays: reset.intervalDays, zone });

        if (reset.patchCollision) {
            const maintenanceStart = getPatchMaintenanceStarts(context).find(
                (start) => Math.abs(next.getTime() - start.getTime()) <= DAY,
            );

            if (maintenanceStart) next = maintenanceStart;
        }

        return { last, next, isDisabled: now >= next };
    }

    function getWindow(context) {
        const { now, reset } = context;
        const patch = windowPatch(context);

        const start = resolveAt(resolveDate(reset.startDate, context, patch), reset.startTime ?? 'eventStart', context);
        const end = reset.endDate
            ? resolveAt(resolveDate(reset.endDate, context, patch), reset.endTime ?? 'eventEnd', context)
            : null;
        const last = start.at;
        const next = end?.at ?? null;

        return {
            last,
            next,
            isDisabled: now < last || (next !== null && now >= next),
            startEstimated: start.estimated,
            endEstimated: Boolean(end?.estimated),
        };
    }

    const RESET_HANDLERS = {
        daily: dailyWindow,
        weekly: weeklyWindow,
        monthly: monthlyWindow,
        interval: getIntervalWindow,
        window: getWindow,
    };

    function cycleTime(reset) {
        return reset.kind === 'interval' ? (reset.startTime ?? 'dailyReset') : 'dailyReset';
    }

    function overrideWindow(context, taskId, dateKey, override) {
        const { reset } = context;
        const time = cycleTime(reset);
        const { zone } = clockFor(time, context);
        const last = atLabel(dateKey, time, context);
        const natural = RESET_HANDLERS[reset.kind]({
            ...context,
            now: last,
            lastDailyReset: getLastDailyReset(last, context.server),
        });

        if (override.off) return { last, next: natural.next, isDisabled: true };

        const endDate =
            override.endDate ??
            (override.days ? shiftDate(dateKey, override.days) : toDateKey(localDate(natural.next, zone)));
        const next = atLabel(endDate, override.endTime ?? time, context);

        if (next <= last) {
            throw new Error(`Task ${taskId}: override ${dateKey} ends before it starts`);
        }

        return { last, next, isDisabled: false };
    }

    function applyOverrides(context, taskId, overrides, base) {
        const { now } = context;
        const windows = Object.entries(overrides)
            .map(([dateKey, override]) => overrideWindow(context, taskId, dateKey, override))
            .sort((a, b) => a.last - b.last);

        windows.slice(1).forEach((window, index) => {
            if (window.last < windows[index].next) {
                throw new Error(`Task ${taskId}: overrides overlap`);
            }
        });

        const active = windows.find((window) => window.last <= now && now < window.next);

        if (active) return active;

        const ended = windows.findLast((window) => window.next <= now && window.next > base.last);
        const upcoming = windows.find((window) => window.last > now && window.last < base.next);

        return {
            ...base,
            ...(ended && { last: ended.next }),
            ...(upcoming && { next: upcoming.last }),
        };
    }

    function validateTime(time, taskId) {
        if (LITERAL_TIME.test(time)) {
            try {
                literalTime(time);
            } catch {
                throw new Error(`Invalid time "${time}" for task: ${taskId}`);
            }

            return;
        }

        if (!TIMES.includes(time)) {
            throw new Error(`Invalid time "${time}" for task: ${taskId}`);
        }
    }

    function validateReset(reset, taskId, gameConfig) {
        const fail = () => {
            throw new Error(`Invalid reset configuration for task: ${taskId}`);
        };

        if (!reset || !Object.hasOwn(RESET_HANDLERS, reset.kind)) fail();

        for (const key of Object.keys(reset)) {
            if (key !== 'kind' && !KIND_FIELDS[reset.kind].includes(key)) {
                throw new Error(`Task ${taskId}: "${key}" is not used by kind "${reset.kind}"`);
            }
        }

        const validWeekday = (value) => Number.isInteger(value) && value >= 0 && value <= 6;
        const validDay = (day) => Number.isInteger(day) && day >= 1 && day <= 31;
        const validWindowDate = (value) => typeof value === 'string' && (PATCH_DATE.test(value) || validDate(value));

        if (reset.kind === 'weekly') {
            if (reset.weekday === undefined && gameConfig.weekly_reset_weekday === undefined) {
                throw new Error(`Task ${taskId} has no weekday and the game has no weekly_reset_weekday setting`);
            }

            if (!validWeekday(reset.weekday ?? gameConfig.weekly_reset_weekday)) fail();
        }

        if (
            reset.kind === 'monthly' &&
            (!Array.isArray(reset.monthDays) || !reset.monthDays.length || !reset.monthDays.every(validDay))
        ) {
            fail();
        }

        if (reset.kind === 'interval') {
            if (
                !validDate(reset.anchor) ||
                !Number.isInteger(reset.intervalDays) ||
                reset.intervalDays <= 0 ||
                (reset.patchCollision !== undefined && typeof reset.patchCollision !== 'boolean')
            ) {
                fail();
            }

            validateTime(reset.startTime ?? 'dailyReset', taskId);
        }

        if (reset.kind === 'window') {
            if (!validWindowDate(reset.startDate) || (reset.endDate != null && !validWindowDate(reset.endDate))) {
                throw new Error(`Invalid window dates for task: ${taskId}`);
            }

            validateTime(reset.startTime ?? 'eventStart', taskId);
            validateTime(reset.endTime ?? 'eventEnd', taskId);
        }
    }

    function validateOverrides(task) {
        const { id: taskId, overrides } = task;
        const fail = (dateKey = 'list') => {
            throw new Error(`Invalid override ${dateKey} for task: ${taskId}`);
        };

        if (!OVERRIDE_KINDS.includes(task.reset.kind)) {
            throw new Error(`Task ${taskId}: overrides are not used by kind "${task.reset.kind}"`);
        }

        if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) fail();

        for (const [dateKey, override] of Object.entries(overrides)) {
            if (!validDate(dateKey) || !override || typeof override !== 'object' || Array.isArray(override)) {
                fail(dateKey);
            }

            const keys = Object.keys(override);

            if (!keys.length || keys.some((key) => !OVERRIDE_FIELDS.includes(key))) fail(dateKey);

            if ('off' in override && (override.off !== true || keys.length > 1)) fail(dateKey);

            if ('days' in override && 'endDate' in override) fail(dateKey);

            if ('days' in override && (!Number.isInteger(override.days) || override.days <= 0)) fail(dateKey);

            if ('endDate' in override && (!validDate(override.endDate) || override.endDate <= dateKey)) fail(dateKey);

            if ('endTime' in override) validateTime(override.endTime, taskId);
        }
    }

    for (const gameName of Object.keys(GAME_TASKS)) {
        if (!GAME_CONFIG[gameName]) {
            throw new Error(`Missing game configuration: ${gameName}`);
        }
    }

    for (const [gameName, gameConfig] of Object.entries(GAME_CONFIG)) {
        if (!GAME_TASKS[gameName]) {
            throw new Error(`Missing task configuration: ${gameName}`);
        }

        validatePatches(gameName, gameConfig);
        CLOCKS.set(gameName, settingsClock(gameName, gameConfig));

        for (const patch of gameConfig.patches) {
            settingsClock(`${gameName} ${patch.version}`, patchSettings(gameConfig, patch));
        }
    }

    const tasksByGame = new Map();

    for (const [gameName, gameTasks] of Object.entries(GAME_TASKS)) {
        const tasks = new Map();

        for (const task of gameTasks.tasks) {
            if (tasks.has(task.id)) {
                throw new Error(`Duplicate task ID: ${task.id}`);
            }

            validateReset(task.reset, task.id, GAME_CONFIG[gameName]);
            if (task.overrides !== undefined) validateOverrides(task);
            tasks.set(task.id, task);
        }

        tasksByGame.set(gameName, tasks);
    }

    function serverContext(gameName, serverName, now) {
        const clock = CLOCKS.get(gameName);
        const server = clock?.servers[serverName];

        if (!server) {
            throw new Error(`Unknown server for ${gameName} / ${serverName}`);
        }

        return {
            now,
            gameName,
            gameConfig: GAME_CONFIG[gameName],
            clock,
            server,
            lastDailyReset: getLastDailyReset(now, server),
        };
    }

    function getResetWindow(gameName, taskId, context) {
        const definition = tasksByGame.get(gameName)?.get(taskId);

        if (!definition) {
            throw new Error(`Unknown task: ${gameName} / ${taskId}`);
        }

        const reset = definition.reset;
        const resetContext = { ...context, reset };
        const baseWindow = RESET_HANDLERS[reset.kind](resetContext);
        const resetWindow = definition.overrides
            ? applyOverrides(resetContext, taskId, definition.overrides, baseWindow)
            : baseWindow;
        const { last, next } = resetWindow;

        if (!Number.isFinite(last?.getTime())) {
            throw new Error(`Invalid reset start for task: ${taskId}`);
        }

        if (next !== null && (!Number.isFinite(next?.getTime()) || next <= last)) {
            throw new Error(`Invalid reset end for task: ${taskId}`);
        }

        return resetWindow;
    }

    function disableTask(task) {
        task.isDisabled = true;
        task.duration = 0;
        task.nextReset = 0;
        task.startsIn = null;
        task.startEstimated = false;
        task.endEstimated = false;
        task.isCompleted = false;
    }

    function assertValidNow(now) {
        if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
            throw new Error('Invalid current date');
        }
    }

    function computeSingleAccountResetData(account, gameName, now = new Date()) {
        assertValidNow(now);

        const tasks = Object.values(account.tasks).flat();
        let context;

        try {
            context = serverContext(gameName, account.server, now);
        } catch (err) {
            console.error(err.message);
            tasks.forEach(disableTask);
            return account;
        }

        for (const task of tasks) {
            try {
                applyResetWindow(task, getResetWindow(gameName, task.id, context), now);
            } catch (err) {
                console.error(err.message);
                disableTask(task);
            }
        }

        return account;
    }

    function dryRun(now = new Date()) {
        for (const [gameName, tasks] of tasksByGame) {
            for (const serverName of Object.keys(CLOCKS.get(gameName).servers)) {
                const context = serverContext(gameName, serverName, now);

                for (const taskId of tasks.keys()) {
                    getResetWindow(gameName, taskId, context);
                }
            }
        }
    }

    dryRun();

    function getIncomingMaintenanceTime(gameGroup, now) {
        const gameConfig = GAME_CONFIG[gameGroup.name];
        const patch = currentPatch(gameConfig, now);

        if (!patch) return null;

        const zone = gameConfig.global_utc_offset;

        const cycles = [
            [patchStartDate(patch), 'first_phase'],
            [patchSecondPhaseDate(patch), 'second_phase'],
            [patchEndDate(patch), 'first_phase'],
        ];

        for (const [date, phase] of cycles) {
            const minutes = maintenanceMinutes(settingsOn(gameConfig, date), phase);

            if (!minutes) continue;

            const timeLeft = zonedInstant(date, minutes.start, zone) - now;
            const duration = (minutes.open - minutes.start) * MINUTE;

            if (timeLeft <= 0 && timeLeft > -duration)
                return { type: 'maintenance_ongoing', time: timeLeft + duration };
            if (timeLeft > 0 && timeLeft <= DAY) return { type: 'maintenance_upcoming', time: timeLeft };
        }

        return null;
    }

    function computeTaskResetData(gameGroups, now = new Date()) {
        gameGroups.forEach((gameGroup) => {
            gameGroup.accounts.forEach((account) => {
                computeSingleAccountResetData(account, gameGroup.name, now);
            });

            gameGroup.maintenance = getIncomingMaintenanceTime(gameGroup, now);
        });

        return gameGroups;
    }

    function getLastDailyResetFor(gameName, serverName, now = new Date()) {
        const server = CLOCKS.get(gameName)?.servers[serverName];

        if (!server) {
            throw new Error(`Unknown server for ${gameName} / ${serverName}`);
        }

        return getLastDailyReset(now, server);
    }

    return { computeTaskResetData, computeSingleAccountResetData, getLastDailyReset: getLastDailyResetFor };
}
