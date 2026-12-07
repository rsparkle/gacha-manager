import { describe, expect, it } from 'vitest';
import {
    DAY,
    MAX_REMINDERS,
    chunk,
    diffFireTimes,
    isAllowedOrigin,
    isPushEndpoint,
    isSubscriptionId,
    parseFireTimes,
} from '../../push-worker/src/rules.js';

const ALLOWED = 'https://rsparkle.github.io, http://localhost:5173,https://*.trycloudflare.com';
const NOW = Date.UTC(2026, 11, 6, 12);

describe('isPushEndpoint', () => {
    it.each([
        'https://fcm.googleapis.com/fcm/send/abc',
        'https://updates.push.services.mozilla.com/wpush/v2/abc',
        'https://web.push.apple.com/QGx',
        'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ])('accepts %s', (endpoint) => {
        expect(isPushEndpoint(endpoint)).toBe(true);
    });

    it.each([
        'http://fcm.googleapis.com/fcm/send/abc',
        'https://fcm.googleapis.com:8443/fcm/send/abc',
        'https://user:pass@fcm.googleapis.com/fcm/send/abc',
        'https://evil.example.com/fcm.googleapis.com',
        'https://fcm.googleapis.com.evil.example.com/x',
        'https://notify.windows.com.evil.example.com/x',
        'not a url',
        `https://fcm.googleapis.com/${'a'.repeat(2048)}`,
        42,
        null,
    ])('rejects %s', (endpoint) => {
        expect(isPushEndpoint(endpoint)).toBe(false);
    });
});

describe('isSubscriptionId', () => {
    it('accepts a UUID', () => {
        expect(isSubscriptionId(crypto.randomUUID())).toBe(true);
    });

    it.each(['', 'abc', "1' OR 1=1", 7, null])('rejects %s', (id) => {
        expect(isSubscriptionId(id)).toBe(false);
    });
});

describe('parseFireTimes', () => {
    it('drops past and far-future times, dedupes and sorts', () => {
        expect(parseFireTimes([NOW + 3000, NOW - 1, NOW + 1000, NOW + 3000, NOW + 16 * DAY, NOW], NOW)).toEqual([
            NOW + 1000,
            NOW + 3000,
        ]);
    });

    it('keeps a time exactly at the horizon', () => {
        expect(parseFireTimes([NOW + 15 * DAY], NOW)).toEqual([NOW + 15 * DAY]);
    });

    it.each([
        ['not an array', 'x'],
        ['too many', Array.from({ length: MAX_REMINDERS + 1 }, (_, i) => NOW + i + 1)],
        ['a string time', [String(NOW + 1)]],
        ['a fractional time', [NOW + 1.5]],
    ])('rejects %s', (_, value) => {
        expect(parseFireTimes(value, NOW)).toBeNull();
    });
});

describe('diffFireTimes', () => {
    it('lists only what changed', () => {
        expect(diffFireTimes([1, 2, 3], [2, 3, 4, 5])).toEqual({ added: [4, 5], removed: [1] });
    });

    it('is empty when nothing changed', () => {
        expect(diffFireTimes([1, 2], [1, 2])).toEqual({ added: [], removed: [] });
    });
});

describe('isAllowedOrigin', () => {
    it.each(['https://rsparkle.github.io', 'http://localhost:5173', 'https://abc-def.trycloudflare.com'])(
        'allows %s',
        (origin) => {
            expect(isAllowedOrigin(origin, ALLOWED)).toBe(true);
        },
    );

    it.each([
        null,
        '',
        'https://rsparkle.github.io.evil.example.com',
        'http://localhost:4173',
        'http://abc.trycloudflare.com',
        'https://trycloudflare.com.evil.example.com',
        'https://eviltrycloudflare.com',
    ])('blocks %s', (origin) => {
        expect(isAllowedOrigin(origin, ALLOWED)).toBe(false);
    });
});

describe('chunk', () => {
    it('splits into fixed-size pieces', () => {
        expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
        expect(chunk([], 2)).toEqual([]);
    });
});
