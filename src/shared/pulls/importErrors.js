const MESSAGES = {
    unsupported_platform: 'Importing from the game only works on Windows.',
    unsupported_game: 'Importing from the game is not supported for this game yet.',
    log_not_found: "Couldn't find the game's log. Launch the game at least once, then try again.",
    game_path_not_found: "Couldn't find where the game is installed. Launch the game, then try again.",
    cache_not_found: "Couldn't find the game's web cache. Open your history in game, then try again.",
    authkey_expired: 'Your history link expired. Open your history in game again, then try again.',
    no_pulls_found: 'No pulls were found to import.',
    invalid_file: "This file isn't valid JSON.",
    unsupported_file_version: 'Only UIGF v4 files are supported.',
    unsupported_file: "This file can't be imported into this game.",
    uid_required: "This file doesn't include a UID. Set this account's UID first, then import again.",
    profile_not_found: "This backup has no pulls for this account's UID.",
    mixed_uids: 'These files belong to different UIDs. Import one account at a time.',
    cache_desktop_only: 'Importing from the game is only available in the desktop app.',
    url_not_found: "Couldn't find your history link. Open your history in game, then try again.",
};

export function importErrorMessage(err) {
    return MESSAGES[err?.message] ?? err?.message ?? 'Import failed.';
}
