import { describe, expect, it } from 'vitest';
import { birthdaysInMonth, characterIconFile } from '../../src/renderer/lib/birthdays.js';

const games = [
    {
        game: 'Genshin Impact',
        abbr: 'GI',
        items: {
            10000002: { name: 'Ayaka', birthday: '09-28' },
            10000003: { name: 'Jean', birthday: '03-14' },
            11401: { name: 'Favonius Sword' },
            10000099: { name: 'Leap', birthday: '02-29' },
        },
    },
    { game: 'Silver Palace', abbr: 'SP', items: { 1003: { name: 'Firtho', birthday: '09-28' } } },
    { game: 'Empty', abbr: 'EM', items: null },
];

describe('birthdaysInMonth', () => {
    it('groups the month birthdays by day in game order', () => {
        expect(birthdaysInMonth(games, 2026, 8)).toEqual({
            28: [
                { game: 'Genshin Impact', id: '10000002', name: 'Ayaka', icon: 'icons/gi/characters/10000002.webp' },
                { game: 'Silver Palace', id: '1003', name: 'Firtho', icon: 'icons/sp/characters/1003.webp' },
            ],
        });
    });

    it('skips items without a birthday', () => {
        expect(birthdaysInMonth(games, 2026, 2)).toEqual({
            14: [{ game: 'Genshin Impact', id: '10000003', name: 'Jean', icon: 'icons/gi/characters/10000003.webp' }],
        });
    });

    it('prefers the icon set on the item', () => {
        const icon = 'games/infinity_nikki_icon.webp';
        const items = { nikki: { name: 'Nikki', birthday: '12-06', icon } };

        expect(birthdaysInMonth([{ game: 'Infinity Nikki', abbr: 'IN', items }], 2026, 11)).toEqual({
            6: [{ game: 'Infinity Nikki', id: 'nikki', name: 'Nikki', icon }],
        });
    });

    it('moves Feb 29 to Feb 28 outside leap years', () => {
        expect(Object.keys(birthdaysInMonth(games, 2027, 1))).toEqual(['28']);
        expect(Object.keys(birthdaysInMonth(games, 2028, 1))).toEqual(['29']);
    });
});

describe('characterIconFile', () => {
    it('uses the lowercase abbreviation', () => {
        expect(characterIconFile('ZZZ', '1011')).toBe('icons/zzz/characters/1011.webp');
    });
});
