import { describe, expect, it } from 'vitest';
import {
    activeCodes,
    hasUnseenCodes,
    hasUnseenGameCodes,
    isUnseenCode,
    markGameCodesSeen,
} from '../../../src/renderer/lib/codes.js';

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

    it('stays on while another tracked game still has unseen codes', () => {
        const config = { GI: { active_codes: [{ code: 'GICODE' }] }, HSR: { active_codes: [{ code: 'HSRCODE' }] } };
        const games = [
            { name: 'GI', accounts: [{ server: '' }] },
            { name: 'HSR', accounts: [{ server: '' }] },
        ];

        expect(hasUnseenCodes(config, { GI: ['GICODE'] }, games)).toBe(true);
        expect(hasUnseenCodes(config, { GI: ['GICODE'], HSR: ['HSRCODE'] }, games)).toBe(false);
    });
});

describe('isUnseenCode', () => {
    it('is true only for codes that were not seen and work on a played server', () => {
        expect(isUnseenCode({ code: 'NEW' }, ['Europe'], ['SEEN'])).toBe(true);
        expect(isUnseenCode({ code: 'SEEN' }, ['Europe'], ['SEEN'])).toBe(false);
        expect(isUnseenCode({ code: 'ASIAONLY', servers: ['Asia'] }, ['Europe'], undefined)).toBe(false);
    });
});

describe('hasUnseenGameCodes', () => {
    const codes = [{ code: 'SEEN' }, { code: 'NEW' }, { code: 'ASIAONLY', servers: ['Asia'] }];

    it('is true when a code has not been seen yet', () => {
        expect(hasUnseenGameCodes(codes, ['Europe'], ['SEEN'])).toBe(true);
    });

    it('is false once every code for the played servers has been seen', () => {
        expect(hasUnseenGameCodes(codes, ['Europe'], ['SEEN', 'NEW'])).toBe(false);
    });

    it('is true when nothing has been seen for the game', () => {
        expect(hasUnseenGameCodes(codes, ['Europe'], undefined)).toBe(true);
    });
});

describe('markGameCodesSeen', () => {
    const now = Date.parse('2026-06-01T00:00:00Z');
    const gameConfig = {
        GI: { active_codes: [{ code: 'GINEW' }, { code: 'GIOLD' }] },
        HSR: { active_codes: [{ code: 'HSRNEW' }] },
        ZZZ: { active_codes: [] },
    };

    it('marks only the opened game, leaving other games unseen', () => {
        expect(markGameCodesSeen(gameConfig, {}, 'GI', now)).toEqual({ GI: ['GINEW', 'GIOLD'] });
    });

    it('keeps what was already seen for other games', () => {
        expect(markGameCodesSeen(gameConfig, { GI: ['GIOLD'] }, 'HSR', now)).toEqual({
            GI: ['GIOLD'],
            HSR: ['HSRNEW'],
        });
    });

    it('drops seen codes that are no longer active', () => {
        const config = {
            GI: { active_codes: [{ code: 'GINEW' }, { code: 'EXPIRED', deadline: '2026-01-01T00:00:00Z' }] },
            HSR: { active_codes: [{ code: 'HSRNEW' }] },
        };

        expect(markGameCodesSeen(config, { GI: ['EXPIRED'], HSR: ['GONE', 'HSRNEW'] }, 'GI', now)).toEqual({
            GI: ['GINEW'],
            HSR: ['HSRNEW'],
        });
    });

    it('leaves no entry for an opened game without codes', () => {
        expect(markGameCodesSeen(gameConfig, { ZZZ: ['STALE'] }, 'ZZZ', now)).toEqual({});
    });
});
