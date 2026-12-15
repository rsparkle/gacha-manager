<template>
    <section ref="root" class="dash-section galaxy" aria-label="Pull galaxies">
        <header class="dash-head galaxy-head">
            <div v-if="model" class="galaxy-traits-box">
                <ul class="galaxy-traits">
                    <li
                        v-for="key in earned"
                        :key="key"
                        class="galaxy-trait-chip"
                        :style="{ '--c': traits[key].color }"
                        :title="`${traits[key].name}: ${model.traits[key].detail ?? traits[key].how}`"
                    >
                        <span class="galaxy-trait-count">{{ model.traits[key].count ?? 1 }}×</span>
                        <span class="galaxy-trait-icon"><component :is="traits[key].icon" /></span>
                    </li>
                    <li v-if="!earned.length" class="galaxy-traits-empty">No traits this year</li>
                </ul>
                <span class="galaxy-traits-hint">
                    <InfoHint title="Galaxy traits">
                        <div class="galaxy-guide">
                            <p class="dialog-text">
                                Each year of pulls on a banner becomes a galaxy. These traits show up when the year
                                earns them.
                            </p>
                            <div
                                v-for="key in GALAXY_TRAITS"
                                :key="key"
                                class="galaxy-trait"
                                :style="{ '--c': traits[key].color }"
                            >
                                <span class="galaxy-trait-icon"><component :is="traits[key].icon" /></span>
                                <div class="galaxy-trait-body">
                                    <strong>{{ traits[key].name }}</strong>
                                    <small>{{ traits[key].how }}</small>
                                </div>
                            </div>
                        </div>
                    </InfoHint>
                </span>
            </div>
            <div class="dash-actions">
                <span v-if="clipProgress !== null" class="dash-sub">
                    Recording clip {{ Math.round(clipProgress * 100) }}%
                </span>
                <ExportMenu
                    :disabled="busy || clipProgress !== null || !model"
                    :clip="canClip"
                    @copy="copyImage"
                    @save="saveImage"
                    @clip="saveClip"
                />
            </div>
        </header>

        <PullsEmpty v-if="!model">No pulls on the selected banners yet</PullsEmpty>

        <template v-else>
            <div class="galaxy-hero">
                <div class="galaxy-stage">
                    <canvas
                        ref="canvas"
                        class="galaxy-canvas"
                        :class="{ zoomed, dragging }"
                        aria-label="Pull galaxy"
                        @pointerdown="onPointerDown"
                        @pointermove="onPointerMove"
                        @pointerup="endDrag"
                        @pointercancel="endDrag"
                        @pointerleave="onPointerLeave"
                        @wheel="onWheel"
                        @click="onClick"
                        @dblclick="onDoubleClick"
                    />
                    <div class="galaxy-caption">
                        <strong class="galaxy-year">{{ model.year }}</strong>
                        <span class="galaxy-summary">
                            <strong>{{ model.count.toLocaleString('en') }}</strong> pulls ·
                            <strong>{{ model.tops.length }}</strong> {{ game.topName }} ·
                            <template v-if="model.flips">
                                <strong>{{ model.won }}/{{ model.flips }}</strong> rate-ups won
                            </template>
                            <template v-else>no rate-ups</template>
                        </span>
                    </div>
                    <div v-if="luck" class="galaxy-luck">
                        <strong>{{ luck.title }}</strong>
                        <span v-if="luck.detail">{{ luck.detail }}</span>
                    </div>
                    <div class="galaxy-zoom">
                        <button v-if="zoomed" class="pulls-btn" @click="resetZoom">Reset</button>
                        <button
                            class="pulls-btn galaxy-zoom-btn"
                            aria-label="Zoom out"
                            :disabled="!zoomed"
                            @click="zoomBy(0.5)"
                        >
                            −
                        </button>
                        <button class="pulls-btn galaxy-zoom-btn" aria-label="Zoom in" @click="zoomBy(2)">+</button>
                        <button v-if="accelerated !== null" class="pulls-btn" @click="togglePlay">
                            {{ playing ? 'Pause' : 'Play' }}
                        </button>
                    </div>
                </div>

                <GalaxyShelf
                    ref="shelf"
                    :models="models"
                    :selected="model.year"
                    :traits="traits"
                    @select="selectYear"
                />
            </div>
        </template>

        <div v-if="tipInfo" class="galaxy-tip" :style="tipStyle" role="tooltip">
            <PullTipCard
                v-if="tipInfo.pull"
                :pull="tipInfo.pull"
                :size="30"
                :tags="tipInfo.tags"
                :extra-rows="tipInfo.rows"
            />
            <template v-else>
                <strong class="galaxy-tip-heading">{{ tipInfo.title }}</strong>
                <p class="galaxy-tip-text">{{ tipInfo.text }}</p>
            </template>
        </div>
    </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import PullsEmpty from './PullsEmpty.vue';
import platform from '#platform';
import ExportMenu from './ExportMenu.vue';
import GalaxyShelf from './GalaxyShelf.vue';
import PullTipCard from './PullTipCard.vue';
import InfoHint from '../InfoHint.vue';
import { useSettings } from '../../composables/useSettings.js';
import { useImageExport } from '../../composables/useImageExport.js';
import { useNotification } from '../../composables/useNotification.js';
import { usePullGame } from '../../composables/usePullGame.js';
import { useIconCache } from '../../composables/useIconCache.js';
import { useConfirm } from '../../composables/useConfirm.js';
import { useGalaxyMotion } from '../../composables/useGalaxyMotion.js';
import { useGalaxyCamera } from '../../composables/useGalaxyCamera.js';
import { drawGalaxy, galaxyPalette, pickHit, surfaceDpr, surfaceFor } from '../../lib/galaxyRenderer.js';
import { themeColors } from '../../lib/themeColors.js';
import {
    IconBolt,
    IconCloud,
    IconComet,
    IconFlare,
    IconFocusCentered,
    IconInfinity,
    IconRipple,
    IconTopologyStar,
} from '@tabler/icons-vue';
import { GALAXY_TRAITS, galaxyYears, isNova, luckRank, traitGuide, yearOf } from '../../../shared/pulls/galaxy.js';

const props = defineProps({
    pulls: { type: Array, required: true },
    allPulls: { type: Array, required: true },
    banners: { type: Array, required: true },
    periods: { type: Object, required: true },
    focus: { type: Object, default: null },
});

const SPIN = 0.04;
const FRAME_GAP = 1 / 30;

const { settings } = useSettings();
const game = usePullGame();
const { confirm } = useConfirm();

const { accelerated, playing, setAnimation } = useGalaxyMotion();
const drawnStill = new Set();
const shelfShown = new Set();
let shelfWatched = [];
let visibility = null;
let resizes = null;
let frameId = 0;
let alive = false;
let dirty = true;
let animTime = 0;

const wake = () => {
    if (alive && !frameId) frameId = requestAnimationFrame(tick);
};

const invalidate = () => {
    dirty = true;
    wake();
};

const redraw = () => {
    drawnStill.clear();
    invalidate();
};

const ICON_SIZE = Math.round(32 * Math.min(3, Math.max(1, window.devicePixelRatio || 1)));

const icons = useIconCache(invalidate, { size: ICON_SIZE });

const root = ref(null);
const canvas = ref(null);
const shelf = ref(null);
const selectedYear = ref(null);
const tip = shallowRef(null);

let theme = null;
let lastTime = 0;
let lastDraw = 0;
let onScreen = true;
let windowFocused = document.hasFocus();
let phi = 0;
let omega = 0;
let hits = [];
let hoverId = null;
let litId = null;
let focusTarget = null;
let pointer = null;
let pressedAt = null;
const pinned = new Set();

const onWindowBlur = () => {
    windowFocused = false;
};

const onWindowFocus = () => {
    windowFocused = true;
    invalidate();
};

const shownBanners = computed(() => {
    const used = new Set(props.pulls.map((pull) => pull.bannerId));

    return props.banners.filter((banner) => used.has(banner.id) && !banner.oneTime);
});

const bannerById = computed(() => new Map(shownBanners.value.map((banner) => [banner.id, banner])));
const bannerKey = computed(() => shownBanners.value.map((banner) => banner.id).join('-'));
const shownPulls = computed(() => props.pulls.filter((pull) => bannerById.value.has(pull.bannerId)));
const ruleOf = (pull) => bannerById.value.get(pull.bannerId)?.rule ?? null;

const models = computed(() =>
    galaxyYears(shownPulls.value, {
        ruleOf,
        periods: props.periods.list,
        periodKind: props.periods.kind,
        allPulls: props.allPulls,
        isCharacter: game.value.isCharacter,
        isStandard: game.value.isStandard,
        copySymbol: game.value.characterSymbol,
        seed: bannerKey.value,
    }),
);

const model = computed(
    () => models.value.find((item) => item.year === selectedYear.value) ?? models.value.at(-1) ?? null,
);

const {
    camera,
    zoomed,
    dragging,
    setView,
    step: stepCamera,
    reset: resetCamera,
    zoomBy,
    zoomHome,
    focusOn,
    startDrag,
    dragTo,
    endDrag,
    wheel,
    zoomAt,
    moving,
} = useGalaxyCamera({ count: () => model.value?.count, onChange: invalidate });

const TRAIT_ICONS = {
    binary: IconInfinity,
    nova: IconFlare,
    core: IconFocusCentered,
    nebula: IconCloud,
    storm: IconBolt,
    cons: IconTopologyStar,
    aurora: IconRipple,
    comet: IconComet,
};

const traits = computed(() => {
    const guide = traitGuide({
        top: game.value.topName,
        periodKind: props.periods.kind,
        copySymbol: game.value.characterSymbol,
        rules: shownBanners.value.map((banner) => banner.rule),
    });

    return Object.fromEntries(Object.entries(guide).map(([key, trait]) => [key, { ...trait, icon: TRAIT_ICONS[key] }]));
});

const earned = computed(() => GALAXY_TRAITS.filter((key) => model.value?.traits[key]));

const luck = computed(() => {
    const title = luckRank(model.value?.pct);

    if (!title) return null;

    return { title, detail: shownBanners.value.length === 1 ? `avg pity ${model.value.avg.toFixed(1)}` : null };
});

const resetView = () => {
    hoverId = null;
    tip.value = null;
    litId = null;
    pinned.clear();
    resetCamera();
};

const resetZoom = () => {
    litId = null;
    zoomHome();
};

const focusPull = (focus) => {
    const pull = focus?.pullId
        ? shownPulls.value.find((item) => item.id === focus.pullId)
        : focus?.period != null
          ? shownPulls.value.find((item) => item.period === focus.period)
          : null;

    if (!pull) return;

    focusTarget = focus.pullId ? pull.id : null;
    selectedYear.value = yearOf(pull.time);
    invalidate();
};

const applyFocus = (current) => {
    const entry = current.entries.find((item) => item.pull.id === focusTarget);

    focusTarget = null;

    if (!entry) return;

    omega = 0;
    litId = entry.pull.id;
    focusOn(current, entry.j, phi);
};

const selectYear = (year) => {
    selectedYear.value = year;
    resetView();
    redraw();
};

const ACCELERATION_HINT = platform.desktop
    ? 'Hardware acceleration is off, so the galaxy can feel laggy while it moves. It runs much smoother with it on (Settings → Hardware Acceleration).'
    : "Your browser's hardware acceleration seems to be off, so the galaxy can feel laggy while it moves. It runs much smoother with it on in your browser settings.";

const togglePlay = async () => {
    if (playing.value) {
        setAnimation(false);

        return;
    }

    if (accelerated.value || (await confirm(ACCELERATION_HINT, { confirmText: 'Play anyway', cancelText: 'Cancel' })))
        setAnimation(true);
};

const KIND_COLORS = {
    won: '--kind-won',
    lost: '--kind-lost',
    guaranteed: '--kind-guaranteed',
    featured: '--kind-featured',
    other: '--kind-other',
};

const GALAXY_COLORS = {
    nebula1: '--galaxy-nebula-1',
    nebula2: '--galaxy-nebula-2',
    nebula3: '--galaxy-nebula-3',
    nebula4: '--galaxy-nebula-4',
    nebula5: '--galaxy-nebula-5',
    nebula6: '--galaxy-nebula-6',
    dust: '--galaxy-dust',
    glow: '--galaxy-glow',
    mid: '--galaxy-mid',
};

const readTheme = () => {
    const colors = themeColors(root.value, GALAXY_COLORS);

    theme = {
        kinds: themeColors(root.value, KIND_COLORS),
        galaxy: galaxyPalette({
            nebula: [1, 2, 3, 4, 5, 6].map((n) => colors[`nebula${n}`]),
            dust: colors.dust,
            glow: colors.glow,
            mid: colors.mid,
        }),
    };
};

const surfaces = new WeakMap();

const surface = (element) => {
    const width = element.clientWidth;
    const height = element.clientHeight;
    const dpr = surfaceDpr();

    if (!width || !height) return null;

    let current = surfaces.get(element);

    if (!current || current.width !== width || current.height !== height || current.dpr !== dpr) {
        current = surfaceFor(element);
        surfaces.set(element, current);
        drawnStill.delete(element);
        if (element === canvas.value) dirty = true;
    }

    return current;
};

const frameFor = (time, angle, big) => ({
    time,
    phi: angle,
    big,
    still: !big || !playing.value,
    camera: big ? camera : null,
    theme,
    hover: big ? (hoverId ?? litId) : null,
    pinned: big ? pinned : null,
    pointer: big && Boolean(pointer),
    ruleOf,
    image: (entry) => icons.get(game.value.iconFor(entry.pull)),
    labels: {
        banner: shownBanners.value.map((banner) => banner.label).join(' or '),
        period: props.periods.kind,
        symbol: game.value.characterSymbol,
    },
});

const updateHover = () => {
    const hit = pointer && !dragging.value ? pickHit(hits, pointer.x, pointer.y) : null;

    const hovered = hit?.star ? hit.entry.pull.id : null;

    if (hovered !== hoverId) invalidate();

    hoverId = hovered;

    const current = tip.value;

    if (!hit) {
        if (current) tip.value = null;
        return;
    }

    if (current?.key !== hit.key || current.x !== pointer.clientX || current.y !== pointer.clientY) {
        tip.value = { key: hit.key, hit, x: pointer.clientX, y: pointer.clientY };
    }
};

const drawShelf = () => {
    const canvases = shelf.value?.canvases;

    if (!canvases) return;

    for (const item of models.value) {
        const element = canvases.get(item.year);

        if (!element || drawnStill.has(element) || !shelfShown.has(element)) continue;

        const thumb = surface(element);

        if (!thumb) continue;

        drawGalaxy(thumb, item, frameFor(0, item.year, false));
        drawnStill.add(element);
    }
};

const needsFrame = () =>
    Boolean(canvas.value && model.value) &&
    onScreen &&
    clipProgress.value === null &&
    (dirty || moving() || focusTarget !== null || (playing.value && windowFocused));

const tick = (now) => {
    frameId = 0;

    if (!theme) return;

    const real = now / 1000;
    const dt = lastTime ? Math.min(0.05, real - lastTime) : 0;
    const current = model.value;
    const big = canvas.value && current ? surface(canvas.value) : null;

    lastTime = real;

    if (playing.value && windowFocused) animTime += dt;

    const interacting = dirty || moving() || focusTarget;
    const spinDue = playing.value && windowFocused && real - lastDraw >= FRAME_GAP - 0.002;

    if (big && onScreen && clipProgress.value === null && (interacting || spinDue)) {
        let target = SPIN;
        const step = lastDraw ? Math.min(0.1, real - lastDraw) : dt;

        dirty = false;
        lastDraw = real;
        setView(big);

        if (focusTarget) applyFocus(current);

        stepCamera();

        if (!playing.value || hoverId || litId) {
            target = 0;
        } else if (pointer && !zoomed.value) {
            const dx = (pointer.x / big.width - 0.5) * 2;

            if (Math.abs(dx) > 0.4) target += Math.sign(dx) * ((Math.abs(dx) - 0.4) / 0.6) ** 2 * 0.9;
        }

        if (windowFocused || !playing.value) {
            omega = playing.value ? omega + (target - omega) * (1 - 0.94 ** (step * 60)) : 0;
            phi += omega * step;
        }
        hits = drawGalaxy(big, current, frameFor(animTime, phi, true));
        updateHover();
    }

    drawShelf();

    if (needsFrame()) wake();
};

const local = (event) => {
    const rect = canvas.value.getBoundingClientRect();

    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
};

const onPointerDown = (event) => {
    pressedAt = local(event);

    if (event.button !== 0 || !zoomed.value) return;

    startDrag(local(event));
    canvas.value.setPointerCapture(event.pointerId);
};

const onPointerMove = (event) => {
    const point = local(event);

    if (!pointer) invalidate();

    pointer = { ...point, clientX: event.clientX, clientY: event.clientY };

    if (dragTo(point)) return;

    if (!playing.value && !dirty) updateHover();
};

const onWheel = (event) => {
    if (wheel(local(event), event.deltaY)) event.preventDefault();
};

const onClick = (event) => {
    const point = local(event);

    if (!pressedAt || Math.hypot(point.x - pressedAt.x, point.y - pressedAt.y) > 4) return;

    const hit = pickHit(hits, point.x, point.y);

    if (!hit?.star) return;

    const id = hit.entry.pull.id;

    if (pinned.has(id) || litId === id) {
        pinned.delete(id);
        if (litId === id) litId = null;
    } else {
        pinned.add(id);
    }

    invalidate();
};

const onDoubleClick = (event) => zoomAt(local(event));

const onPointerLeave = () => {
    pointer = null;
    hoverId = null;
    tip.value = null;
    invalidate();
};

const tipInfo = computed(() => {
    const hit = tip.value?.hit;

    if (!hit) return null;
    if (!hit.entry) return hit.info;

    const { pull, k } = hit.entry;

    return {
        pull,
        rows: [
            { label: 'Pull #', value: (k + 1).toLocaleString('en') },
            { label: 'Date', value: pull.time.slice(0, 16) },
            {
                label: props.periods.kind === 'patch' ? 'Patch' : 'Month',
                value: props.periods.list[pull.period]?.label ?? '-',
            },
        ],
        tags: [bannerById.value.get(pull.bannerId)?.label, isNova(model.value, pull) && 'Supernova'],
    };
});

const tipStyle = computed(() => {
    const { x, y } = tip.value;
    const flipX = x > window.innerWidth - 300;
    const flipY = y > window.innerHeight - 220;

    return {
        left: `${x}px`,
        top: `${y}px`,
        transform: `translate(${flipX ? 'calc(-100% - 14px)' : '14px'}, ${flipY ? 'calc(-100% - 12px)' : '14px'})`,
    };
});

const fileName = computed(
    () =>
        `${(game.value.abbr ?? 'pulls').toLowerCase()}_${bannerKey.value || 'banner'}_${model.value?.year ?? ''}_galaxy.png`,
);

const renderExport = () => {
    const surface = surfaceFor(document.createElement('canvas'), {
        width: canvas.value.clientWidth,
        height: canvas.value.clientHeight,
        dpr: window.devicePixelRatio || 1,
    });

    if (model.value && theme) {
        drawGalaxy(surface, model.value, {
            ...frameFor(animTime, phi, true),
            hover: null,
            pinned: null,
            pointer: false,
        });
    }

    return surface.canvas;
};

const { busy, copyImage, saveImage } = useImageExport({ render: renderExport, fileName: () => fileName.value });

const canClip = typeof VideoEncoder === 'function';
const clipProgress = ref(null);
const { createNotification } = useNotification();

const saveClip = async () => {
    const current = model.value;
    const source = canvas.value;

    if (!current || !source || !theme || clipProgress.value !== null) return;

    const startPhi = phi;
    const startTime = animTime;
    const startCamera = { ...camera };

    clipProgress.value = 0;

    try {
        const { CLIP_SECONDS, recordClip } = await import('../../lib/galaxyClip.js');
        const { blob, extension } = await recordClip({
            width: source.clientWidth,
            height: source.clientHeight,
            draw: (surface, progress) => {
                drawGalaxy(surface, current, {
                    ...frameFor(startTime + progress * CLIP_SECONDS, startPhi + progress * Math.PI * 2, true),
                    camera: startCamera,
                    still: false,
                    hover: null,
                    pinned: null,
                    pointer: false,
                });
            },
            onProgress: (progress) => {
                clipProgress.value = progress;
            },
        });
        const name = fileName.value.replace(/\.png$/, `.${extension}`);
        const saved = await platform.pulls.saveVideo({
            fileName: name,
            bytes: new Uint8Array(await blob.arrayBuffer()),
        });

        if (saved) createNotification('success', 'Clip saved!', 1500);
    } catch (err) {
        createNotification('error', `Error: ${err.message}`, 2500);
    } finally {
        clipProgress.value = null;
        invalidate();
    }
};

watch(bannerKey, () => {
    selectedYear.value = null;
    resetView();
});

watch(() => props.focus, focusPull, { immediate: true });

watch(
    () => settings.value.theme,
    () =>
        requestAnimationFrame(() => {
            if (root.value) {
                readTheme();
                redraw();
            }
        }),
    { flush: 'post' },
);

watch([model, models, playing], redraw);

const onVisibility = (entries) => {
    for (const entry of entries) {
        if (entry.target === canvas.value) onScreen = entry.isIntersecting;
        else if (entry.isIntersecting) shelfShown.add(entry.target);
        else shelfShown.delete(entry.target);
    }

    invalidate();
};

const observer = () => (visibility ??= new IntersectionObserver(onVisibility));
const sizer = () => (resizes ??= new ResizeObserver(invalidate));

const observeCanvas = (element, previous) => {
    if (previous) {
        observer().unobserve(previous);
        sizer().unobserve(previous);
    }

    onScreen = true;

    if (element) {
        observer().observe(element);
        sizer().observe(element);
    }

    invalidate();
};

const observeShelf = () => {
    for (const element of shelfWatched) observer().unobserve(element);

    shelfShown.clear();
    shelfWatched = [...(shelf.value?.canvases.values() ?? [])];

    for (const element of shelfWatched) observer().observe(element);
};

watch(canvas, observeCanvas, { flush: 'post' });
watch([shelf, models], observeShelf, { flush: 'post' });

onMounted(() => {
    alive = true;
    readTheme();
    observeCanvas(canvas.value);
    observeShelf();
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
});

onBeforeUnmount(() => {
    alive = false;
    cancelAnimationFrame(frameId);
    frameId = 0;
    visibility?.disconnect();
    resizes?.disconnect();
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('focus', onWindowFocus);
});
</script>
