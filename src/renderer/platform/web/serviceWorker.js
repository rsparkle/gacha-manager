import { NOTIFICATION_TAG, takeDueReminders } from './reminderStore.js';

const ICON = 'icons/icon-192.png';
const BADGE = 'icons/badge-96.png';
const DUE_SLACK_MS = 60 * 1000;

const FALLBACK = {
    title: 'Gacha Manager',
    body: 'Open Gacha Manager to check your tasks',
};

function show({ title, body }) {
    return self.registration.showNotification(title, {
        body,
        icon: ICON,
        badge: BADGE,
        tag: NOTIFICATION_TAG,
        renotify: true,
    });
}

async function dueReminder() {
    const now = Date.now();
    const reminders = await takeDueReminders(now + DUE_SLACK_MS);

    return reminders.filter((reminder) => reminder.deadline === null || reminder.deadline > now).at(-1) ?? null;
}

async function showDueReminder() {
    let reminder = null;

    try {
        reminder = await dueReminder();
    } catch (err) {
        console.error('Reading reminders failed:', err);
    }

    return show(reminder ?? FALLBACK);
}

async function focusApp() {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

    if (windows.length > 0) return windows[0].focus();

    return self.clients.openWindow(self.registration.scope);
}

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => event.waitUntil(showDueReminder()));

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(focusApp());
});
