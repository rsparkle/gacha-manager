import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_AHEAD_MS, MAX_REMINDERS as WORKER_MAX_REMINDERS, isAllowedOrigin } from '../../push-worker/src/rules.js';
import { MAX_REMINDERS, REMINDER_HORIZON_MS } from '../../src/shared/pushReminders.js';
import { VAPID_PUBLIC_KEY, WEB_ORIGIN } from '../../src/shared/remote.js';

const wranglerVar = (name) => {
    const config = readFileSync(new URL('../../push-worker/wrangler.jsonc', import.meta.url), 'utf8');

    return config.match(new RegExp(`"${name}":\\s*"([^"]*)"`))?.[1];
};

describe('app and push worker agree', () => {
    it('the app never sends more reminders than the worker accepts', () => {
        expect(MAX_REMINDERS).toBeLessThanOrEqual(WORKER_MAX_REMINDERS);
    });

    it('the app never schedules further ahead than the worker accepts', () => {
        expect(REMINDER_HORIZON_MS).toBeLessThan(MAX_AHEAD_MS);
    });

    it('both use the same VAPID public key', () => {
        expect(wranglerVar('VAPID_PUBLIC_KEY')).toBe(VAPID_PUBLIC_KEY);
    });

    it('the worker allows the web app origin', () => {
        expect(isAllowedOrigin(WEB_ORIGIN, wranglerVar('ALLOWED_ORIGINS'))).toBe(true);
    });
});
