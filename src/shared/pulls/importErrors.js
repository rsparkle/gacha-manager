const MESSAGES = {
    unsupported_platform: 'Importing from the game only works on Windows',
    unsupported_game: 'Importing from the game is not supported for this game yet',
    log_not_found: "Couldn't find the game's log. Launch the game at least once, then try again.",
    game_path_not_found: "Couldn't find where the game is installed. Launch the game, then try again.",
    cache_not_found: "Couldn't find the game's web cache. Open your history in game, then try again.",
    authkey_expired: 'Your history link expired. Open your history in game again, then try again.',
    no_pulls_found: 'No pulls were found to import',
    invalid_file: "This file couldn't be read",
    unsupported_uigf_version: 'Only UIGF v4 files are supported',
    unsupported_export_version: "This file's export version isn't supported",
    unsupported_file: "This file can't be imported into this game",
    uid_required: "This file doesn't include a UID. Set this account's UID first, then import again.",
    invalid_uid: "These records have an invalid UID, so they can't be imported",
    profile_not_found: "This backup has no pulls for this account's UID",
    mixed_uids: 'These files belong to different UIDs. Import one account at a time.',
    cache_desktop_only: 'Importing from the game is only available in the desktop app',
    request_timeout: "The game's servers took too long to respond. Try again in a moment.",
    url_not_found: "Couldn't find your history link. Open your history in game, then try again.",
    import_cancelled: 'Import cancelled',
    import_running: 'An import is already running. Finish or cancel it first.',
};

const PATTERNS = [
    [/^retcode_-110$/, "The game's servers are rate limiting requests. Wait a minute, then try again."],
    [/^(retcode|http)_/, "The game's servers returned an error. Try again later."],
    [
        /^net::ERR_|^Failed to fetch$|fetch failed/i,
        "Couldn't reach the game's servers. Check your connection, then try again.",
    ],
];

export function importErrorMessage(err) {
    const message = err?.message;

    return (
        MESSAGES[message] ??
        PATTERNS.find(([pattern]) => pattern.test(message ?? ''))?.[1] ??
        message ??
        'Import failed'
    );
}
