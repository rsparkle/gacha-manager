import { describe, expect, it } from 'vitest';
import { activeCodes, hasUnseenCodes } from '../../../src/renderer/lib/codes.js';

describe('activeCodes', () => {
    it('strips invisible characters and whitespace pasted along with a code', () => {
        const config = { active_codes: [{ code: ' CRYOARCHONAFS⁩' }, { code: '​' }, { code: 'A3.0&B' }] };

        expect(activeCodes(config).map((entry) => entry.code)).toEqual(['CRYOARCHONAFS', 'A3.0&B']);
    });

    it('drops expired codes', () => {
        const config = { active_codes: [{ code: 'OLD', deadline: '2026-01-01T00:00:00Z' }, { code: 'NEW' }] };

        expect(activeCodes(config, Date.parse('2026-06-01T00:00:00Z')).map((entry) => entry.code)).toEqual(['NEW']);
    });
});

describe('hasUnseenCodes', () => {
    const gameConfig = { GI: { active_codes: [{ code: 'ASIAONLY', servers: ['Asia'] }] } };

    it('ignores unseen codes for servers none of the accounts are on', () => {
        const games = [{ name: 'GI', accounts: [{ server: 'Europe' }] }];

        expect(hasUnseenCodes(gameConfig, {}, games)).toBe(false);
    });

    it('counts unseen codes when an account is on a listed server', () => {
        const games = [{ name: 'GI', accounts: [{ server: 'Europe' }, { server: 'Asia' }] }];

        expect(hasUnseenCodes(gameConfig, {}, games)).toBe(true);
    });

    it('counts unseen codes when no account has a server', () => {
        const games = [{ name: 'GI', accounts: [{ server: '' }] }];

        expect(hasUnseenCodes(gameConfig, {}, games)).toBe(true);
    });
});
