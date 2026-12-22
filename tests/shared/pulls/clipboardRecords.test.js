import { describe, expect, it } from 'vitest';
import { PULL_ADAPTERS } from '../../../src/shared/pulls/index.js';
import { createRecordsSession, parseRecordsPage, recordsFrom } from '../../../src/shared/pulls/clipboardRecords.js';

const silverPalace = PULL_ADAPTERS['Silver Palace'];

const LIMITED = 'Limited-Time Repertoire';

const row = (name, time, banner = LIMITED, type = 'Motive') => ({ type, name, banner, time });

const pageText = (rows, page, total) =>
    [
        'Here, you may view your Revelation records spanning the last 6 months.',
        '',
        'Type',
        'Name',
        'Revelation Type',
        'Revelation Time',
        ...rows.flatMap((r) => [r.type, r.name, r.banner, r.time]),
        '',
        '',
        `${page} / ${total}`,
    ].join('\r\n');

const view = (rows, page, total) => parseRecordsPage(pageText(rows, page, total));

const tenPull = (time, names) => names.map((name) => row(name, time));

const NEWEST = tenPull('2026-12-17 14:32:00', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
const OLDER = tenPull('2026-12-17 14:31:35', ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T']);
const PAGES = [NEWEST.slice(0, 5), NEWEST.slice(5), OLDER.slice(0, 5), OLDER.slice(5)];

describe('parseRecordsPage', () => {
    it('reads rows and the page number from copied text', () => {
        const parsed = view([row('Grimm', '2026-12-17 14:32:00', LIMITED, 'Character')], 2, 12);

        expect(parsed).toEqual({
            page: 2,
            total: 12,
            rows: [{ type: 'Character', name: 'Grimm', banner: LIMITED, time: '2026-12-17 14:32:00' }],
        });
    });

    it('ignores text that is not a records page', () => {
        expect(parseRecordsPage('some unrelated text')).toBeNull();
        expect(parseRecordsPage('')).toBeNull();
        expect(parseRecordsPage(null)).toBeNull();
    });

    it('reads a page without a page number', () => {
        expect(parseRecordsPage(pageText([row('A', '2026-12-17 14:32:00')], 1, 1).replace('1 / 1', ''))).toMatchObject({
            page: null,
            total: null,
        });
    });
});

describe('recordsFrom', () => {
    it('gives pulls with the same time ids that keep their order', () => {
        const records = recordsFrom(PAGES[0], '2001');
        const ids = records.map((record) => BigInt(record.id));

        expect(records[0]).toMatchObject({ gacha_type: '2001', name: 'A', item_type: 'Motive', count: '1' });
        expect(ids).toEqual([...ids].sort((a, b) => (a < b ? 1 : -1)));
        expect(new Set(ids).size).toBe(5);
    });

    it('gives the same ids when only the newer pages are read', () => {
        const all = recordsFrom(PAGES.flat(), '2001');
        const first = recordsFrom(PAGES[0], '2001');

        expect(first.map((record) => record.id)).toEqual(all.slice(0, 5).map((record) => record.id));
    });
});

describe('createRecordsSession', () => {
    const copyAll = (session, pages = PAGES) => pages.map((rows, i) => session.see(view(rows, i + 1, pages.length)));

    it('saves every page of a banner and returns the pulls oldest first', () => {
        const session = createRecordsSession(silverPalace);
        const states = copyAll(session);

        expect(states.slice(0, 3).map((state) => state.tone)).toEqual(['ok', 'ok', 'ok']);
        expect(states[3]).toMatchObject({ tone: 'done', banner: LIMITED, saved: 4, total: 4, pulls: 20, ready: 1 });

        const records = session.records();

        expect(records.map((record) => record.name)).toEqual(
            [...OLDER]
                .reverse()
                .concat([...NEWEST].reverse())
                .map((r) => r.name),
        );
        expect(records.every((record) => record.gacha_type === '2001')).toBe(true);
    });

    it('asks to go back when a page is skipped', () => {
        const session = createRecordsSession(silverPalace);

        session.see(view(PAGES[0], 1, 4));

        expect(session.see(view(PAGES[2], 3, 4))).toMatchObject({
            tone: 'act',
            text: 'Page 2 was missed. Go back and copy it',
        });
        expect(session.see(view(PAGES[1], 2, 4))).toMatchObject({ tone: 'act', text: 'Go to page 4 and copy it' });
    });

    it('rejects a page that still shows the previous page rows', () => {
        const session = createRecordsSession(silverPalace);

        session.see(view(PAGES[0], 1, 4));

        expect(session.see(view(PAGES[0], 2, 4)).tone).toBe('warn');
        expect(session.see(view(PAGES[1], 2, 4)).tone).toBe('ok');
    });

    it('rejects a page whose times are out of order with the saved pages', () => {
        const session = createRecordsSession(silverPalace);

        session.see(view(PAGES[2], 3, 4));

        expect(session.see(view(PAGES[0].slice(0, 4), 4, 4)).tone).toBe('warn');
    });

    it('keeps repeated items on the same page', () => {
        const session = createRecordsSession(silverPalace);
        const same = tenPull('2026-12-17 14:31:35', ['X', 'X', 'X', 'X', 'X']);

        session.see(view(same, 1, 1));

        expect(session.records()).toHaveLength(5);
        expect(new Set(session.records().map((record) => record.id)).size).toBe(5);
    });

    it('finishes a banner early when it reaches pulls already imported', () => {
        const known = recordsFrom(PAGES.flat(), '2001')
            .slice(5)
            .map((record) => record.id);
        const session = createRecordsSession(silverPalace, new Set(known));

        expect(session.see(view(PAGES[0], 1, 4)).tone).toBe('ok');
        expect(session.see(view(PAGES[1], 2, 4))).toMatchObject({
            tone: 'done',
            text: 'Reached pulls already imported. Pick another banner or finish',
        });
        expect(session.records().map((record) => record.name)).toEqual(['E', 'D', 'C', 'B', 'A']);
    });

    it('only returns banners that are done', () => {
        const session = createRecordsSession(silverPalace);

        session.see(view(PAGES[0], 1, 4));
        session.see(view([row('Alf', '2026-12-13 21:40:59', 'Standard Repertoire', 'Character')], 1, 1));

        expect(session.records().map((record) => [record.name, record.gacha_type])).toEqual([['Alf', '1001']]);
    });

    it('starts a banner over when its page count changes', () => {
        const session = createRecordsSession(silverPalace);

        session.see(view(PAGES[0], 1, 4));

        expect(session.see(view(PAGES[0], 1, 5))).toMatchObject({ saved: 1, total: 5 });
    });

    it('explains empty, partial and unknown copies', () => {
        const session = createRecordsSession(silverPalace);

        expect(session.see(null)).toBeNull();
        expect(session.see(view([], 1, 1)).tone).toBe('act');
        expect(session.see(parseRecordsPage(pageText(PAGES[0], 1, 4).replace('1 / 4', ''))).tone).toBe('warn');
        expect(session.see(view([row('A', '2026-12-17 14:32:00', 'Mystery Banner')], 1, 1)).text).toBe(
            'Unknown banner "Mystery Banner"',
        );
    });
});
