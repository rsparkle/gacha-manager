import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClipboardSource } from '../../src/main/pullSources/clipboard.js';
import { PULL_ADAPTERS } from '../../src/shared/pulls/index.js';

const silverPalace = PULL_ADAPTERS['Silver Palace'];

const page = (name, time, banner = 'Standard Repertoire') =>
    ['Type', 'Name', 'Revelation Type', 'Revelation Time', 'Character', name, banner, time, '1 / 1'].join('\n');

let clipboardText;
let overlay;
let shown;

const setup = () =>
    createClipboardSource({
        readText: () => clipboardText,
        openOverlay: (handlers) => {
            overlay = handlers;
            return { show: (state) => shown.push(state), close: vi.fn() };
        },
        pollMs: 100,
    });

beforeEach(() => {
    vi.useFakeTimers();
    clipboardText = 'unrelated';
    shown = [];
    overlay = null;
});

afterEach(() => {
    vi.useRealTimers();
});

describe('clipboard pull source', () => {
    it('reads copied pages until Finish and returns them for the given UID', async () => {
        const progress = vi.fn();
        const result = setup().fetchPulls(silverPalace, { uid: '4600019028' }, progress);

        clipboardText = page('Alf', '2026-12-13 21:40:59');
        vi.advanceTimersByTime(100);

        expect(shown.at(-1)).toMatchObject({ tone: 'done', ready: 1 });
        expect(progress).toHaveBeenCalledWith({ banner: 'Standard Repertoire', count: 1 });

        overlay.onFinish();

        await expect(result).resolves.toMatchObject({
            uid: '4600019028',
            list: [{ name: 'Alf', gacha_type: '1001', time: '2026-12-13 21:40:59' }],
        });
    });

    it('ignores the same clipboard text twice', () => {
        setup().fetchPulls(silverPalace, { uid: '1' });

        clipboardText = page('Alf', '2026-12-13 21:40:59');
        vi.advanceTimersByTime(300);

        expect(shown).toHaveLength(1);
    });

    it('rejects when cancelled and allows a new import afterwards', async () => {
        const source = setup();
        const first = source.fetchPulls(silverPalace, { uid: '1' });

        await expect(source.fetchPulls(silverPalace, { uid: '1' })).rejects.toThrow('import_running');

        overlay.onCancel();

        await expect(first).rejects.toThrow('import_cancelled');

        const second = source.fetchPulls(silverPalace, { uid: '1' });

        overlay.onCancel();
        await expect(second).rejects.toThrow('import_cancelled');
    });

    it('rejects when finished with nothing copied and nothing imported before', async () => {
        const result = setup().fetchPulls(silverPalace, { uid: '1' });

        overlay.onFinish();

        await expect(result).rejects.toThrow('no_pulls_found');
    });
});
