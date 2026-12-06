export function savingsFields(adapter) {
    const currency = adapter?.currency;

    if (!currency) return [];

    const tickets = new Set([currency.ticket]);
    const extra = [];

    for (const banner of adapter.banners ?? []) {
        if (!banner.ticket || tickets.has(banner.ticket)) continue;

        tickets.add(banner.ticket);
        extra.push({ id: banner.id, label: banner.ticket });
    }

    return [
        { id: 'currency', label: currency.name },
        { id: 'ticket', label: currency.ticket },
        ...extra,
        ...(currency.paid ? [{ id: 'paid', label: currency.paid.name }] : []),
    ];
}

export const patchOrder = (known, labels) => [...known, ...new Set(labels.filter((label) => !known.includes(label)))];

export function currencyPulls(adapter, currency, paid) {
    const perPull = adapter?.currency?.perPull ?? 0;
    const rate = adapter?.currency?.paid?.rate ?? 0;

    return perPull ? Math.floor(((currency ?? 0) + (paid ?? 0) * rate) / perPull) : 0;
}

export function savingsPulls(adapter, amounts) {
    return savingsFields(adapter).reduce(
        (total, field) => (field.id === 'currency' || field.id === 'paid' ? total : total + (amounts[field.id] ?? 0)),
        currencyPulls(adapter, amounts.currency, amounts.paid),
    );
}
