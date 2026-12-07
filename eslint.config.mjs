import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
    { ignores: ['**/.vite/**', '**/.wrangler/**', 'out/**', 'dist/**', 'coverage/**'] },
    js.configs.recommended,
    ...pluginVue.configs['flat/recommended'],
    {
        files: ['src/main/**/*.js'],
        languageOptions: {
            globals: { ...globals.node, MAIN_WINDOW_VITE_DEV_SERVER_URL: 'readonly' },
        },
    },
    {
        files: ['src/renderer/**/*.{js,vue}', 'src/shared/**/*.js'],
        languageOptions: { globals: { ...globals.browser, __APP_VERSION__: 'readonly' } },
    },
    {
        files: ['src/renderer/platform/web/serviceWorker.js', 'push-worker/src/**/*.js'],
        languageOptions: { globals: { ...globals.serviceworker } },
    },
    {
        files: ['push-worker/scripts/**/*.mjs'],
        languageOptions: { globals: { ...globals.node } },
    },
    {
        files: ['forge.config.js'],
        languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    },
    {
        files: ['tests/**/*.js', 'vitest.config.mjs'],
        languageOptions: { globals: { ...globals.node } },
    },
    {
        files: ['vite.*.mjs'],
        languageOptions: { globals: { ...globals.node } },
    },
    prettier,
];
