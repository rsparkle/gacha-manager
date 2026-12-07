import path from 'node:path';
import { build, defineConfig } from 'vite';
import { projectRoot, rendererConfig } from './vite.renderer.shared.mjs';
import { ASSETS_BASE } from './src/shared/gameData.js';
import { PUSH_URL } from './src/shared/remote.js';

const assetsOrigin = new URL(ASSETS_BASE).origin;
const THEME_COLOR = '#0f0f11';

const shared = rendererConfig({
    platform: 'web/index.js',
    imageSources: [assetsOrigin],
    connectSources: [assetsOrigin, new URL(PUSH_URL).origin],
});

const pwaHead = {
    name: 'pwa-head',
    transformIndexHtml: () => [
        { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icons/apple-touch-icon.png' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'theme-color', content: THEME_COLOR }, injectTo: 'head' },
    ],
};

async function bundleServiceWorker() {
    const result = await build({
        configFile: false,
        root: projectRoot,
        publicDir: false,
        logLevel: 'warn',
        build: {
            write: false,
            emptyOutDir: false,
            lib: {
                entry: path.join(projectRoot, 'src/renderer/platform/web/serviceWorker.js'),
                formats: ['iife'],
                name: 'serviceWorker',
                fileName: () => 'sw.js',
            },
        },
    });

    return [result].flat()[0].output[0].code;
}

const serviceWorker = {
    name: 'service-worker',
    configureServer(server) {
        server.middlewares.use('/sw.js', async (req, res, next) => {
            try {
                res.setHeader('Content-Type', 'text/javascript');
                res.end(await bundleServiceWorker());
            } catch (err) {
                next(err);
            }
        });
    },
    async generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: await bundleServiceWorker() });
    },
};

export default defineConfig({
    ...shared,
    plugins: [...shared.plugins, pwaHead, serviceWorker],
    publicDir: path.join(projectRoot, 'src/renderer/platform/web/public'),
    base: './',
    build: {
        outDir: path.join(projectRoot, 'dist/web'),
        emptyOutDir: true,
    },
});
