export function sortByGameOrder(items, order, nameOf = (item) => item) {
    if (!Array.isArray(order) || order.length === 0) return items;

    const rank = new Map(order.map((name, index) => [name, index]));
    const rankOf = (item) => rank.get(nameOf(item)) ?? Infinity;

    return items
        .map((item, index) => ({ item, index }))
        .sort((a, b) => rankOf(a.item) - rankOf(b.item) || a.index - b.index)
        .map(({ item }) => item);
}

export function moveInOrder(names, order, name, after) {
    const rest = sortByGameOrder(names, order).filter((other) => other !== name);
    const index = after == null ? 0 : rest.indexOf(after) + 1;

    rest.splice(index, 0, name);

    return rest;
}
