import { PUSH_URL, VAPID_PUBLIC_KEY, fetchWithTimeout } from '../../../shared/remote.js';
import { DAY } from '../../../shared/serverTime.js';
import { clearReminders, saveReminders } from './reminderStore.js';
import { KEYS, readJson, remove, writeJson } from './storage.js';

const REQUEST_TIMEOUT_MS = 10000;
const SYNC_DELAY_MS = 1500;
const RESYNC_MS = DAY;

export const PUSH_HINTS = {
    install:
        'On iPhone and iPad, add Gacha Manager to your Home Screen first (Share → Add to Home Screen), then open it from there',
    unsupported: "This browser doesn't support push notifications",
    blocked: 'Notifications are blocked for this site. Allow them in your browser settings to turn this on',
};

let registration = null;

const serviceWorkerSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

const pushSupported = () =>
    serviceWorkerSupported() && typeof Notification !== 'undefined' && typeof PushManager !== 'undefined';

function isIos() {
    const { userAgent, maxTouchPoints } = navigator;

    return /iP(hone|ad|od)/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function isInstalled() {
    return navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

const needsInstall = () => isIos() && !isInstalled();

export function registerServiceWorker() {
    if (!serviceWorkerSupported()) return Promise.resolve(null);

    registration ??= navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.error('Service worker registration failed:', err);
        registration = null;

        return null;
    });

    return registration;
}

async function activeRegistration() {
    if (!(await registerServiceWorker())) throw new Error('The service worker could not be started');

    return navigator.serviceWorker.ready;
}

const readState = () => readJson(KEYS.push);

const writeState = (state) => (state ? writeJson(KEYS.push, state) : remove(KEYS.push));

export const isPushEnabled = () => pushSupported() && Notification.permission === 'granted' && readState() !== null;

export function pushStatus() {
    if (needsInstall()) return 'install';
    if (!pushSupported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';

    return isPushEnabled() ? 'on' : 'off';
}

function request(method, path, body) {
    return fetchWithTimeout(
        `${PUSH_URL}${path}`,
        REQUEST_TIMEOUT_MS,
        async (response) => ({
            ok: response.ok,
            status: response.status,
            data: response.headers.get('Content-Type')?.includes('json') ? await response.json() : null,
        }),
        {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        },
    );
}

function vapidKey() {
    const base64 = VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/');

    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function sameKey(buffer, key) {
    if (!buffer) return false;

    const bytes = new Uint8Array(buffer);

    return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}

const hasCurrentKey = (subscription) =>
    subscription !== null && sameKey(subscription.options.applicationServerKey, vapidKey());

async function pushSubscription(serviceWorker) {
    const existing = await serviceWorker.pushManager.getSubscription();

    if (hasCurrentKey(existing)) return existing;

    await existing?.unsubscribe();

    return serviceWorker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKey() });
}

async function register(subscription) {
    const previous = readState();

    if (previous) request('DELETE', '/subscribe', { id: previous.id }).catch(() => {});

    const response = await request('POST', '/subscribe', { endpoint: subscription.endpoint });

    if (!response.ok) throw new Error(`Push subscription failed with status ${response.status}`);

    const state = { id: response.data.id, endpoint: subscription.endpoint, synced: null };

    writeState(state);

    return state;
}

export async function enablePush() {
    const status = pushStatus();

    if (status !== 'on' && status !== 'off') throw new Error(PUSH_HINTS[status]);
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') throw new Error(PUSH_HINTS.blocked);

    try {
        await register(await pushSubscription(await activeRegistration()));
    } catch (err) {
        console.error('Enabling push notifications failed:', err);
        throw new Error('Push notifications could not be turned on, try again later', { cause: err });
    }
}

export async function disablePush() {
    const state = readState();

    writeState(null);

    const serviceWorker = await activeRegistration().catch(() => null);

    await Promise.allSettled([
        state && request('DELETE', '/subscribe', { id: state.id }),
        serviceWorker?.pushManager.getSubscription().then((subscription) => subscription?.unsubscribe()),
        clearReminders(),
    ]);
}

async function currentState() {
    const state = readState();
    const subscription = await pushSubscription(await activeRegistration());

    if (subscription.endpoint === state.endpoint) return { state, subscription };

    return { state: await register(subscription), subscription };
}

async function putReminders(state, subscription, fireAt) {
    let response = await request('PUT', '/reminders', { id: state.id, fireAt });

    if (response.status === 404) {
        state = await register(subscription);
        response = await request('PUT', '/reminders', { id: state.id, fireAt });
    }

    if (!response.ok) throw new Error(`Reminder sync failed with status ${response.status}`);

    return state;
}

export function createPushSync(computeReminders) {
    let timeout = null;
    let running = Promise.resolve();

    async function sync() {
        if (!isPushEnabled()) return;

        const now = Date.now();
        const reminders = computeReminders(now);
        const fireAt = reminders.map((reminder) => reminder.fireAt);
        const key = fireAt.join(',');

        await saveReminders(reminders, now);

        const { state, subscription } = await currentState();

        if (state.synced?.key === key && now - state.synced.at < RESYNC_MS) return;

        const saved = await putReminders(state, subscription, fireAt);

        writeState({ ...saved, synced: { key, at: now } });
    }

    function run() {
        timeout = null;
        running = running.then(sync).catch((err) => console.error('Push reminder sync failed:', err));

        return running;
    }

    return {
        schedule() {
            clearTimeout(timeout);
            timeout = setTimeout(run, SYNC_DELAY_MS);
        },
        now() {
            clearTimeout(timeout);

            return run();
        },
    };
}
