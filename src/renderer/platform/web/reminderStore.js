import { commit, settle } from './idb.js';

const DB_NAME = 'gacha-manager-push';
const STORE = 'reminders';

export const NOTIFICATION_TAG = 'gacha-manager-deadlines';

function open() {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'fireAt' });

    return settle(request);
}

async function update(change) {
    const db = await open();

    try {
        const transaction = db.transaction(STORE, 'readwrite');
        const result = change(transaction.objectStore(STORE));

        await commit(transaction);

        return result;
    } finally {
        db.close();
    }
}

export function saveReminders(reminders, now) {
    return update((store) => {
        store.delete(IDBKeyRange.lowerBound(now, true));
        reminders.forEach((reminder) => store.put(reminder));
    });
}

export const clearReminders = () => update((store) => store.clear());

export async function takeDueReminders(until) {
    const due = IDBKeyRange.upperBound(until);
    const request = await update((store) => {
        const all = store.getAll(due);

        store.delete(due);

        return all;
    });

    return request.result;
}
