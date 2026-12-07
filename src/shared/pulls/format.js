export const PERIOD_PLURAL = { patch: 'patches', month: 'months' };

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const whole = (value, max = Infinity) => clamp(Math.floor(Number(value) || 0), 0, max);

export const capital = (text) => text.replace(/^./, (letter) => letter.toUpperCase());

export const dateOf = (time) => time.slice(0, 10);

export const utcDay = (date) => new Date(`${date}T00:00:00Z`);

export const formatMonth = (time) =>
    utcDay(dateOf(time)).toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function periodRange(start, end) {
    const format = (date, year) =>
        utcDay(date).toLocaleDateString('en', {
            month: 'short',
            day: 'numeric',
            ...(year && { year: 'numeric' }),
            timeZone: 'UTC',
        });

    if (!end) return `${format(start, true)} – now`;

    return `${format(start, start.slice(0, 4) !== end.slice(0, 4))} – ${format(end, true)}`;
}

export function rankName(rank) {
    const label = rank?.label ?? '5★';

    return label.includes('★') ? label : `${label}-rank`;
}

export function rankPlural(rank) {
    return rank?.plural ?? `${rankName(rank)}s`;
}

export const plural = (count, word, many = `${word}s`) => `${count.toLocaleString('en')} ${count === 1 ? word : many}`;

export const formatPulls = (count) => plural(count, 'pull');

export const formatPercent = (value) => `${Math.round(value * 100)}%`;

export function formatChance(value) {
    if (value === null || value === undefined) return '-';

    const percent = value * 100;

    if (value >= 1) return '100%';
    if (percent >= 99) return `${Math.min(Math.floor(percent * 10) / 10, 99.9).toFixed(1)}%`;

    return `${percent.toFixed(percent < 10 ? 1 : 0)}%`;
}

export const signed = (value) => `${value > 0 ? '+' : ''}${value}`;

export const luckPhrase = (value) => `pulls ${value >= 0 ? 'ahead of' : 'behind'} average luck`;

export const luckSummary = (value) => `${Math.abs(value)} ${luckPhrase(value)}`;

export const SUMMARY_ROWS = [
    { id: 'pulls', label: 'pulls', format: (value) => value.toLocaleString('en') },
    { id: 'tops', format: String },
    { id: 'avgPity', label: 'avg pity', format: (value) => value.toFixed(1), best: 'low' },
    { id: 'winRate', label: '50:50 won', format: formatPercent, best: 'high' },
];

export function leaders(best, values) {
    const known = values.filter((value) => value !== null);

    if (!best || new Set(known).size < 2) return values.map(() => false);

    const top = best === 'low' ? Math.min(...known) : Math.max(...known);

    return values.map((value) => value === top);
}

const CHART_LABELS = {
    trail: 'Pity trail',
    histogram: 'Pity histogram',
    luck: 'Luck line',
    planner: 'Pull planner',
    savings: 'Savings',
};

export const chartTabsFor = (ids, periodKind) =>
    ids.filter(Boolean).map((id) => ({ id, label: id === 'patch' ? `Pulls per ${periodKind}` : CHART_LABELS[id] }));
