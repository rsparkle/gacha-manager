import { computed, ref } from 'vue';
import platform from '#platform';
import { useSettings } from './useSettings.js';

const accelerated = ref(null);
let checking = null;

function check() {
    checking ??= platform.graphics
        .hardwareAcceleration()
        .then((enabled) => {
            accelerated.value = Boolean(enabled);
        })
        .catch(() => {
            accelerated.value = true;
        });
}

export function useGalaxyMotion() {
    const { settings, saveSettings } = useSettings();

    check();

    const playing = computed(() =>
        accelerated.value === null ? false : (settings.value.galaxyAnimation ?? accelerated.value),
    );

    const setAnimation = (enabled) => {
        if (playing.value === enabled) return;

        settings.value.galaxyAnimation = enabled;
        saveSettings(true);
    };

    return { accelerated, playing, setAnimation };
}
