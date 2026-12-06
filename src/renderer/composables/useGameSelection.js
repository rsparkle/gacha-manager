import { computed, ref } from 'vue';
import { useSettings } from './useSettings.js';

export function useGameSelection(games) {
    const { settings, saveSettings } = useSettings();

    const selectedGameName = ref(null);
    const selectedAccountId = ref(null);

    const selectedGame = computed(
        () =>
            games.value.find((g) => g.name === selectedGameName.value) ??
            games.value.find((g) => g.name === settings.value.favoriteGame) ??
            games.value[0] ??
            null,
    );

    const selectedAccount = computed(
        () =>
            selectedGame.value?.accounts.find((a) => a.id === selectedAccountId.value) ??
            selectedGame.value?.accounts[0] ??
            null,
    );

    const selectGame = (game) => {
        selectedGameName.value = game.name;
        selectedAccountId.value = game.accounts[0]?.id ?? null;
    };

    const isFavorite = computed(
        () => Boolean(selectedGame.value) && settings.value.favoriteGame === selectedGame.value.name,
    );

    const toggleFavorite = () => {
        selectedGameName.value = selectedGame.value.name;
        settings.value.favoriteGame = isFavorite.value ? null : selectedGame.value.name;
        saveSettings(true);
    };

    return {
        selectedGameName,
        selectedAccountId,
        selectedGame,
        selectedAccount,
        selectGame,
        isFavorite,
        toggleFavorite,
    };
}
