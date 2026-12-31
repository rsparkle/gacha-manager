import { describe, expect, it } from 'vitest';
import { fitEventLabels, fitReleasePills, showsIcon } from '../../../src/renderer/lib/schedulePills.js';

const measure = (text) => text.length * 5;
const phase1 = { game: 'ZZZ', title: '3.4', version: '3.4' };
const phase2 = { game: 'NTE', title: '1.5 2nd Phase', shortTitle: '1.5 P2', version: '1.5' };
const other = { game: 'Others', title: 'Petit Planet Release', source: 'Petit Planet' };

describe('fitReleasePills', () => {
    it('shows the full title when there is room', () => {
        expect(fitReleasePills([phase2], 198, measure)).toEqual({ size: 'roomy', labels: ['1.5 2nd Phase'] });
        expect(fitReleasePills([other], 198, measure)).toEqual({ size: 'roomy', labels: ['Petit Planet Release'] });
    });

    it('shortens the phase before dropping the icon', () => {
        expect(fitReleasePills([phase1, phase2], 64, measure)).toEqual({ size: 'tight', labels: ['3.4', '1.5 P2'] });
    });

    it('drops every icon of the day when one label would be cropped', () => {
        expect(fitReleasePills([phase1, phase2], 49, measure)).toEqual({ size: 'plain', labels: ['3.4', '1.5 P2'] });
    });

    it('drops the phase when it does not fit without the icon', () => {
        expect(fitReleasePills([phase1, phase2], 30, measure)).toEqual({ size: 'compact', labels: ['3.4', '1.5'] });
    });

    it('hides labels that never fit', () => {
        expect(fitReleasePills([phase1, phase2], 20, measure).labels).toEqual([null, null]);
    });

    it('keeps the other labels when one never fits', () => {
        expect(fitReleasePills([phase1, other], 60, measure)).toEqual({ size: 'roomy', labels: ['3.4', null] });
    });

    it('labels a game once per release', () => {
        const releases = [{ ...phase1 }, { ...phase1 }, phase2];

        expect(fitReleasePills(releases, 65, measure).labels).toEqual(['3.4', null, '1.5 P2']);
    });

    it('labels different independent releases separately', () => {
        const ananta = { game: 'Others', title: 'Ananta Release', source: 'Ananta' };

        expect(fitReleasePills([other, ananta], 150, measure).labels).toEqual([
            'Petit Planet Release',
            'Ananta Release',
        ]);
    });
});

describe('fitEventLabels', () => {
    const livestream = (version) => ({
        type: 'livestream',
        title: `${version} Livestream`,
        shortTitle: `${version} Stream`,
    });
    const phase = { ...phase2, type: 'phase' };
    const drip = { type: 'drip', title: '5.1 Drip' };
    const labels = (events, width) => fitEventLabels(events, width, measure);

    it('keeps the full label when both livestreams fit on one line', () => {
        expect(labels([livestream('5.0'), livestream('2.0')], 208)).toEqual(['5.0 Livestream', '2.0 Livestream']);
    });

    it('shortens livestreams when that saves a line', () => {
        expect(labels([livestream('5.0'), livestream('2.0')], 207)).toEqual(['5.0 Stream', '2.0 Stream']);
    });

    it('keeps the full label when shortening does not save a line', () => {
        expect(labels([livestream('5.0')], 90)).toEqual(['5.0 Livestream']);
        expect(labels([livestream('5.0'), livestream('2.0')], 165)).toEqual(['5.0 Livestream', '2.0 Livestream']);
        expect(labels([livestream('5.0'), drip], 180)).toEqual(['5.0 Livestream', '5.1 Drip']);
    });

    it('only shortens livestreams', () => {
        expect(labels([phase, livestream('5.0')], 190)).toEqual(['1.5 2nd Phase', '5.0 Stream']);
    });
});

describe('showsIcon', () => {
    it('is only true for sizes with room for it', () => {
        expect(['roomy', 'tight', 'plain', 'compact'].map(showsIcon)).toEqual([true, true, false, false]);
    });
});
