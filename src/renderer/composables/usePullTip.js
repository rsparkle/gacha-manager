import { onDeactivated, shallowRef } from 'vue';

export function usePullTip(emit) {
    const tip = shallowRef(null);

    const enter = (pull, event) => {
        tip.value = { pull, rect: event.currentTarget.getBoundingClientRect() };
        emit('hover', pull.id);
    };

    const leave = () => {
        if (!tip.value) return;

        tip.value = null;
        emit('hover', null);
    };

    onDeactivated(leave);

    return { tip, enter, leave };
}
