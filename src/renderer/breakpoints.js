export const BREAKPOINTS = {
    small: '(max-width: 480px)',
    mobile: '(max-width: 640px)',
    narrow: '(max-width: 1100px)',
    short: '(max-height: 530px)',
};

export const customMedia = (breakpoints = BREAKPOINTS) => ({
    postcssPlugin: 'custom-media',
    AtRule: {
        media(atRule) {
            atRule.params = atRule.params.replace(/\(--([\w-]+)\)/g, (match, name) => breakpoints[name] ?? match);
        },
    },
});
