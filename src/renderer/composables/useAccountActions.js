import { useAccounts } from './useAccounts.js';
import { useNotification } from './useNotification.js';
import { useSettings } from './useSettings.js';
import { scheduleGamesWith } from '../../shared/settings.js';

export function useAccountActions({ selectedGame, selectedAccount, selectedGameName, selectedAccountId }) {
    const { gameConfig, insertAccounts, updateAccount } = useAccounts();
    const { createNotification } = useNotification();
    const { settings, saveSettings } = useSettings();

    const run = async (action, successMessage, duration = 1000) => {
        try {
            await action();
            createNotification('success', successMessage, duration);
            return true;
        } catch (err) {
            createNotification('error', `Error: ${err.message}`, 2000);
            return false;
        }
    };

    const defaultServer = (game) => (game.custom ? '' : Object.keys(gameConfig.value?.[game.name]?.servers ?? {})[0]);

    const createAccount = async (gameName, server) => {
        let account = null;

        await run(async () => {
            [account] = await insertAccounts([{ name: gameName, server }]);
        }, 'Account created!');

        if (account) {
            selectedGameName.value = gameName;
            selectedAccountId.value = account.id;
        }

        return account;
    };

    const showOnSchedule = (game) => {
        const shown = scheduleGamesWith(settings.value.scheduleGames, game);

        if (!shown) return;

        settings.value.scheduleGames = shown;
        saveSettings(true);
    };

    const addGame = async (game) => {
        const account = await createAccount(game.name, defaultServer(game));

        if (account) showOnSchedule(game);

        return account;
    };

    const addAccount = () =>
        createAccount(selectedGame.value.name, selectedAccount.value?.server ?? defaultServer(selectedGame.value));

    const saveLabel = (label, accountId) =>
        run(() => updateAccount(selectedGame.value.name, accountId, { label }), 'Account updated!');

    return { run, addGame, addAccount, saveLabel };
}
