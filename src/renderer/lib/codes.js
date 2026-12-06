const cleanCode = (code) => String(code ?? '').replace(/[\p{Cf}\s]/gu, '');

export const activeCodes = (config, now = Date.now()) =>
    (config?.active_codes ?? [])
        .filter((entry) => !entry.deadline || Date.parse(entry.deadline) > now)
        .map((entry) => ({ ...entry, code: cleanCode(entry.code) }))
        .filter((entry) => entry.code);

export const currentCodes = (gameConfig, now = Date.now()) =>
    Object.fromEntries(
        Object.entries(gameConfig ?? {})
            .map(([name, config]) => [name, activeCodes(config, now).map((entry) => entry.code)])
            .filter(([, codes]) => codes.length > 0),
    );

export const accountServers = (accounts) => [...new Set(accounts.map((account) => account.server).filter(Boolean))];

export const isServerMismatch = (entry, servers) =>
    entry.servers?.length > 0 && servers.length > 0 && !servers.some((server) => entry.servers.includes(server));

export const hasUnseenCodes = (gameConfig, seenCodes, games, now = Date.now()) =>
    games.some((game) => {
        const servers = accountServers(game.accounts);

        return activeCodes(gameConfig?.[game.name], now).some(
            (entry) => !isServerMismatch(entry, servers) && !seenCodes?.[game.name]?.includes(entry.code),
        );
    });
