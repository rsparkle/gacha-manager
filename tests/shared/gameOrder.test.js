import { describe, expect, it } from 'vitest';
import { moveInOrder, sortByGameOrder } from '../../src/shared/gameOrder.js';

describe('sortByGameOrder', () => {
    it('keeps the natural order without a saved order', () => {
        expect(sortByGameOrder(['GI', 'HSR', 'ZZZ'], null)).toEqual(['GI', 'HSR', 'ZZZ']);
        expect(sortByGameOrder(['GI', 'HSR', 'ZZZ'], [])).toEqual(['GI', 'HSR', 'ZZZ']);
    });

    it('follows the saved order and puts unknown games last in natural order', () => {
        expect(sortByGameOrder(['GI', 'New', 'HSR', 'Other', 'ZZZ'], ['ZZZ', 'GI', 'HSR'])).toEqual([
            'ZZZ',
            'GI',
            'HSR',
            'New',
            'Other',
        ]);
    });

    it('sorts objects by name', () => {
        const games = [{ name: 'GI' }, { name: 'HSR' }];

        expect(sortByGameOrder(games, ['HSR', 'GI'], (game) => game.name)).toEqual([{ name: 'HSR' }, { name: 'GI' }]);
    });
});

describe('moveInOrder', () => {
    const names = ['GI', 'SP', 'HSR', 'NTE'];

    it('places the game right after the previous visible game, keeping hidden games after it', () => {
        expect(moveInOrder(names, null, 'NTE', 'GI')).toEqual(['GI', 'NTE', 'SP', 'HSR']);
    });

    it('moves to the very start without a previous game', () => {
        expect(moveInOrder(names, null, 'HSR', null)).toEqual(['HSR', 'GI', 'SP', 'NTE']);
    });

    it('builds on the saved order', () => {
        expect(moveInOrder(names, ['NTE', 'HSR', 'SP', 'GI'], 'GI', 'NTE')).toEqual(['NTE', 'GI', 'HSR', 'SP']);
    });

    it('drops saved games that no longer exist', () => {
        expect(moveInOrder(['GI', 'HSR'], ['Gone', 'HSR', 'GI'], 'GI', null)).toEqual(['GI', 'HSR']);
    });
});
