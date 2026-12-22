import { createRecordsSession, parseRecordsPage } from '../../shared/pulls/clipboardRecords.js';

const POLL_MS = 250;

const START = { tone: 'wait', text: 'Open the Revelation Records, then press Ctrl+A and Ctrl+C', ready: 0 };

export function createClipboardSource({ readText, openOverlay, pollMs = POLL_MS }) {
    let running = false;

    async function findLink() {
        return { url: null, owner: null };
    }

    function fetchPulls(adapter, { uid, knownIds = new Set() }, onProgress = () => {}) {
        if (running) return Promise.reject(new Error('import_running'));

        running = true;

        return new Promise((resolve, reject) => {
            const session = createRecordsSession(adapter, knownIds);
            let last = null;
            let timer = null;
            let overlay = null;

            const finish = (error) => {
                clearInterval(timer);
                running = false;
                overlay?.close();

                if (error) {
                    reject(error);
                    return;
                }

                const list = session.records();

                if (list.length === 0 && knownIds.size === 0) reject(new Error('no_pulls_found'));
                else resolve({ uid: String(uid), timezone: null, lang: 'en-us', list });
            };

            const check = () => {
                const text = readText();

                if (text === last) return;

                last = text;

                const state = session.see(parseRecordsPage(text));

                if (!state) return;

                overlay.show(state);

                if (state.banner) onProgress({ banner: state.banner, count: state.pulls });
            };

            overlay = openOverlay({
                state: START,
                onFinish: () => finish(),
                onCancel: () => finish(new Error('import_cancelled')),
            });

            check();
            timer = setInterval(check, pollMs);
        });
    }

    return { findLink, fetchPulls };
}
