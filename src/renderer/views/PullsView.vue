<template>
    <div id="pullsApp">
        <GameList :games="pullGames" :game-key="selectedGame?.name" @select="selectGame" />

        <div class="main">
            <div v-if="selectedGame && selectedAccount" class="main-inner">
                <div class="hero">
                    <img v-if="heroImage" :src="heroImage" class="hero-img" />

                    <div class="hero-title-row">
                        <p class="hero-title">{{ selectedGame.name }} {{ selectedGame.game_version }}</p>
                    </div>

                    <div class="pulls-hero-bottom">
                        <div class="pulls-hero-info">
                            <p class="pulls-uid">
                                <span class="pulls-uid-label">UID:</span>
                                {{ selectedAccount.uid || 0 }}
                            </p>

                            <span class="pulls-uid-label">{{ pulls?.list.length ?? 0 }} pulls</span>

                            <span v-if="firstPullDate" class="pulls-uid-label">Since {{ firstPullDate }}</span>

                            <span v-if="pulls?.importedAt" class="pulls-uid-label">Imported {{ importedAgo }}</span>
                        </div>

                        <div class="pulls-hero-actions">
                            <button class="pulls-btn" @click="importPulls">Import</button>
                            <button class="pulls-btn" :disabled="!pulls?.list?.length" @click="runExport">
                                Export
                            </button>
                        </div>
                    </div>
                </div>

                <AccountTabs
                    :accounts="selectedGame.accounts"
                    :selected-id="selectedAccount.id"
                    @select="selectedAccountId = $event"
                />

                <BannerTabs
                    v-if="analysis"
                    :banners="analysis.banners"
                    :active-ids="activeBannerIds"
                    :panel="panel"
                    :per-pull="adapter.currency?.perPull ?? null"
                    :currency="adapter.currency?.name ?? ''"
                    :top-name="topName"
                    @toggle="toggleBanner"
                    @panel="togglePanel"
                />

                <div class="pulls-content">
                    <p v-if="!analysis?.pulls.length" class="pulls-content-empty">No pulls imported yet.</p>
                    <PullReel
                        v-else-if="panel === 'history'"
                        v-model:period="reelPeriod"
                        :pulls="scopedPulls"
                        :periods="periods"
                        :icon-for="iconFor"
                    />
                    <ShareCard
                        v-else-if="panel === 'share'"
                        :pulls="scopedPulls"
                        :periods="periods"
                        :scope-label="scopeLabel"
                        :game-name="selectedGame.name"
                        :account-label="selectedAccount.label"
                        :pull-noun="adapter.pullNoun"
                        :top-plural="topPlural"
                        :mid-name="midName"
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
                        :icon-for="iconFor"
                        :per-pull="adapter.currency?.perPull ?? null"
                        :currency="adapter.currency?.name ?? ''"
                        :top-name="topName"
                        :mid-name="midName"
                        @open-period="openPeriod"
                    />
                </div>
            </div>

            <div v-else class="pulls-empty">
                <p>Add an account for {{ PULL_GAMES.join(', ') }} in Tasks to start tracking pulls.</p>
            </div>
        </div>

        <ImportPullsDialog
            :open="showImport"
            :game-name="selectedGame?.name"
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
import { computed, ref, watch } from 'vue';
import GameList from '../components/GameList.vue';
import AccountTabs from '../components/AccountTabs.vue';
import ImportPullsDialog from '../components/pulls/ImportPullsDialog.vue';
import BannerTabs from '../components/pulls/BannerTabs.vue';
import PullsStats from '../components/pulls/PullsStats.vue';
import PullReel from '../components/pulls/PullReel.vue';
import ShareCard from '../components/pulls/ShareCard.vue';
import { useAccounts } from '../composables/useAccounts.js';
import { useSettings } from '../composables/useSettings.js';
import { useGameSelection } from '../composables/useGameSelection.js';
import { themeAsset } from '../themes.js';
import { usePulls } from '../composables/usePulls.js';
import { useConfirm } from '../composables/useConfirm.js';
import { useNotification } from '../composables/useNotification.js';
import { PULL_ADAPTERS, PULL_GAMES } from '../../shared/pulls/index.js';
import { importErrorMessage } from '../../shared/pulls/importErrors.js';
import { analyzePulls, buildPeriods, patchStarts, rankName, rankPlural } from '../../shared/pulls/insights.js';
import { formatTimeAgo } from '../../shared/format.js';
import { iconFile } from '../../shared/pulls/items.js';
import { standardMatcher } from '../../shared/pulls/pity.js';

const { accountsPerGame, updateAccount, gameConfig } = useAccounts();
const { settings } = useSettings();
const { confirm } = useConfirm();
const { createNotification } = useNotification();
const { pulls, importProgress, loadPulls, fetchPulls, savePulls, exportPulls } = usePulls();

const showImport = ref(false);
const importing = ref(false);
const importError = ref(null);

const pullGames = computed(() =>
    accountsPerGame.value.filter((g) => PULL_GAMES.includes(g.name) && g.accounts.length > 0),
);

const { selectedAccountId, selectedGame, selectedAccount, selectGame } = useGameSelection(pullGames);

const heroImage = computed(() => themeAsset(settings.value.theme, 'game_theme'));

const adapter = computed(() => PULL_ADAPTERS[selectedGame.value?.name] ?? null);

const pickedBannerIds = ref(null);
const panel = ref('stats');
const reelPeriod = ref(null);

const topName = computed(() => rankName(adapter.value?.ranks?.[0]));
const topPlural = computed(() => rankPlural(adapter.value?.ranks?.[0]));
const midName = computed(() => rankName(adapter.value?.ranks?.[1] ?? { label: '4★' }));

const periods = computed(() =>
    buildPeriods(
        patchStarts(adapter.value, gameConfig.value?.[selectedGame.value?.name]?.patches),
        pulls.value?.list ?? [],
        new Date().toLocaleDateString('en-CA'),
    ),
);

const analysis = computed(() =>
    adapter.value
        ? analyzePulls(adapter.value, pulls.value?.list ?? [], {
              periods: periods.value.list,
              isStandard: standardMatcher(adapter.value.standardPool, pulls.value?.timezone),
          })
        : null,
);

const activeBanners = computed(() => {
    const banners = analysis.value?.banners ?? [];
    const picked = pickedBannerIds.value ?? banners.slice(0, 1).map((banner) => banner.id);

    return banners.filter((banner) => picked.includes(banner.id));
});

const activeBannerIds = computed(() => activeBanners.value.map((banner) => banner.id));

const allBannersOn = computed(() => activeBanners.value.length === (analysis.value?.banners.length ?? 0));

const toggleBanner = (id) => {
    const ids = activeBannerIds.value;

    if (!ids.includes(id)) pickedBannerIds.value = [...ids, id];
    else if (ids.length > 1) pickedBannerIds.value = ids.filter((active) => active !== id);
};

const scopedPulls = computed(() => {
    const list = analysis.value?.pulls ?? [];

    return allBannersOn.value ? list : list.filter((pull) => activeBannerIds.value.includes(pull.bannerId));
});

const scopeLabel = computed(() =>
    allBannersOn.value ? null : activeBanners.value.map((banner) => banner.label).join(' + '),
);

const shareFileName = computed(() => {
    const abbr = gameConfig.value?.[selectedGame.value?.name]?.abbr ?? 'pulls';
    const scope = allBannersOn.value ? 'all' : activeBannerIds.value.join('-');

    return `${abbr.toLowerCase()}_${scope}.png`;
});

const togglePanel = (name) => {
    panel.value = panel.value === name ? 'stats' : name;
};

const openPeriod = (index) => {
    reelPeriod.value = index;
    panel.value = 'history';
};

const firstPullDate = computed(() => {
    const time = pulls.value?.list?.[0]?.time;

    if (!time) return null;

    return new Date(time.replace(' ', 'T')).toLocaleDateString('en', { month: 'short', year: 'numeric' });
});

const importedAgo = computed(() => formatTimeAgo(Date.now() - pulls.value.importedAt));

const iconFor = (pull) => iconFile(adapter.value, gameConfig.value?.[selectedGame.value?.name]?.abbr, pull);

watch(
    () => [selectedGame.value?.name, selectedAccount.value?.uid],
    ([gameName, uid]) => {
        reelPeriod.value = null;
        loadPulls({ gameName, uid });
    },
    { immediate: true },
);

watch(
    () => selectedGame.value?.name,
    () => {
        pickedBannerIds.value = null;
        panel.value = 'stats';
    },
);

const importPulls = () => {
    importError.value = null;
    showImport.value = true;
};

const confirmUid = (recordsUid, appUid) => {
    if (recordsUid === appUid) return true;

    if (!appUid) {
        return confirm(
            `These records belong to UID ${recordsUid}, want to set this as your UID for this account in the app?`,
            { confirmText: 'Set UID' },
        );
    }

    return confirm(
        `These records belong to UID ${recordsUid} but your UID in the app is ${appUid}. Still want to proceed? This account's UID will change to ${recordsUid}.`,
        { confirmText: 'Proceed' },
    );
};

const runImport = async ({ source, files }) => {
    const gameName = selectedGame.value.name;
    const account = selectedAccount.value;
    let entry;

    importing.value = true;
    importError.value = null;

    try {
        entry = await fetchPulls({
            source,
            gameName,
            uid: account.uid,
            files,
            servers: gameConfig.value?.[gameName]?.servers,
        });
    } catch (err) {
        importError.value = importErrorMessage(err);
        return;
    } finally {
        importing.value = false;
    }

    showImport.value = false;

    if (!(await confirmUid(entry.uid, account.uid))) return;

    try {
        const { added, total } = await savePulls({ gameName, entry });

        if (entry.uid !== account.uid) await updateAccount(gameName, account.id, { uid: entry.uid });
        else await loadPulls({ gameName, uid: entry.uid });

        createNotification(
            'success',
            added > 0 ? `Imported ${added} new pulls (${total} total)` : 'No new pulls',
            2000,
        );
    } catch (err) {
        createNotification('error', `Error: ${importErrorMessage(err)}`, 2500);
    }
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
