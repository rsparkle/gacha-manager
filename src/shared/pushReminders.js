import { describeNotification, enabledAccounts, enabledTasks } from './deadlineNotifier.js';
import { gameLabel } from './format.js';
import { REMINDER_TYPES } from './settings.js';
import { DAY, HOUR, MINUTE } from './serverTime.js';
import { CUSTOM_TYPE, KNOWN_TASK_TYPES, isMonthlySubUrgent, urgentAt } from './tasks.js';

export const REMINDER_HORIZON_MS = 7 * DAY;
export const MAX_REMINDERS = 200;
export const NUDGE = { title: 'Gacha Manager', body: 'Open Gacha Manager to keep getting reminders' };

const MAX_PROBES = 400;
const PROBE_DELAY_MS = 1000;

const reminderType =(task) => (task.custom ? CUSTOM_TYPE : task.type);

export function reminderTypes(gameTasks) {
    const found = new Set(Object.values(gameTasks ?? {}).flatMap((game) => game.tasks.map((task) => task.type)));
    const extra = [...found].filter((type) => !KNOWN_TASK_TYPES.includes(type) && type !== CUSTOM_TYPE);

    return [...KNOWN_TASK_TYPES.filter((type) => found.has(type)), ...extra, CUSTOM_TYPE];
}

export function reminderAt(end, duration, lead) {
    if (lead === 'urgent') return urgentAt(end, duration);

    return Math.max(end - duration, end - lead * MINUTE);
}

function upcomingTasks({ groups, computeGroups, enabledAccountIds, lead, types, now, until }) {
    const reminders = new Map();
    const queued = new Set([now]);
    const queue = [now];

    const enqueue = (time) => {
        if (time >= until || queued.has(time)) return;

        queued.add(time);
        queue.push(time);
    };

    for (let probes = 0; queue.length > 0 && probes < MAX_PROBES; probes++) {
        queue.sort((a, b) => a - b);

        const time = queue.shift();

        const groupsAt = time === now ? groups : computeGroups(new Date(time));

        for (const { group, account, task } of enabledTasks(groupsAt, enabledAccountIds)) {
            if (!types.includes(reminderType(task))) continue;

            if (task.isDisabled) {
                if (task.startsIn > 0) enqueue(time + task.startsIn + PROBE_DELAY_MS);
                continue;
            }

            if (!task.duration) continue;

            const end = time + task.nextReset;

            enqueue(end + PROBE_DELAY_MS);

            if (task.isCompleted) continue;

            const fireAt = reminderAt(end, task.duration, lead);

            if (fireAt <= now || fireAt >= until) continue;

            reminders.set(`${group.name}:${account.id}:${task.id}:${end}`, {
                kind: 'task',
                game: gameLabel(group),
                fireAt,
                end,
            });
        }
    }

    return [...reminders.values()];
}

function upcomingSubs({ groups, enabledAccountIds, lead, monthlySubCheck, now, until }) {
    const reminders = [];

    for (const { group, account } of enabledAccounts(groups, enabledAccountIds, 'monthlySubNotifications')) {
        const remaining = account.monthlySubRemaining;

        if (group.custom || remaining == null) continue;

        const daily = (account.tasks.Daily ?? []).find((task) => !task.isDisabled && task.duration);

        if (!daily) continue;

        const firstEnd = now + daily.nextReset;

        for (let day = 0; ; day++) {
            const end = firstEnd + day * DAY;
            const fireAt = reminderAt(end, DAY, lead);

            if (fireAt >= until) break;

            const left = monthlySubCheck === 'calendar' ? remaining - day : remaining;

            if (fireAt > now && isMonthlySubUrgent(left)) {
                reminders.push({ kind: 'sub', game: gameLabel(group), fireAt, end });
            }
        }
    }

    return reminders;
}

export function computeReminders({
    computeGroups,
    enabledAccountIds,
    lead = 'urgent',
    types = REMINDER_TYPES,
    monthlySubCheck = 'calendar',
    now,
    horizon = REMINDER_HORIZON_MS,
}) {
    const until = Math.floor((now + horizon) / HOUR) * HOUR;
    const groups = computeGroups(new Date(now));
    const options = { groups, computeGroups, enabledAccountIds, lead, types, monthlySubCheck, now, until };
    const entries = [...upcomingTasks(options), ...upcomingSubs(options)];
    const nextMinute = Math.floor(now / MINUTE) * MINUTE + MINUTE;
    const slots = new Map();

    for (const entry of entries) {
        const fireAt = Math.max(Math.floor(entry.fireAt / MINUTE) * MINUTE, nextMinute);

        if (fireAt >= until) continue;
        if (!slots.has(fireAt)) slots.set(fireAt, []);

        slots.get(fireAt).push(entry);
    }

    const reminders = [...slots.entries()]
        .sort(([a], [b]) => a - b)
        .slice(0, MAX_REMINDERS - 1)
        .map(([fireAt, slot]) => ({
            fireAt,
            ...describeNotification(
                slot.filter((entry) => entry.kind === 'task'),
                slot.filter((entry) => entry.kind === 'sub'),
            ),
            deadline: Math.min(...slot.map((entry) => entry.end)),
        }));

    const truncated = reminders.length === MAX_REMINDERS - 1;

    reminders.push({ fireAt: truncated ? reminders.at(-1).fireAt + MINUTE : until, ...NUDGE, deadline: null });

    return reminders;
}
