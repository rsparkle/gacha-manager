import { ref } from 'vue';
import { focusCamera, galaxyFrame, panLimit, zoomLimit } from '../lib/galaxyRenderer.js';
import { clamp } from '../../shared/pulls/format.js';

const HOME = { scale: 1, ox: 0, oy: 0 };
const EASE = 0.2;
const WHEEL_SPEED = 0.0018;
const DOUBLE_CLICK_ZOOM = 2.5;

export function useGalaxyCamera({ count, onChange }) {
    const camera = { ...HOME };
    const zoomed = ref(false);
    const dragging = ref(false);
    let view = null;
    let flight = null;
    let drag = null;

    const set = (next) => {
        if (next.scale !== camera.scale || next.ox !== camera.ox || next.oy !== camera.oy) onChange();

        Object.assign(camera, next);
        zoomed.value = camera.scale > 1.01;
    };

    const limit = ({ scale, ox, oy }) => {
        const total = count();

        if (!view || !total) return { ...HOME };

        const { R } = galaxyFrame(view.width, view.height, true);
        const next = clamp(scale, 1, zoomLimit(total, R));
        const pan = panLimit(view.width, view.height, R, next);

        return { scale: next, ox: clamp(ox, -pan.x, pan.x), oy: clamp(oy, -pan.y, pan.y) };
    };

    const anchored = (scale, { x, y }) => {
        const dx = x - view.width / 2;
        const dy = y - view.height / 2;
        const px = camera.ox + dx / camera.scale;
        const py = camera.oy + dy / camera.scale;
        const next = limit({ scale, ox: 0, oy: 0 });

        return limit({ scale: next.scale, ox: px - dx / next.scale, oy: py - dy / next.scale });
    };

    const flyTo = (target) => {
        flight = target;
        onChange();
    };

    const setView = (surface) => {
        view = surface;
    };

    const step = () => {
        if (flight) {
            const next = {
                scale: camera.scale + (flight.scale - camera.scale) * EASE,
                ox: camera.ox + (flight.ox - camera.ox) * EASE,
                oy: camera.oy + (flight.oy - camera.oy) * EASE,
            };
            const done =
                Math.abs(next.scale - flight.scale) < 0.002 &&
                Math.abs(next.ox - flight.ox) < 0.3 &&
                Math.abs(next.oy - flight.oy) < 0.3;

            set(done ? flight : next);

            if (done) flight = null;
        }

        set(limit(camera));
    };

    const reset = () => {
        flight = null;
        drag = null;
        dragging.value = false;
        set({ ...HOME });
    };

    const zoomBy = (factor) => {
        if (view) flyTo(anchored(camera.scale * factor, { x: view.width / 2, y: view.height / 2 }));
    };

    const zoomHome = () => flyTo({ ...HOME });

    const focusOn = (model, index, phi) => flyTo(limit(focusCamera(view.width, view.height, model, index, phi)));

    const startDrag = (point) => {
        flight = null;
        drag = point;
        dragging.value = true;
    };

    const dragTo = (point) => {
        if (!drag) return false;

        set(
            limit({
                scale: camera.scale,
                ox: camera.ox - (point.x - drag.x) / camera.scale,
                oy: camera.oy - (point.y - drag.y) / camera.scale,
            }),
        );
        drag = point;

        return true;
    };

    const endDrag = () => {
        drag = null;
        dragging.value = false;
    };

    const wheel = (point, deltaY) => {
        if (!view || (!zoomed.value && deltaY > 0)) return false;

        flight = null;
        set(anchored(camera.scale * Math.exp(-deltaY * WHEEL_SPEED), point));

        return true;
    };

    const zoomAt = (point) => {
        if (view) flyTo(anchored(camera.scale * DOUBLE_CLICK_ZOOM, point));
    };

    const moving = () => flight !== null;

    return {
        camera,
        zoomed,
        dragging,
        setView,
        step,
        reset,
        zoomBy,
        zoomHome,
        focusOn,
        startDrag,
        dragTo,
        endDrag,
        wheel,
        zoomAt,
        moving,
    };
}
