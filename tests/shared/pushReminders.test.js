import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccountService } from '../../src/shared/accounts/accountService.js';
import { MAX_REMINDERS, NUDGE, computeReminders, reminderAt, reminderTypes } from '../../src/shared/pushReminders.js';
import { createMemoryStorage, createStore } from '../helpers/stores.js';
import { makeConfig, makeTask, makeTasks } from '../helpers/builders.js';

const GAME = 'Test';
const NOW = Date.parse('2026-10-20T12:00:00Z');
const NUDGE_AT = Date.parse('2026-10-27T12:00:00Z');
const MINUTE = 60 * 1000;
const config = makeConfig({ [GAME]: {} });
const tasks = makeTasks({
    [GAME]: [makeTask('daily', { kind: 'daily' }), makeTask('weekly', { kind: 'weekly' }, { type: 'Weekly' })],
});
const dailyOnly = makeTasks({ [GAME]: [makeTask('daily', { kind: 'daily' })] });

const at = (value) => Date.parse(value);

function account(overrides = {}) {
    return { id: 'acc-1', uid: '', server: 'Asia', label: '', tasks: {}, ...overrides };
}

function start({ accounts = [account()], enabled = ['acc-1'], subs = [], gameTasks = dailyOnly } = {}) {
    const store = createStore({
        deadlineNotifications: { [GAME]: enabled },
        monthlySubNotifications: { [GAME]: subs },
    });
    const service = createAccountService({ storage: createMemoryStorage({ [GAME]: accounts }), settings: store });

    service.setGameData({ config, tasks: gameTasks });

    return { service, store };
}

function compute(service, options = {}) {
    return computeReminders({
        computeGroups: (time) => service.computeGroups(time),
        enabledAccountIds: (key, gameName) => service.getAccountIds(key, gameName),
        now: NOW,
        ...options,
    });
}

const fireTimes = (reminders) => reminders.map((reminder) => new Date(reminder.fireAt).toISOString());

const dailyFireTimes = (days) => days.map((day) => `2026-10-${day}T15:26:00.000Z`);

const nudge = { fireAt: NUDGE_AT, ...NUDGE, deadline: null };

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('reminderTypes', () => {
    it('lists the task types in the game data in the usual order, then custom tasks', () => {
        const gameTasks = makeTasks({
            A: [makeTask('e', {}, { type: 'Event' }), makeTask('d', {})],
            B: [makeTask('w', {}, { type: 'Weekly' }), makeTask('d2', {})],
        });

        expect(reminderTypes(gameTasks)).toEqual(['Daily', 'Weekly', 'Event', 'Custom']);
    });

    it('puts types the app does not know yet after the known ones', () => {
        const gameTasks = makeTasks({
            A: [makeTask('b', {}, { type: 'Boss Rush' }), makeTask('s', {}, { type: 'Seasonal' }), makeTask('d', {})],
        });

        expect(reminderTypes(gameTasks)).toEqual(['Daily', 'Seasonal', 'Boss Rush', 'Custom']);
    });

    it('only offers custom tasks before game data loads', () => {
        expect(reminderTypes(null)).toEqual(['Custom']);
    });
});

describe('reminderAt', () => {
    it('uses the desktop urgency rule by default', () => {
        expect(reminderAt(at('2026-10-20T20:00:00Z'), 24 * 60 * MINUTE, 'urgent')).toBe(at('2026-10-20T15:26:24Z'));
    });

    it('subtracts a fixed lead time in minutes', () => {
        expect(reminderAt(at('2026-10-20T20:00:00Z'), 24 * 60 * MINUTE, 60)).toBe(at('2026-10-20T19:00:00Z'));
    });

    it('never fires before the task opens', () => {
        expect(reminderAt(at('2026-10-20T20:00:00Z'), 30 * MINUTE, 60)).toBe(at('2026-10-20T19:30:00Z'));
    });
});

describe('computeReminders', () => {
    it('schedules every daily cycle in the next week, then the nudge', () => {
        const { service } = start();
        const reminders = compute(service);

        expect(fireTimes(reminders)).toEqual([
            ...dailyFireTimes([20, 21, 22, 23, 24, 25, 26]),
            '2026-10-27T12:00:00.000Z',
        ]);
        expect(reminders[0]).toEqual({
            fireAt: at('2026-10-20T15:26:00Z'),
            title: 'Some tasks are approaching their deadline!',
            body: `There is 1 task approaching its deadline in ${GAME}`,
            deadline: at('2026-10-20T20:00:00Z'),
        });
        expect(reminders.at(-1)).toEqual(nudge);
    });

    it('skips the current cycle of a task that is done but keeps the next ones', () => {
        const { service } = start({ accounts: [account({ tasks: { daily: '2026-10-20T10:00:00.000Z' } })] });

        expect(fireTimes(compute(service)).slice(0, 2)).toEqual(dailyFireTimes([21, 22]));
    });

    it('skips reminders whose time already passed', () => {
        vi.setSystemTime(at('2026-10-20T19:00:00Z'));
        const { service } = start();

        expect(fireTimes(compute(service, { now: at('2026-10-20T19:00:00Z') }))[0]).toBe(dailyFireTimes([21])[0]);
    });

    it('uses a fixed lead time', () => {
        const { service } = start();

        expect(fireTimes(compute(service, { lead: 60 })).slice(0, 2)).toEqual([
            '2026-10-20T19:00:00.000Z',
            '2026-10-21T19:00:00.000Z',
        ]);
    });

    it('merges reminders due at the same minute into one', () => {
        const { service } = start({
            accounts: [account(), account({ id: 'acc-2' })],
            enabled: ['acc-1', 'acc-2'],
        });
        const [first] = compute(service);

        expect(first.body).toBe(`There are 2 tasks approaching their deadlines in ${GAME}`);
    });

    it('only covers accounts with task notifications on', () => {
        const { service } = start({ accounts: [account(), account({ id: 'acc-2' })], enabled: ['acc-2'] });

        expect(compute(service)[0].body).toBe(`There is 1 task approaching its deadline in ${GAME}`);

        const { service: none } = start({ enabled: [] });

        expect(compute(none)).toEqual([nudge]);
    });

    it('only covers the chosen task types', () => {
        const { service } = start({ gameTasks: tasks });
        const all = compute(service);
        const weeklyOnly = compute(service, { types: ['Weekly'] });

        expect(all.length).toBeGreaterThan(weeklyOnly.length);
        expect(weeklyOnly.map((reminder) => reminder.deadline)).toEqual([at('2026-10-25T20:00:00Z'), null]);
        expect(compute(service, { types: [] })).toEqual([nudge]);
    });

    it('rounds reminder times down to the minute so they never arrive after the deadline', () => {
        const { service } = start();

        expect(compute(service).every((reminder) => reminder.fireAt % MINUTE === 0)).toBe(true);
        expect(compute(service)[0].fireAt).toBeLessThan(
            reminderAt(at('2026-10-20T20:00:00Z'), 24 * 60 * MINUTE, 'urgent'),
        );
    });

    it('moves a reminder due later this minute to the next minute', () => {
        const now = at('2026-10-20T15:26:10Z');

        vi.setSystemTime(now);
        const { service } = start();

        expect(fireTimes(compute(service, { now }))[0]).toBe('2026-10-20T15:27:00.000Z');
    });

    it('caps the number of reminders and puts the nudge right after the last one', () => {
        const { service } = start({ gameTasks: tasks });
        const reminders = compute(service, { horizon: 400 * 24 * 60 * MINUTE });

        expect(reminders).toHaveLength(MAX_REMINDERS);
        expect(reminders.at(-1).fireAt).toBe(reminders.at(-2).fireAt + MINUTE);
        expect(reminders.at(-1).title).toBe(NUDGE.title);
    });
});

describe('monthly subscriptions', () => {
    it('counts calendar days down and reminds while the sub is running out', () => {
        const { service } = start({ accounts: [account({ monthlySubRemaining: 6 })], enabled: [], subs: ['acc-1'] });
        const reminders = compute(service);

        expect(fireTimes(reminders)).toEqual([...dailyFireTimes([22, 23, 24, 25]), '2026-10-27T12:00:00.000Z']);
        expect(reminders[0]).toMatchObject({
            title: 'A monthly subscription is running out!',
            body: `Monthly subscription running out in ${GAME}`,
        });
    });

    it('keeps reminding every day when days only count down with the daily task', () => {
        const { service } = start({ accounts: [account({ monthlySubRemaining: 3 })], enabled: [], subs: ['acc-1'] });

        expect(fireTimes(compute(service, { monthlySubCheck: 'dailyTask' })).slice(0, -1)).toEqual(
            dailyFireTimes([20, 21, 22, 23, 24, 25, 26]),
        );
    });

    it('shares a reminder with the daily task due at the same time', () => {
        const { service } = start({ accounts: [account({ monthlySubRemaining: 3 })], subs: ['acc-1'] });

        expect(compute(service)[0]).toMatchObject({
            title: 'Tasks and subscriptions need your attention!',
            body: `There is 1 task approaching its deadline in ${GAME}\nMonthly subscription running out in ${GAME}`,
        });
    });

    it('skips subs without a day count or with notifications off', () => {
        const { service } = start({ accounts: [account()], enabled: [], subs: ['acc-1'] });
        const { service: off } = start({ accounts: [account({ monthlySubRemaining: 3 })], enabled: [], subs: [] });

        expect(compute(service)).toEqual([nudge]);
        expect(compute(off)).toEqual([nudge]);
    });
});

describe('custom tasks', () => {
    function startCustom() {
        const store = createStore();
        const service = createAccountService({ storage: createMemoryStorage(), settings: store });

        service.setGameData({ config, tasks: dailyOnly });

        const { key, account: created } = service.createCustomGame();

        store.set('deadlineNotifications', { [key]: [created.id] });

        return { service, key };
    }

    it('reminds before a custom deadline under the custom game name', () => {
        const { service, key } = startCustom();

        service.addCustomTask(key, { label: 'Event', category: 'Events', minutes: 100 });

        expect(compute(service)[0]).toEqual({
            fireAt: at('2026-10-20T13:21:00Z'),
            title: 'Some tasks are approaching their deadline!',
            body: 'There is 1 task approaching its deadline in My Game',
            deadline: at('2026-10-20T13:40:00Z'),
        });
        expect(compute(service, { types: ['Daily', 'Event'] })).toEqual([nudge]);
    });

    it('covers custom tasks that have not opened yet', () => {
        const { service, key } = startCustom();

        service.addCustomTask(key, {
            label: 'Abyss',
            category: 'Endgame',
            reset: { kind: 'cycle', startsAt: '2026-10-22T00:00:00Z', endsAt: '2026-10-23T00:00:00Z' },
        });

        expect(fireTimes(compute(service))[0]).toBe('2026-10-22T19:26:00.000Z');
    });
});
