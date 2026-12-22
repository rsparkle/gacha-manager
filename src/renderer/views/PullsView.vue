<template>
    <div id="pullsApp">
        <GameList :games="pullGames" :game-key="overview ? null : selectedGame?.name" @select="openGame">
            <template v-if="pullGames.length > 1" #header>
                <div class="game-item" :class="{ active: overview }" title="Overview" @click="overview = true">
                    <div class="game-name-row">
                        <span class="game-item-icon game-item-glyph" aria-hidden="true">
                            <IconLayoutDashboard :size="16" />
                        </span>
                        <p class="game-name">Overview</p>
                    </div>
                </div>
            </template>
            <template v-if="missingPullGames.length > 0" #footer>
                <AddGameButton :games="missingPullGames" @pick="pickGame" />
            </template>
        </GameList>

        <div class="main">
            <div v-if="overview && pullGames.length > 1" class="main-inner">
                <div class="hero">
                    <img v-if="heroImage" :src="heroImage" class="hero-img" />

                    <div class="hero-title-row">
                        <p class="hero-title">Overview</p>
                    </div>
                </div>

                <div class="pulls-content">
                    <PullsOverview :games="pullGames" :game-config="gameConfig" />
                </div>
            </div>

            <div v-else-if="selectedGame && selectedAccount" class="main-inner">
                <div class="hero">
                    <img v-if="heroImage" :src="heroImage" class="hero-img" />

                    <div class="hero-title-row">
                        <FavoriteButton :active="isFavorite" @toggle="toggleFavorite" />
                        <p class="hero-title">{{ selectedGame.name }} {{ selectedGame.game_version }}</p>
                    </div>

                    <div class="pulls-hero-bottom">
                        <div class="pulls-hero-info">
                            <div class="pulls-hero-group">
                                <p v-if="selectedAccount.uid" class="pulls-uid">
                                    <span class="pulls-uid-label">UID</span>
                                    {{ selectedAccount.uid }}
                                </p>
                                <span v-else class="pulls-uid-label">UID not set yet</span>

                                <span class="pulls-uid-label">{{ formatPulls(pullCount) }}</span>
                            </div>

                            <div v-if="firstPullDate || pulls?.importedAt" class="pulls-hero-group">
                                <span v-if="firstPullDate" class="pulls-uid-label">Since {{ firstPullDate }}</span>

                                <span v-if="pulls?.importedAt" class="pulls-uid-label">Imported {{ importedAgo }}</span>
                            </div>
                        </div>

                        <div class="pulls-hero-actions">
                            <button class="pulls-btn" @click="importPulls">Import</button>
                            <button class="pulls-btn" :disabled="!pulls?.list?.length" @click="runExport">
                                Export
                            </button>
                            <button
                                class="pulls-btn pulls-btn-icon"
                                title="Report a problem"
                                aria-label="Report a problem"
                                @click="reportPulls"
                            >
                                <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2.2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                                    <line x1="4" y1="22" x2="4" y2="15" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                <AccountTabs
                    :accounts="selectedGame.accounts"
                    :selected-id="selectedAccount.id"
                    :rename="saveLabel"
                    @select="selectedAccountId = $event"
                    @add="addAccount"
                />

                <BannerTabs
                    v-if="analysis"
                    :banners="analysis.banners"
                    :active-ids="activeBannerIds"
                    :panel="panel"
                    :can-compare="canCompare"
                    @toggle="toggleBanner"
                    @all="selectAllBanners"
                    @panel="selectPanel"
                />

                <div class="pulls-content">
                    <div v-if="!analysis?.pulls.length" class="pulls-import-empty">
                        <PullsEmpty>No pulls imported yet</PullsEmpty>
                        <button class="pulls-btn" @click="importPulls">Import</button>
                    </div>
                    <ComparePanel
                        v-else-if="panel === 'compare' && canCompare"
                        :accounts="selectedGame.accounts"
                        :account="selectedAccount"
                        :entry="pulls"
                        :analysis="analysis"
                        :own-periods="periods"
                        :banner-ids="allBannersOn ? null : activeBannerIds"
                    />
                    <GalaxyView
                        v-else-if="panel === 'history'"
                        :key="`history-${selectedGame.name}-${selectedAccount.id}`"
                        :pulls="scopedPulls"
                        :all-pulls="analysis.pulls"
                        :banners="activeBanners"
                        :periods="periods"
                        :focus="galaxyFocus"
                    />
                    <ShareCard
                        v-else-if="panel === 'share'"
                        :pulls="scopedPulls"
                        :banners="activeBanners"
                        :periods="periods"
                        :scope-label="scopeLabel"
                        :account-label="selectedAccount.label"
                        :file-name="shareFileName"
                    />
                    <PullsStats
                        v-else
                        :key="`${selectedGame.name}-${selectedAccount.id}`"
                        :pulls="scopedPulls"
                        :all-pulls="analysis.pulls"
                        :banners="analysis.banners"
                        :active-banners="activeBanners"
                        :periods="periods"
                        :account="selectedAccount"
                        @open-period="openPeriod"
                        @open-pull="openPull"
                    />
                </div>
            </div>

            <GameEmptyState
                v-else
                :games="missingPullGames"
                message="Pick a game to start tracking pulls"
                @pick="pickGame"
            />
        </div>

        <ImportPullsDialog
            :open="showImport"
            :game-name="selectedGame?.name"
            :uid="selectedAccount?.uid ? String(selectedAccount.uid) : null"
            :account-id="selectedAccount?.id"
            :known-ids="knownIds"
            :busy="importing"
            :progress="importProgress"
            :error="importError"
            @close="showImport = false"
            @import="runImport"
        />
    </div>
</template>

<script setup>
import '../styles/game-view.css';
import '../styles/pulls.css';
import '../styles/charts.css';
import '../styles/galaxy.css';
import { computed, onMounted, onUnmounted, ref, toRaw, watch } from 'vue';
import { IconLayoutDashboard } from '@tabler/icons-vue';
import PullsEmpty from '../components/pulls/PullsEmpty.vue';
import GameList from '../components/GameList.vue';
import AccountTabs from '../components/AccountTabs.vue';
import GameEmptyState from '../components/GameEmptyState.vue';
import AddGameButton from '../components/AddGameButton.vue';
import FavoriteButton from '../components/FavoriteButton.vue';
import ImportPullsDialog from '../components/pulls/ImportPullsDialog.vue';
import BannerTabs from '../components/pulls/BannerTabs.vue';
import PullsStats from '../components/pulls/PullsStats.vue';
import ShareCard from '../components/pulls/ShareCard.vue';
import GalaxyView from '../components/pulls/GalaxyView.vue';
import ComparePanel from '../components/pulls/ComparePanel.vue';
import PullsOverview from '../components/pulls/PullsOverview.vue';
import { useAccounts } from '../composables/useAccounts.js';
import { useSettings } from '../composables/useSettings.js';
import { useGameSelection } from '../composables/useGameSelection.js';
import { themeAsset } from '../themes.js';
import { providePullGame } from '../composables/usePullGame.js';
import { usePulls } from '../composables/usePulls.js';
import { useConfirm } from '../composables/useConfirm.js';
import { useNotification } from '../composables/useNotification.js';
import { useAccountActions } from '../composables/useAccountActions.js';
import { PULL_ADAPTERS, PULL_GAMES } from '../../shared/pulls/index.js';
import { importErrorMessage } from '../../shared/pulls/importErrors.js';
import { analyzeFor, countPulls } from '../../shared/pulls/insights.js';
import { isCharacterType } from '../../shared/pulls/banners.js';
import { formatMonth, formatPulls, plural, rankName, rankPlural } from '../../shared/pulls/format.js';
import { standardMatcher } from '../../shared/pulls/pity.js';
import { formatTimeAgo, slugify } from '../../shared/format.js';
import { useReport } from '../composables/useReport.js';
import { iconFile } from '../../shared/pulls/items.js';

const { accountsPerGame, updateAccount, gameConfig } = useAccounts();
const { settings } = useSettings();
const { confirm } = useConfirm();
const { createNotification } = useNotification();
const { openReport } = useReport();
const { pulls, importProgress, loadPulls, reloadPulls, findPullsOwner, fetchPulls, savePulls, exportPulls } =
    usePulls();

const showImport = ref(false);
const importing = ref(false);
const importError = ref(null);

const pullGames = computed(() =>
    accountsPerGame.value.filter((g) => PULL_GAMES.includes(g.name) && g.accounts.length > 0),
);

const { selectedGameName, selectedAccountId, selectedGame, selectedAccount, selectGame, isFavorite, toggleFavorite } =
    useGameSelection(pullGames);

const overview = ref(false);

watch(
    () => pullGames.value.length,
    (count) => {
        if (count <= 1) overview.value = false;
    },
);

const openGame = (game) => {
    overview.value = false;
    selectGame(game);
};

const missingPullGames = computed(() =>
    accountsPerGame.value.filter((g) => PULL_GAMES.includes(g.name) && g.accounts.length === 0),
);

const { addGame, addAccount, saveLabel } = useAccountActions({
    selectedGame,
    selectedAccount,
    selectedGameName,
    selectedAccountId,
});

const pickGame = async (game) => {
    if (await addGame(game)) overview.value = false;
};

const heroImage = computed(() => themeAsset(settings.value.theme, 'game_theme'));

const gameName = computed(() => selectedGame.value?.name ?? null);

const adapter = computed(() => PULL_ADAPTERS[gameName.value] ?? null);

const pickedBannerIds = ref(null);
const panel = ref('stats');

const config = computed(() => gameConfig.value?.[gameName.value] ?? null);

const timezone = computed(() => pulls.value?.timezone);

const pullGame = computed(() => {
    const abbr = config.value?.abbr ?? null;
    const [top, mid = { label: '4★' }] = adapter.value?.ranks ?? [];

    return {
        adapter: adapter.value ?? {},
        name: gameName.value,
        config: config.value,
        abbr,
        topName: rankName(top),
        topPlural: rankPlural(top),
        midName: rankName(mid),
        characterSymbol: adapter.value?.copySymbols?.character ?? 'C',
        iconFor: (pull) => iconFile(adapter.value, abbr, pull),
        isCharacter: (pull) => isCharacterType(adapter.value, pull.itemType),
        isStandard: standardMatcher(adapter.value?.standardPool, timezone.value),
    };
});

providePullGame(pullGame);

const analyzed = computed(() => (adapter.value ? analyzeFor(adapter.value, pulls.value, config.value) : null));

const periods = computed(() => analyzed.value?.periods ?? null);

const analysis = computed(() => analyzed.value?.analysis ?? null);

const activeBanners = computed(() => {
    const banners = analysis.value?.banners ?? [];
    const picked = pickedBannerIds.value ?? banners.slice(0, 1).map((banner) => banner.id);

    return banners.filter((banner) => picked.includes(banner.id));
});

const activeBannerIds = computed(() => activeBanners.value.map((banner) => banner.id));

const allBannersOn = computed(() => activeBanners.value.length === (analysis.value?.banners.length ?? 0));

const allBannerIds = () => (analysis.value?.banners ?? []).map((banner) => banner.id);

const selectAllBanners = () => {
    pickedBannerIds.value = allBannerIds();
};

const toggleBanner = (id) => {
    const ids = activeBannerIds.value;

    if (allBannersOn.value) pickedBannerIds.value = [id];
    else if (!ids.includes(id)) pickedBannerIds.value = [...ids, id];
    else if (ids.length > 1) pickedBannerIds.value = ids.filter((active) => active !== id);
    else selectAllBanners();
};

const scopedPulls = computed(() => {
    const list = analysis.value?.pulls ?? [];

    return allBannersOn.value ? list : list.filter((pull) => activeBannerIds.value.includes(pull.bannerId));
});

const pullCount = computed(() => countPulls(adapter.value, pulls.value?.list));

const scopeLabel = computed(() =>
    allBannersOn.value ? null : activeBanners.value.map((banner) => banner.label).join(' + '),
);

const shareFileName = computed(() => {
    const abbr = pullGame.value.abbr ?? 'pulls';
    const scope = allBannersOn.value ? 'all' : activeBannerIds.value.join('-');
    const uid = selectedAccount.value?.uid;

    return `${uid ? `${uid}_` : ''}${abbr.toLowerCase()}_${scope}.png`;
});

const canCompare = computed(() => (selectedGame.value?.accounts ?? []).filter((account) => account.uid).length > 1);

const galaxyFocus = ref(null);

const selectPanel = (name) => {
    galaxyFocus.value = null;
    panel.value = name;
};

const openPeriod = (period) => {
    galaxyFocus.value = { period };
    panel.value = 'history';
};

const openPull = (pullId) => {
    galaxyFocus.value = { pullId };
    panel.value = 'history';
};

const firstPullDate = computed(() => {
    const time = pulls.value?.list?.[0]?.time;

    return time ? formatMonth(time) : null;
});

const now = ref(Date.now());
let nowTimer = null;

onMounted(() => {
    nowTimer = setInterval(() => {
        now.value = Date.now();
    }, 30_000);
});

onUnmounted(() => clearInterval(nowTimer));

const importedAgo = computed(() => formatTimeAgo(now.value - pulls.value.importedAt));

watch(
    [() => selectedGame.value?.name, () => selectedAccount.value?.uid],
    ([gameName, uid]) => {
        loadPulls({ gameName, uid });
    },
    { immediate: true },
);

watch(
    () => selectedGame.value?.name,
    () => {
        pickedBannerIds.value = null;
        if (panel.value === 'compare') panel.value = 'stats';
    },
);

watch([() => selectedGame.value?.name, () => selectedAccount.value?.id], () => {
    galaxyFocus.value = null;
});

const knownIds = computed(() => new Set(pulls.value?.list?.map((record) => String(record.id))));

const importPulls = () => {
    importError.value = null;
    showImport.value = true;
};

const confirmUid = (recordsUid, appUid) => {
    if (appUid && String(recordsUid) === String(appUid)) return true;

    if (!appUid) {
        return confirm(`These records belong to UID ${recordsUid}. Set it as this account's UID?`, {
            confirmText: 'Set UID',
        });
    }

    const lostSync = pulls.value?.list?.length
        ? ` If you change the UID, this account will lose sync with the pulls saved for UID ${appUid}, unless you create an account with that UID.`
        : '';

    return confirm(
        `These records belong to UID ${recordsUid} but your UID in the app is ${appUid}. This account's UID will change to ${recordsUid}.${lostSync} Proceed?`,
        { confirmText: 'Proceed' },
    );
};

const resolveTarget = async (uid, account) => {
    if (String(uid) === String(account.uid)) return account;

    const match = selectedGame.value.accounts.find(
        (other) => other.id !== account.id && other.uid && String(other.uid) === String(uid),
    );

    if (match) {
        const label = match.label?.trim();
        const suffix = label && label !== String(uid) ? ` (${label})` : '';
        const switchAccount = await confirm(
            `These records belong to UID ${uid}${suffix}. Switch to that account and import there?`,
            { confirmText: 'Switch' },
        );

        if (!switchAccount) return null;

        selectedAccountId.value = match.id;

        return match;
    }

    return (await confirmUid(uid, account.uid)) ? account : null;
};

const cancelImport = () => {
    showImport.value = false;
    createNotification('error', 'Import cancelled', 2000);
};

const runImport = async ({ source, files, list, uid: typedUid = null }) => {
    const gameName = selectedGame.value.name;
    const account = selectedAccount.value;
    const servers = toRaw(gameConfig.value?.[gameName]?.servers);
    let target = account;
    let owner = null;
    let entry;

    importing.value = true;
    importError.value = null;

    try {
        if (source === 'cache') {
            owner = await findPullsOwner({ gameName, uid: account.uid });

            if (owner) {
                target = await resolveTarget(owner, account);

                if (!target) {
                    cancelImport();
                    return;
                }
            }
        }

        entry = await fetchPulls({
            source,
            gameName,
            uid: owner ?? typedUid ?? account.uid,
            files,
            list,
            servers,
        });

        if (!/^\d+$/.test(String(entry.uid ?? ''))) throw new Error('invalid_uid');
    } catch (err) {
        const message = importErrorMessage(err);

        if (showImport.value) importError.value = message;
        else createNotification('error', `Error: ${message}`, 2500);

        return;
    } finally {
        importing.value = false;
    }

    const typedForThisAccount =
        typedUid &&
        String(entry.uid) === String(typedUid) &&
        !selectedGame.value.accounts.some((other) => other.id !== account.id && String(other.uid) === String(typedUid));

    if (!typedForThisAccount && String(entry.uid) !== String(owner ?? account.uid)) {
        target = await resolveTarget(entry.uid, account);

        if (!target) {
            cancelImport();
            return;
        }
    }

    showImport.value = false;

    try {
        const { added, total } = await savePulls({ gameName, entry, servers });

        if (entry.uid !== target.uid) await updateAccount(gameName, target.id, { uid: entry.uid });
        else await reloadPulls({ gameName, uid: entry.uid });

        createNotification(
            'success',
            added > 0 ? `Imported ${plural(added, 'new pull')} (${total.toLocaleString('en')} total)` : 'No new pulls',
            2000,
        );
    } catch (err) {
        createNotification('error', `Error: ${importErrorMessage(err)}`, 2500);
    }
};

const REPORT_SECTIONS = [
    ['Charts', ['Pulls per patch', 'Pity trail', 'Pity histogram', 'Luck line', 'Pull planner', 'Savings']],
    ['Pages', ['History', 'Compare', 'Share']],
    ['Other', ['Import', 'Badges', 'Something else']],
].flatMap(([group, labels]) => labels.map((label) => ({ id: slugify(label), label, group })));

const reportPulls = () => {
    openReport({
        game: selectedGame.value.name,
        games: PULL_GAMES,
        topic: 'pulls',
        targetNoun: 'Section',
        targets: REPORT_SECTIONS,
    });
};

const runExport = async () => {
    try {
        const exported = await exportPulls({ gameName: selectedGame.value.name, uid: selectedAccount.value.uid });

        if (exported) createNotification('success', 'Pulls exported!', 1500);
    } catch (err) {
        createNotification('error', `Error: ${importErrorMessage(err)}`, 2500);
    }
};
</script>
