import { unixFromTime } from './pullProcessor.js';

const HEADER = ['Type', 'Name', 'Revelation Type', 'Revelation Time'];
const TIME = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;
const PAGE = /^(\d+)\s*\/\s*(\d+)$/;
const ORDER_SLOTS = 999;

export function parseRecordsPage(text) {
    const lines = String(text ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const head = lines.findIndex((_, i) => HEADER.every((label, offset) => lines[i + offset] === label));

    if (head < 0) return null;

    const first = head + HEADER.length;
    const rows = [];

    for (let i = first + 3; i < lines.length; i++) {
        if (!TIME.test(lines[i])) continue;

        const [type, name, banner] = lines.slice(i - 3, i);

        rows.push({ type, name, banner, time: lines[i] });
    }

    const page = lines.map((line) => PAGE.exec(line)).findLast(Boolean);

    return { page: page ? Number(page[1]) : null, total: page ? Number(page[2]) : null, rows };
}

const rowKey = (row) => `${row.name}|${row.time}`;

const sameRows = (a, b) => a.length === b.length && a.every((row, i) => rowKey(row) === rowKey(b[i]));

export function recordsFrom(rows, gachaType) {
    const seen = new Map();

    return rows.map((row) => {
        const order = seen.get(row.time) ?? 0;

        seen.set(row.time, order + 1);

        return {
            id: `${unixFromTime(row.time)}${gachaType}${String(ORDER_SLOTS - order).padStart(3, '0')}`,
            gacha_type: gachaType,
            item_id: '',
            name: row.name,
            item_type: row.type,
            rank_type: '',
            count: '1',
            time: row.time,
        };
    });
}

export function createRecordsSession(adapter, knownIds = new Set()) {
    const bannerByLabel = new Map(adapter.banners.map((banner) => [banner.label, banner]));
    const progress = new Map();
    let shown = null;

    const pagesInOrder = (state) =>
        Array.from({ length: state.total }, (_, i) => state.pages.get(i + 1)).filter(Boolean);

    function leadingPages(state) {
        const pages = [];

        for (let page = 1; state.pages.has(page); page++) pages.push(state.pages.get(page));

        return pages;
    }

    function knownStop(state) {
        const pages = leadingPages(state);
        const records = recordsFrom(pages.flat(), state.banner.gachaType);
        let end = 0;

        for (const [index, rows] of pages.entries()) {
            const page = records.slice(end, end + rows.length);

            end += rows.length;

            if (page.some((record) => knownIds.has(record.id))) return index + 1;
        }

        return null;
    }

    const isDone = (state) => state.pages.size === state.total || state.stop !== null;

    function summary(state, tone, text) {
        return {
            tone,
            text,
            banner: state?.banner.label ?? null,
            page: state?.lastPage ?? null,
            total: state?.total ?? null,
            saved: state?.pages.size ?? 0,
            pulls: state ? pagesInOrder(state).flat().length : 0,
            ready: [...progress.values()].filter(isDone).length,
            banners: [...progress.values()].map((entry) => ({
                label: entry.banner.label,
                saved: entry.pages.size,
                total: entry.total,
                pulls: pagesInOrder(entry).flat().length,
                done: isDone(entry),
            })),
        };
    }

    function see(view) {
        if (!view) return null;

        if (view.rows.length === 0)
            return summary(null, 'act', 'No records on this banner. Pick another one or finish');

        const labels = new Set(view.rows.map((row) => row.banner));
        const banner = labels.size === 1 ? bannerByLabel.get(view.rows[0].banner) : null;

        if (!banner) return summary(null, 'warn', `Unknown banner "${view.rows[0].banner}"`);

        if (!view.page || !view.total || view.page > view.total) {
            return summary(null, 'warn', 'Copy the whole page: Ctrl+A, then Ctrl+C');
        }

        let state = progress.get(banner.label);

        if (!state || state.total !== view.total) {
            state = { banner, total: view.total, pages: new Map(), stop: null, lastPage: null };
            progress.set(banner.label, state);
        }

        state.lastPage = view.page;

        const at = `${banner.label}|${view.page}`;
        const before = [...state.pages.keys()].filter((page) => page < view.page).sort((a, b) => b - a)[0];
        const after = [...state.pages.keys()].filter((page) => page > view.page).sort((a, b) => a - b)[0];
        const outOfOrder =
            view.rows.some((row, i) => i > 0 && row.time > view.rows[i - 1].time) ||
            (before && view.rows[0].time > state.pages.get(before).at(-1).time) ||
            (after && view.rows.at(-1).time < state.pages.get(after)[0].time);
        const repeated = shown && shown.at !== at && sameRows(shown.rows, view.rows);

        if (outOfOrder || repeated) {
            return summary(state, 'warn', `Page ${view.page} still had other rows. Wait a moment, then copy it again`);
        }

        shown = { at, rows: view.rows };
        state.pages.set(view.page, view.rows);
        state.stop = knownStop(state);

        if (isDone(state)) {
            const how = state.stop !== null ? 'Reached pulls already imported' : 'All pages saved';

            return summary(state, 'done', `${how}. Pick another banner or finish`);
        }

        const missing = Array.from({ length: state.total }, (_, i) => i + 1).filter((page) => !state.pages.has(page));
        const skipped = missing.find((page) => page < view.page);

        if (skipped) return summary(state, 'act', `Page ${skipped} was missed. Go back and copy it`);
        if (missing.includes(view.page + 1)) {
            return summary(state, 'ok', `Page ${view.page} saved. Go to the next page and copy it`);
        }

        return summary(state, 'act', `Go to page ${missing[0]} and copy it`);
    }

    function records() {
        return [...progress.values()].filter(isDone).flatMap((state) => {
            const pages = state.stop !== null ? leadingPages(state).slice(0, state.stop) : pagesInOrder(state);

            return recordsFrom(pages.flat(), state.banner.gachaType)
                .filter((record) => !knownIds.has(record.id))
                .reverse();
        });
    }

    return { see, records };
}
