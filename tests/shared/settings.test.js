import { describe, expect, it } from 'vitest';
import {
    DEFAULT_SETTINGS,
    REMINDER_TYPES,
    migrateSettings,
    normalizePushNotifications,
    scheduleGamesWith,
} from '../../src/shared/settings.js';

describe('scheduleGamesWith', () => {
    it('adds a game to a chosen list', () => {
        expect(scheduleGamesWith(['Genshin Impact'], { name: 'Silver Palace' })).toEqual([
            'Genshin Impact',
            'Silver Palace',
        ]);
    });

    it('does not change the list it was given', () => {
        const shown = ['Genshin Impact'];

        scheduleGamesWith(shown, { name: 'Silver Palace' });

        expect(shown).toEqual(['Genshin Impact']);
    });

    it('leaves the list alone when every game is shown', () => {
        expect(scheduleGamesWith(null, { name: 'Silver Palace' })).toBeNull();
    });

    it('leaves the list alone when the game is already there', () => {
        expect(scheduleGamesWith(['Silver Palace'], { name: 'Silver Palace' })).toBeNull();
    });

    it('never adds a custom game', () => {
        expect(scheduleGamesWith([], { name: 'My Game', custom: true })).toBeNull();
    });
});

describe('migrateSettings', () => {
    it('renames windowsNotifications to deadlineNotifications', () => {
        expect(migrateSettings({ theme: 'nikki', windowsNotifications: { Test: ['acc-1'] } })).toEqual({
            theme: 'nikki',
            deadlineNotifications: { Test: ['acc-1'] },
        });
    });

    it('keeps an existing deadlineNotifications over the old key', () => {
        expect(
            migrateSettings({ windowsNotifications: { Test: ['old'] }, deadlineNotifications: { Test: ['new'] } }),
        ).toEqual({ deadlineNotifications: { Test: ['new'] } });
    });

    it('returns the same object when there is nothing to migrate', () => {
        const stored = { deadlineNotifications: {} };

        expect(migrateSettings(stored)).toBe(stored);
    });

    it.each([[null], [undefined]])('passes %s through', (stored) => {
        expect(migrateSettings(stored)).toBe(stored);
    });
});

describe('normalizePushNotifications', () => {
    it('defaults to the desktop urgency rule and every task type', () => {
        expect(normalizePushNotifications(undefined)).toEqual({ lead: 'urgent', types: REMINDER_TYPES });
        expect(normalizePushNotifications({})).toEqual(DEFAULT_SETTINGS.pushNotifications);
    });

    it('keeps valid choices', () => {
        expect(normalizePushNotifications({ lead: 60, types: ['Weekly', 'Custom'] })).toEqual({
            lead: 60,
            types: ['Weekly', 'Custom'],
        });
    });

    it('keeps an empty type list', () => {
        expect(normalizePushNotifications({ lead: 'urgent', types: [] }).types).toEqual([]);
    });

    it('keeps task types the app does not know yet, so new types from game data can be turned on', () => {
        expect(normalizePushNotifications({ types: ['Daily', 'Boss Rush'] }).types).toEqual(['Daily', 'Boss Rush']);
    });

    it('drops invalid values and duplicate types', () => {
        expect(normalizePushNotifications({ lead: 45, types: ['Custom', 7, '', null, 'Daily', 'Daily'] })).toEqual({
            lead: 'urgent',
            types: ['Custom', 'Daily'],
        });
        expect(normalizePushNotifications({ lead: '60', types: 'Daily' })).toEqual({
            lead: 'urgent',
            types: REMINDER_TYPES,
        });
    });

    it('returns a copy that does not share the default type list', () => {
        const normalized = normalizePushNotifications(undefined);

        normalized.types.push('Extra');

        expect(DEFAULT_SETTINGS.pushNotifications.types).toEqual(REMINDER_TYPES);
    });
});
