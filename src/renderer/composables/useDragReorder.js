import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const HOLD_MS = 350;
const MOVE_PX = 6;

export function useDragReorder({ items, keyOf, horizontal, onMove }) {
    const listEl = ref(null);
    const drag = ref(null);
    const itemEls = new Map();
    let press = null;
    let suppressClick = false;

    const shownItems = computed(() => {
        if (!drag.value) return items();

        const byKey = new Map(items().map((item) => [keyOf(item), item]));

        return drag.value.order.map((key) => byKey.get(key)).filter(Boolean);
    });

    const setItemEl = (key, el) => (el ? itemEls.set(key, el) : itemEls.delete(key));

    const listNode = () => listEl.value?.$el ?? listEl.value;

    function startDrag() {
        if (!press) return;

        clearTimeout(press.timer);

        try {
            press.el.setPointerCapture(press.id);
        } catch {
            press = null;
            return;
        }

        const order = items().map(keyOf);

        drag.value = { key: press.key, order, initial: order.join('\n') };
    }

    function endPress() {
        if (press) clearTimeout(press.timer);

        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', endPress);

        press = null;
        drag.value = null;
    }

    function onPointerDown(event, item) {
        suppressClick = false;

        if (event.button !== 0 || items().length < 2) return;

        endPress();

        press = { id: event.pointerId, key: keyOf(item), x: event.clientX, y: event.clientY, el: event.currentTarget };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', endPress);

        if (event.pointerType === 'touch') press.timer = setTimeout(startDrag, HOLD_MS);
    }

    function reorder(event) {
        const list = listNode();
        const rect = list.getBoundingClientRect();
        const across = horizontal.value;
        const pos = across ? event.clientX - rect.left + list.scrollLeft : event.clientY - rect.top + list.scrollTop;
        const others = drag.value.order.filter((key) => key !== drag.value.key);
        const index = others.findIndex((key) => {
            const el = itemEls.get(key);

            if (!el) return false;

            return pos < (across ? el.offsetLeft + el.offsetWidth / 2 : el.offsetTop + el.offsetHeight / 2);
        });

        others.splice(index === -1 ? others.length : index, 0, drag.value.key);

        if (others.join('\n') !== drag.value.order.join('\n')) drag.value.order = others;
    }

    function onPointerMove(event) {
        if (!press || event.pointerId !== press.id) return;

        if (event.pointerType !== 'touch' && !(event.buttons & 1)) {
            endPress();
            return;
        }

        if (!drag.value) {
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < MOVE_PX) return;

            if (event.pointerType === 'touch') {
                endPress();
                return;
            }

            startDrag();

            if (!drag.value) return;
        }

        reorder(event);
    }

    function onPointerUp(event) {
        if (!press || event.pointerId !== press.id) return;

        if (drag.value) {
            const { key, order, initial } = drag.value;

            suppressClick = true;

            if (order.join('\n') !== initial) onMove(key, order[order.indexOf(key) - 1] ?? null);
        }

        endPress();
    }

    function consumeClick() {
        const suppressed = suppressClick;

        suppressClick = false;

        return suppressed;
    }

    function onContextMenu(event) {
        if (press) event.preventDefault();
    }

    function blockTouchScroll(event) {
        if (drag.value) event.preventDefault();
    }

    onMounted(() => listNode()?.addEventListener('touchmove', blockTouchScroll, { passive: false }));

    onBeforeUnmount(() => {
        listNode()?.removeEventListener('touchmove', blockTouchScroll);
        endPress();
    });

    return {
        listEl,
        drag,
        shownItems,
        setItemEl,
        onPointerDown,
        onContextMenu,
        consumeClick,
    };
}
