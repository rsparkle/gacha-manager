<template>
    <div class="pulls-stats">
        <section class="dash-section">
            <table class="overview-table">
                <thead>
                    <tr>
                        <th scope="col" />
                        <th v-for="column in columns" :key="column.game.name" scope="col">
                            <span class="overview-game" :title="column.game.name">
                                <img v-if="icons[column.game.name]" :src="icons[column.game.name]" alt="" />
                                <span class="overview-game-name">{{ column.game.name }}</span>
                            </span>
                            <select
                                v-if="column.accounts.length > 1"
                                class="pulls-select overview-account"
                                :value="column.account?.id"
                                @change="accountIds[column.game.name] = $event.target.value"
                            >
                                <option v-for="account in column.accounts" :key="account.id" :value="account.id">
                                    {{ accountName(account) }}
                                </option>
                            </select>
                            <span v-else-if="column.account" class="overview-account dash-sub">
                                {{ accountName(column.account) }}
                            </span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in rows" :key="row.id">
                        <th scope="row">
                            <span class="overview-row-label">
                                {{ row.label }}
                                <HoverHint v-if="row.hint" :text="row.hint" />
                            </span>
                        </th>
                        <td v-for="(text, i) in row.cells" :key="columns[i].game.name">
                            {{ text }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </section>

        <PullsEmpty v-if="loaded && !hasStats">No pulls imported yet</PullsEmpty>

        <section v-if="hasStats" class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Pulls over time</h3>
                <select v-model="pullsScope" class="pulls-select">
                    <option v-for="scope in scopes" :key="scope.id" :value="scope.id">{{ scope.label }}</option>
                </select>
                <HoverHint :text="pullsScopeInfo.hint" />
                <ul class="dash-actions overview-legend">
                    <li v-for="line in pullSeries" :key="line.name" :style="{ '--line': line.color }">
                        {{ line.name }}
                    </li>
                </ul>
            </header>
            <div v-if="multiAccount" class="overview-subrow">
                <select v-model="pullsAccounts" class="pulls-select">
                    <option v-for="option in ACCOUNT_SCOPES" :key="option.id" :value="option.id">
                        {{ option.label }}
                    </option>
                </select>
            </div>
            <OverviewPulls v-if="pullSeries.length" :series="pullSeries" />
            <PullsEmpty v-else>No pulls on {{ pullsScopeInfo.label.toLowerCase() }} banners yet</PullsEmpty>
        </section>

        <section v-if="hasStats" class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Luck line</h3>
                <select v-model="luckScope" class="pulls-select">
                    <option v-for="scope in scopes" :key="scope.id" :value="scope.id">{{ scope.label }}</option>
                </select>
                <HoverHint :text="activeScope.hint" />
                <ul class="dash-actions overview-legend">
                    <li v-for="line in luckLines" :key="line.name" :style="{ '--line': line.color }">
                        {{ line.name }}
                    </li>
                </ul>
            </header>
            <div v-if="multiAccount" class="overview-subrow">
                <select v-model="luckAccounts" class="pulls-select">
                    <option v-for="option in ACCOUNT_SCOPES" :key="option.id" :value="option.id">
                        {{ option.label }}
                    </option>
                </select>
            </div>
            <OverviewLuck v-if="luckLines.length" :lines="luckLines" />
            <PullsEmpty v-else>No pulls on {{ activeScope.label.toLowerCase() }} banners yet</PullsEmpty>
        </section>

        <section v-if="savingsCharts.length" class="dash-section">
            <header class="dash-head">
                <h3 class="dash-title">Savings</h3>
            </header>
            <div v-for="chart in savingsCharts" :key="chart.game" class="overview-savings">
                <header class="dash-head">
                    <span class="overview-game">
                        <img v-if="icons[chart.game]" :src="icons[chart.game]" alt="" />
                        {{ chart.game }}
                    </span>
                    <ul class="dash-actions overview-legend">
                        <li v-for="line in chart.lines" :key="line.id" :style="{ '--line': line.color }">
                            {{ line.name }}
                        </li>
                    </ul>
                </header>
                <OverviewSavings :labels="chart.labels" :lines="chart.lines" />
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue';
import PullsEmpty from './PullsEmpty.vue';
import OverviewLuck from './OverviewLuck.vue';
import OverviewPulls from './OverviewPulls.vue';
import OverviewSavings from './OverviewSavings.vue';
import HoverHint from '../HoverHint.vue';
import { usePulls } from '../../composables/usePulls.js';
import { PULL_ADAPTERS } from '../../../shared/pulls/index.js';
import {
    analyzeFor,
    coinRecord,
    luckSeries,
    mergeLuck,
    patchStarts,
    rulesOf,
    topsOf,
} from '../../../shared/pulls/insights.js';
import { groupOf, holds, isLimited, mainBanner, sharesPity } from '../../../shared/pulls/banners.js';
import { averagePity, standardMatcher } from '../../../shared/pulls/pity.js';
import { formatPercent, rankName } from '../../../shared/pulls/format.js';
import { patchOrder, savingsPulls } from '../../../shared/pulls/savings.js';
import { DEFAULT_TIMEZONE, unixFromTime } from '../../../shared/pulls/pullProcessor.js';
import { accountName } from '../../../shared/format.js';
import { gameIconUrl, iconsVersion } from '../../lib/iconUrls.js';

const props = defineProps({
    games: { type: Array, required: true },
    gameConfig: { type: Object, default: null },
});

const { getPulls } = usePulls();

const bannersOn = (keep) => props.games.flatMap((game) => (PULL_ADAPTERS[game.name]?.banners ?? []).filter(keep));

const listNames = (names) => {
    const unique = [...new Set(names)];

    return unique.length > 1 ? `${unique.slice(0, -1).join(', ')} and ${unique.at(-1)}` : (unique[0] ?? null);
};

const groupHint = (group, noun) => {
    const extra = listNames(
        bannersOn((banner) => isLimited(banner) && !banner.main && holds(banner, group)).map((banner) =>
            banner.group === 'both' ? `${noun}s from ${banner.label}` : banner.label,
        ),
    );

    return `Limited ${noun} banners${extra ? `, including ${extra}` : ''}.`;
};

const scopes = computed(() => [
    {
        id: 'all',
        label: 'All',
        hint: 'All limited character and weapon banners combined. Standard and beginner banners are left out.',
    },
    { id: 'character', label: 'Limited Characters', hint: groupHint('character', 'character') },
    { id: 'weapon', label: 'Limited Weapons', hint: groupHint('weapon', 'weapon') },
]);

const timeOf = (time, timezone) => (time ? unixFromTime(time, timezone) * 1000 : null);

const ACCOUNT_SCOPES = [
    { id: 'selected', label: 'Selected accounts' },
    { id: 'all', label: 'All accounts' },
];

const luckScope = ref('all');
const activeScope = computed(() => scopes.value.find((scope) => scope.id === luckScope.value));
const pullsScope = ref('all');
const pullsAccounts = ref('selected');
const luckAccounts = ref('selected');

const accountIds = reactive({});
const entries = shallowRef({});
const icons = ref({});

const withUid = (game) => game.accounts.filter((account) => account.uid);
const accountFor = (game) => {
    const accounts = withUid(game);

    return accounts.find((account) => String(account.id) === accountIds[game.name]) ?? accounts[0] ?? null;
};
const keyFor = (game, account) => `${game.name}:${account?.uid ?? ''}`;
const keyOf = (game) => keyFor(game, accountFor(game));
const accountsFor = (game, which) => (which === 'all' ? withUid(game) : [accountFor(game)].filter(Boolean));

const loadScope = computed(() => ([pullsAccounts.value, luckAccounts.value].includes('all') ? 'all' : 'selected'));

const wanted = computed(() =>
    props.games.flatMap((game) =>
        accountsFor(game, loadScope.value).map((account) => ({ game, account, key: keyFor(game, account) })),
    ),
);

watch(
    () => wanted.value.map((item) => item.key).join('|'),
    async () => {
        const missing = wanted.value.filter((item) => !(item.key in entries.value));

        if (!missing.length) return;

        const loaded = await Promise.all(
            missing.map(async ({ game, account, key }) => {
                try {
                    return [key, await getPulls({ gameName: game.name, uid: account.uid })];
                } catch (err) {
                    console.error('Failed to load pulls:', err);
                    return [key, null];
                }
            }),
        );

        entries.value = { ...entries.value, ...Object.fromEntries(loaded) };
    },
    { immediate: true },
);

watch(
    [() => props.games.map((game) => game.name).join('|'), iconsVersion],
    ([, version], previous) =>
        Promise.all(
            props.games
                .filter((game) => version !== previous?.[1] || !icons.value[game.name])
                .map(async (game) => {
                    icons.value[game.name] = await gameIconUrl(game.name);
                }),
        ),
    { immediate: true },
);

const analyze = (game, entry) => {
    const adapter = PULL_ADAPTERS[game.name];

    if (!adapter || !entry?.list?.length) return null;

    return {
        adapter,
        analysis: analyzeFor(adapter, entry, props.gameConfig?.[game.name]).analysis,
        timezone: entry.timezone ?? DEFAULT_TIMEZONE,
    };
};

const analyses = computed(
    () =>
        new Map(
            props.games.flatMap((game) =>
                withUid(game)
                    .map((account) => keyFor(game, account))
                    .filter((key) => entries.value[key])
                    .map((key) => [key, analyze(game, entries.value[key])]),
            ),
        ),
);

const scopedPulls = ({ adapter, analysis }, scope) => {
    const banners = new Map(analysis.banners.map((banner) => [banner.id, banner]));

    return analysis.pulls.filter((pull) => {
        const banner = banners.get(pull.bannerId);

        return isLimited(banner) && (scope === 'all' || groupOf(banner, pull, adapter) === scope);
    });
};

const scopedPity = (data, scope) => {
    const main = mainBanner(data.analysis.banners, scope);

    if (!main?.rule?.hard) return null;

    const banners = new Map(data.analysis.banners.map((banner) => [banner.id, banner]));
    const tops = topsOf(scopedPulls(data, scope)).filter((pull) => sharesPity(banners.get(pull.bannerId), main));

    return averagePity(tops);
};

const statsFor = (data) => {
    if (!data) return null;

    const limited = scopedPulls(data, 'all');
    const tops = topsOf(limited);
    const isStandard = standardMatcher(data.adapter.standardPool, data.timezone);

    return {
        ...data,
        pulls: limited.length,
        tops: tops.filter((pull) => !isStandard(pull)).length,
        characterPity: scopedPity(data, 'character'),
        weaponPity: scopedPity(data, 'weapon'),
        winRate: coinRecord(tops).rate,
    };
};

const luckFor = (data, scope) => {
    const pulls = scopedPulls(data, scope);

    return {
        start: timeOf(pulls[0]?.time, data.timezone),
        points: luckSeries(topsOf(pulls), rulesOf(data.analysis.banners)).map((point) => ({
            time: timeOf(point.pull.time, data.timezone),
            value: point.value,
        })),
    };
};

const columns = computed(() =>
    props.games.map((game) => ({
        game,
        accounts: withUid(game),
        account: accountFor(game),
        topName: rankName(PULL_ADAPTERS[game.name]?.ranks?.[0]),
        stats: statsFor(analyses.value.get(keyOf(game))),
    })),
);

const hasStats = computed(() => columns.value.some((column) => column.stats));

const loaded = computed(() => wanted.value.every((item) => item.key in entries.value));

const colorOf = (game) => props.gameConfig?.[game.name]?.color ?? 'var(--accent)';

const monthsFor = (game) => {
    const months = new Map();

    for (const account of accountsFor(game, pullsAccounts.value)) {
        const data = analyses.value.get(keyFor(game, account));

        if (!data) continue;

        for (const pull of scopedPulls(data, pullsScope.value)) {
            const key = pull.time.slice(0, 7);

            months.set(key, (months.get(key) ?? 0) + 1);
        }
    }

    return months;
};

const pullSeries = computed(() =>
    props.games
        .map((game) => ({ name: game.name, color: colorOf(game), months: monthsFor(game) }))
        .filter((line) => line.months.size),
);

const multiAccount = computed(() => props.games.some((game) => withUid(game).length > 1));
const pullsScopeInfo = computed(() => scopes.value.find((scope) => scope.id === pullsScope.value));

const luckLines = computed(() =>
    props.games.flatMap((game) => {
        const lines = accountsFor(game, luckAccounts.value)
            .map((account) => analyses.value.get(keyFor(game, account)))
            .filter(Boolean)
            .map((data) => luckFor(data, luckScope.value))
            .filter((line) => line.points.length);

        return lines.length ? [{ name: game.name, color: colorOf(game), ...mergeLuck(lines) }] : [];
    }),
);

const accountShade = (game, index) => {
    if (index === 0) return colorOf(game);

    const shift = Math.ceil(index / 2) * 40 * (index % 2 ? 1 : -1);

    return `oklch(from ${colorOf(game)} l c calc(h + ${shift}))`;
};

const savingsCharts = computed(() =>
    props.games.flatMap((game) => {
        const adapter = PULL_ADAPTERS[game.name];
        const saved = game.accounts.filter((account) => account.savings?.length);

        if (!adapter?.currency || !saved.length) return [];

        const known = patchStarts(adapter, props.gameConfig?.[game.name]).map((period) => period.label);
        const logged = new Set(saved.flatMap((account) => account.savings.map((row) => row.patch)));
        const labels = patchOrder(known, [...logged]).filter((label) => logged.has(label));

        return [
            {
                game: game.name,
                labels,
                lines: saved.map((account, index) => ({
                    id: account.id,
                    name: accountName(account),
                    color: accountShade(game, index),
                    values: new Map(account.savings.map((row) => [row.patch, savingsPulls(adapter, row.amounts)])),
                })),
            },
        ];
    }),
);

const pityFormat = (value) => value.toFixed(1);

const ROWS = [
    {
        id: 'pulls',
        label: 'Pulls',
        format: (value) => value.toLocaleString('en'),
        hint: 'Limited banners only.',
    },
    { id: 'tops', format: String, hint: 'Limited banners only.' },
    {
        id: 'characterPity',
        label: 'Avg pity (characters)',
        format: pityFormat,
        hint: 'Limited character banners, plus other banners with the same pity.',
    },
    {
        id: 'weaponPity',
        label: 'Avg pity (weapons)',
        format: pityFormat,
        hint: 'Limited weapon banners, plus other banners with the same pity.',
    },
    {
        id: 'winRate',
        label: '50:50 won',
        format: formatPercent,
        hint: () => {
            const left = bannersOn((banner) => banner.coinFlips === false).map((banner) => banner.label);
            const names = listNames(left);

            return [
                'Limited character banners and collabs only.',
                names &&
                    `${names} ${new Set(left).size > 1 ? 'are' : 'is'} left out, since their guarantees can't be told apart from history.`,
            ]
                .filter(Boolean)
                .join(' ');
        },
    },
];

const topLabel = computed(() => [...new Set(columns.value.map((column) => column.topName))].join(' / '));

const rows = computed(() =>
    ROWS.map((row) => {
        const values = columns.value.map((column) => column.stats?.[row.id] ?? null);

        if (values.every((value) => value === null)) return null;

        return {
            id: row.id,
            hint: typeof row.hint === 'function' ? row.hint() : row.hint,
            label: row.label ?? topLabel.value,
            cells: values.map((value) => (value === null ? '-' : row.format(value))),
        };
    }).filter(Boolean),
);
</script>
