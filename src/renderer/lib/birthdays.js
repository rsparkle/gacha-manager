const BIRTHDAY = /^(\d{2})-(\d{2})$/;

export const characterIconFile = (abbr, id) => `icons/${abbr.toLowerCase()}/characters/${id}.webp`;

export function birthdaysInMonth(itemsByGame, year, month) {
    const lastDay = new Date(year, month + 1, 0).getDate();
    const byDay = {};

    for (const { game, abbr, items } of itemsByGame) {
        for (const [id, item] of Object.entries(items ?? {})) {
            const match = BIRTHDAY.exec(item.birthday ?? '');

            if (!match || Number(match[1]) !== month + 1) continue;

            const day = Math.min(Number(match[2]), lastDay);

            (byDay[day] ??= []).push({
                game,
                id,
                name: item.name,
                icon: item.icon ?? characterIconFile(abbr, id),
            });
        }
    }

    return byDay;
}
