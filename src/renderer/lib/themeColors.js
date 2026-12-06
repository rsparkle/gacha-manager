export function themeColors(element, variables) {
    const style = getComputedStyle(element);

    return Object.fromEntries(
        Object.entries(variables).map(([name, variable]) => [name, style.getPropertyValue(variable).trim()]),
    );
}
