import { computed, ref, watch } from 'vue';
import { clamp } from '../../shared/pulls/format.js';

const MIN_PINCH_GAP = 24;

export function useChartZoom(source, minSpan, { pinch = false, home = () => 0 } = {}) {
    const frame = ref(null);
    const start = ref(0);
    const end = ref(1);
    const dragging = ref(false);
    const zoomed = computed(() => end.value - start.value < 0.999);
    const touches = new Map();
    let drag = null;
    let squeeze = null;

    const floor = () => clamp(minSpan(), 0, 1);

    const set = (from, span) => {
        const width = clamp(span, floor(), 1);
        const left = clamp(from, 0, 1 - width);

        start.value = left;
        end.value = left + width;
    };

    const reset = () => set(0, 1);

    const goHome = () => {
        const from = clamp(home(), 0, 1);

        set(from, 1 - from);
    };

    goHome();
    watch(source, goHome);

    const progress = computed(() => {
        const min = floor();

        return min >= 1 ? 0 : clamp(Math.log(end.value - start.value) / Math.log(min), 0, 1);
    });

    const place = (percent) => ((percent / 100 - start.value) / (end.value - start.value)) * 100;

    const track = computed(() => ({
        width: `${100 / (end.value - start.value)}%`,
        transform: `translateX(${-start.value * 100}%)`,
    }));

    const fractionAt = (clientX) => {
        const rect = frame.value.getBoundingClientRect();

        return clamp((clientX - rect.left) / rect.width, 0, 1);
    };

    const spread = () => {
        const [a, b] = [...touches.values()];

        return { gap: Math.max(MIN_PINCH_GAP, Math.abs(a - b)), at: fractionAt((a + b) / 2) };
    };

    const startPinch = () => {
        const { gap, at } = spread();
        const span = end.value - start.value;

        squeeze = { gap, span, point: start.value + at * span };
        drag = null;
        dragging.value = false;
    };

    const movePinch = () => {
        const { gap, at } = spread();
        const next = clamp((squeeze.span * squeeze.gap) / gap, floor(), 1);

        set(squeeze.point - at * next, next);
    };

    const onWheel = (event) => {
        if (!frame.value || floor() >= 1 || (!zoomed.value && event.deltaY > 0)) return;

        event.preventDefault();

        const at = fractionAt(event.clientX);
        const span = end.value - start.value;
        const next = clamp(span * Math.exp(event.deltaY * 0.0018), floor(), 1);

        set(start.value + at * span - at * next, next);
    };

    const onPointerDown = (event) => {
        if (pinch && event.pointerType === 'touch' && floor() < 1) {
            touches.set(event.pointerId, event.clientX);
            frame.value.setPointerCapture(event.pointerId);

            if (touches.size === 2) startPinch();
            if (touches.size > 1) return;
        }

        if (event.button !== 0 || !zoomed.value) return;

        drag = { x: event.clientX, start: start.value };
        dragging.value = true;
        frame.value.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event) => {
        if (touches.has(event.pointerId)) touches.set(event.pointerId, event.clientX);

        if (squeeze) {
            if (touches.size >= 2) movePinch();
            return;
        }

        if (!drag) return;

        const span = end.value - start.value;

        set(drag.start - ((event.clientX - drag.x) / frame.value.clientWidth) * span, span);
    };

    const onPointerUp = (event) => {
        touches.delete(event.pointerId);
        if (touches.size < 2) squeeze = null;
        drag = null;
        dragging.value = false;
    };

    const events = {
        wheel: onWheel,
        pointerdown: onPointerDown,
        pointermove: onPointerMove,
        pointerup: onPointerUp,
        pointercancel: onPointerUp,
        dblclick: reset,
    };

    return { frame, start, end, zoomed, dragging, progress, place, track, events, reset, goHome };
}
