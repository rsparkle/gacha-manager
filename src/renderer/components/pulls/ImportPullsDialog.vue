<template>
    <BaseDialog
        :open="open"
        title="Import Pull History"
        :error="error"
        confirm-text="Import"
        busy-text="Importing…"
        :can-confirm="canImport"
        :busy="busy"
        @close="emit('close')"
        @submit="submit"
    >
        <fieldset class="dialog-fieldset">
            <legend class="dialog-label">Source</legend>
            <div class="import-sources">
                <label
                    class="import-source"
                    :class="{ active: source === 'cache', disabled: !canReadCache }"
                    :aria-disabled="!canReadCache"
                >
                    <input v-model="source" type="radio" name="import-source" value="cache" :disabled="!canReadCache" />
                    <span class="import-source-title">{{ fromClipboard ? 'From clipboard' : 'From game' }}</span>
                    <span class="import-source-text">{{ cacheHint }}</span>
                </label>

                <label class="import-source" :class="{ active: source === 'file' }">
                    <input v-model="source" type="radio" name="import-source" value="file" />
                    <span class="import-source-title">From file</span>
                    <span class="import-source-text">Exported from another tracker</span>
                </label>
            </div>
        </fieldset>

        <template v-if="source === 'cache' && fromClipboard">
            <div class="import-cache-note">
                <p v-if="pasting" class="dialog-text">
                    Open your {{ historyName }} in game, press <code>Ctrl+A</code>, <code>Ctrl+C</code> and then paste
                    each page here with <code>Ctrl+V</code>.
                </p>
                <p v-else class="dialog-text">
                    Open your {{ historyName }} in game, then click Import. A small window stays on top of the game with
                    the instructions.
                </p>
                <InfoHint title='How "From clipboard" works'>
                    <ol class="import-steps dialog-text">
                        <li>In the {{ historyName }}, press <code>Ctrl+A</code> once per banner.</li>
                        <li v-if="pasting">
                            On every page, press <code>Ctrl+C</code> in game, then <code>Ctrl+V</code> here.
                        </li>
                        <li v-else>Press <code>Ctrl+C</code> on every page, then go to the next page.</li>
                        <li v-if="pasting">
                            Each page is saved as it's pasted. A banner stops early when it reaches pulls already
                            imported.
                        </li>
                        <li v-else>
                            The app reads the copied text while the import is open and saves each page. It stops a
                            banner early when it reaches pulls already imported.
                        </li>
                        <li v-if="pasting">Click Import when every banner is done.</li>
                        <li v-else>Click Finish in the small window when every banner is done.</li>
                    </ol>
                    <p v-if="pasting" class="dialog-text">
                        Browsers can't read copied text while the game is focused, so each page has to be pasted. The
                        desktop app reads them without pasting.
                    </p>
                    <p v-else class="dialog-text">
                        It only reads text copied from the {{ historyName }} page, and only while the import is open. It
                        doesn't touch the game, doesn't press any keys for you, and doesn't connect to anything.
                    </p>
                </InfoHint>
            </div>

            <label v-if="!uid" class="dialog-label">
                UID
                <input
                    v-model.trim="typedUid"
                    class="dialog-input"
                    type="text"
                    inputmode="numeric"
                    placeholder="Shown in the bottom left corner in game"
                    required
                />
            </label>

            <p v-if="pasting && pasted" class="import-message" :class="`tone-${pasted.tone}`" role="status">
                {{ pasted.text }}
            </p>
        </template>

        <div v-else-if="source === 'cache'" class="import-cache-note">
            <p class="dialog-text">Open your {{ historyName }} in game first, then click Import.</p>
            <InfoHint v-if="adapter.source === 'hoyo'" title='How "From game" works'>
                <p class="dialog-text">This is the same method most pull trackers use:</p>
                <ol class="import-steps dialog-text">
                    <li>
                        Reads the game's log file in <code>AppData\LocalLow</code> to find where the game is installed.
                    </li>
                    <li>
                        Finds the game's web cache file (<code>webCaches\…\data_2</code>). This is where your
                        {{ historyName }} page gets saved when you open it in game.
                    </li>
                    <li>
                        Copies that file to a temp folder, reads it, and deletes the copy right away. The original is
                        never modified.
                    </li>
                    <li>
                        Pulls the {{ historyName }} link out of the copy. The link has a temporary key the game created
                        when you opened the history.
                    </li>
                    <li>
                        Uses that link to load your history from HoYoverse's official servers, one page at a time, and
                        stops when it reaches pulls you already have.
                    </li>
                </ol>
                <p class="dialog-text">
                    It doesn't touch the game itself, doesn't need your login, and doesn't save the link or the key. The
                    only thing it connects to is HoYoverse's own servers.
                </p>
            </InfoHint>
        </div>

        <template v-else>
            <label class="import-file">
                <input class="import-file-input" type="file" :accept="accept" multiple @change="pickFiles" />
                <span class="import-file-btn">Choose files</span>
                <span class="import-file-name">{{ fileLabel }}</span>
            </label>

            <p v-if="!fileFormats.length" class="dialog-text import-compat">Works with files exported from this app</p>

            <p v-else class="dialog-text import-compat">
                Works with
                <template v-for="(format, index) in fileFormats" :key="format.label">
                    <a v-if="format.url" :href="format.url" target="_blank" rel="noopener noreferrer">{{
                        format.label
                    }}</a>
                    <span v-else>{{ format.label }}</span
                    >{{ index < fileFormats.length - 1 ? ', ' : '' }}
                </template>
            </p>

            <p v-if="adapter.source && !canReadCache" class="dialog-text">
                To import straight from the game, use the desktop app. You can export from there and import the file
                here.
            </p>
        </template>

        <div v-if="showBanners" class="import-status">
            <img v-if="busy && loadingSticker" :src="loadingSticker" class="import-sticker" alt="" />
            <ul class="import-banners" aria-live="polite">
                <li v-for="row in bannerRows" :key="row.label" class="import-banner" :class="row.state">
                    <span class="import-banner-label">{{ row.label }}</span>
                    <span v-if="row.state === 'done'" class="import-banner-status">
                        <span class="import-banner-check" aria-hidden="true">✓</span>
                        {{ formatPulls(row.count) }}
                    </span>
                    <span v-else-if="row.state === 'active'" class="import-banner-status">{{ row.text }}</span>
                    <span v-else class="import-banner-status">waiting</span>
                </li>
            </ul>
        </div>
    </BaseDialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import platform from '#platform';
import BaseDialog from '../BaseDialog.vue';
import InfoHint from '../InfoHint.vue';
import { PULL_ADAPTERS } from '../../../shared/pulls/index.js';
import { importersFor } from '../../../shared/pulls/importers/index.js';
import { formatPulls } from '../../../shared/pulls/format.js';
import { usePasteRecords } from '../../composables/usePasteRecords.js';
import { useSettings } from '../../composables/useSettings.js';
import { themeAsset } from '../../themes.js';

const props = defineProps({
    open: { type: Boolean, default: false },
    gameName: { type: String, default: null },
    uid: { type: String, default: null },
    accountId: { type: [String, Number], default: null },
    knownIds: { type: Set, default: () => new Set() },
    busy: { type: Boolean, default: false },
    progress: { type: Object, default: null },
    error: { type: String, default: null },
});

const emit = defineEmits(['close', 'import']);

const adapter = computed(() => PULL_ADAPTERS[props.gameName] ?? {});

const fromClipboard = computed(() => adapter.value.source === 'clipboard');

const canReadCache = computed(() => Boolean(adapter.value.source && (platform.desktop || fromClipboard.value)));

const cacheHint = computed(() => {
    if (!adapter.value.source) return 'Not available for this game';
    if (!canReadCache.value) return 'Desktop app only';
    if (!platform.desktop) return 'Copy the records in game, paste them here';

    return fromClipboard.value ? 'Copy the records page in game' : 'Finds your history link automatically';
});

const typedUid = ref('');

const needsUid = computed(() => source.value === 'cache' && fromClipboard.value && !props.uid);

const importers = computed(() => importersFor(adapter.value));

const fileFormats = computed(() => [
    ...importers.value,
    ...(adapter.value.source === 'hoyo' ? [{ label: 'UIGF files' }] : []),
]);

const accept = computed(() =>
    ['.json', 'application/json', ...importers.value.flatMap((importer) => importer.extensions ?? [])].join(','),
);

const source = ref(canReadCache.value ? 'cache' : 'file');
const files = ref([]);

const pasting = computed(() => source.value === 'cache' && fromClipboard.value && !platform.desktop);

const { state: pasted, records: pastedRecords } = usePasteRecords({
    active: computed(() => props.open && pasting.value && !props.busy),
    adapter,
    knownIds: computed(() => props.knownIds),
    accountId: computed(() => props.accountId),
});

const historyName = computed(() => adapter.value.historyName ?? 'gacha history');

const fileLabel = computed(() => {
    if (files.value.length === 0) return 'No file selected';

    return files.value.length === 1 ? files.value[0].name : `${files.value.length} files selected`;
});

const canImport = computed(() => {
    if (source.value !== 'cache') return files.value.length > 0;

    if (pasting.value && !pasted.value?.ready) return false;

    return canReadCache.value && (!needsUid.value || /^\d+$/.test(typedUid.value));
});

const { settings } = useSettings();

const loadingSticker = computed(() => themeAsset(settings.value.theme, 'loading'));

const done = ref({});
const current = ref(null);

const resetBanners = () => {
    done.value = {};
    current.value = null;
};

const finishCurrent = () => {
    if (current.value) done.value = { ...done.value, [current.value.banner]: current.value.count };
};

watch(
    () => props.progress,
    (progress) => {
        if (!progress) {
            finishCurrent();
            current.value = null;
            return;
        }

        if (progress.banner !== current.value?.banner) finishCurrent();

        current.value = { banner: progress.banner, count: progress.count };
    },
);

watch(
    () => props.busy,
    (busy, wasBusy) => {
        if (busy && !wasBusy) resetBanners();
    },
);

const showBanners = computed(() =>
    pasting.value ? Boolean(pasted.value?.banners?.length) : props.busy && source.value === 'cache',
);

const pastedRow = (label) => {
    const banner = pasted.value?.banners?.find((entry) => entry.label === label);

    if (!banner) return { label, state: 'waiting' };
    if (banner.done) return { label, state: 'done', count: banner.pulls };

    return { label, state: 'active', text: `${banner.saved}/${banner.total} pages` };
};

const bannerRows = computed(() =>
    (adapter.value.banners ?? []).map(({ label }) => {
        if (pasting.value) return pastedRow(label);
        if (label in done.value) return { label, state: 'done', count: done.value[label] };
        if (label === current.value?.banner) {
            return { label, state: 'active', text: `${formatPulls(current.value.count)}…` };
        }

        return { label, state: 'waiting' };
    }),
);

watch(
    () => props.open,
    (open) => {
        if (!open) return;

        source.value = canReadCache.value ? 'cache' : 'file';
        files.value = [];
        typedUid.value = '';
        resetBanners();
    },
);

const pickFiles = (event) => {
    files.value = [...(event.target.files ?? [])];
};

const submit = () => {
    if (source.value !== 'cache') {
        emit('import', { source: 'file', files: files.value });
        return;
    }

    const uid = needsUid.value ? typedUid.value : null;

    if (pasting.value) emit('import', { source: 'paste', uid, list: pastedRecords() });
    else emit('import', { source: 'cache', uid });
};
</script>

<style scoped>
.import-sources {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    margin-top: 6px;
}

.import-source {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 10px 12px;
    border: 1px solid var(--border-hover);
    border-radius: 8px;
    background: var(--panel);
    cursor: pointer;
    transition:
        background-color 120ms ease,
        border-color 120ms ease;
}

@media (hover: hover) {
    .import-source:hover:not(.disabled) {
        background: var(--panel-hover);
    }
}

.import-source.active {
    background: var(--panel-selected);
    border-color: var(--accent);
}

.import-source.disabled {
    cursor: default;
    opacity: 0.45;
}

.import-source:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.import-source input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
}

.import-source-title {
    color: var(--text);
    font-size: 12px;
    font-weight: 700;
}

.import-source.active .import-source-title {
    color: var(--accent);
}

.import-source-text {
    color: var(--muted);
    font-size: 11px;
    line-height: 1.35;
}

.import-cache-note {
    display: flex;
    align-items: center;
    gap: 8px;
}

.import-message {
    margin: 0;
    color: var(--text);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
}

.import-message.tone-done {
    color: var(--done);
}

.import-message.tone-warn {
    color: var(--danger);
}

.import-steps {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-left: 18px;
}

.import-cache-note code {
    font-family: var(--font-mono);
    font-size: 11px;
    overflow-wrap: anywhere;
}

.import-file {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    cursor: pointer;
}

.import-file-input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
}

.import-file-btn {
    flex-shrink: 0;
    padding: 7px 12px;
    border: 1px solid var(--border-hover);
    border-radius: 6px;
    background: var(--panel);
    color: var(--muted2);
    font-size: 11px;
    font-weight: 600;
    transition:
        background-color 120ms ease,
        border-color 120ms ease,
        color 120ms ease;
}

@media (hover: hover) {
    .import-file:hover .import-file-btn {
        background: var(--panel-hover);
        border-color: var(--accent);
        color: var(--text);
    }
}

.import-file:has(input:focus-visible) .import-file-btn {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
}

.import-compat {
    font-size: 12px;
}

.import-compat a {
    color: var(--accent);
    text-decoration: none;
}

@media (hover: hover) {
    .import-compat a:hover {
        text-decoration: underline;
    }
}

.import-status {
    display: flex;
    align-items: center;
    gap: 14px;
}

.import-sticker {
    flex-shrink: 0;
    width: 64px;
    height: 64px;
    object-fit: contain;
    animation: import-sticker-pulse 2000ms ease-in-out infinite;
}

@keyframes import-sticker-pulse {
    0%,
    100% {
        opacity: 0.8;
        transform: scale(0.98);
    }

    50% {
        opacity: 1;
        transform: scale(1);
    }
}

.import-banners {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 0;
    list-style: none;
}

.import-banner {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 0;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
}

.import-banner:last-child {
    border-bottom: 0;
}

.import-banner-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.import-banner-status {
    flex-shrink: 0;
}

.import-banner.active,
.import-banner.done .import-banner-status {
    color: var(--text);
}

.import-banner.active .import-banner-status,
.import-banner.done .import-banner-status {
    font-family: var(--font-mono);
}

.import-banner-check {
    color: var(--accent);
}

@media (prefers-reduced-motion: reduce) {
    .import-sticker {
        animation: none;
    }
}

.import-file-name {
    min-width: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>
