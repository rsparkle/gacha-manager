import { ref } from 'vue';
import platform from '#platform';
import { useNotification } from './useNotification.js';
import { canvasBlob, shareCanvas } from '../lib/canvasImage.js';

export function useImageExport({ render, fileName }) {
    const { createNotification } = useNotification();

    const busy = ref(false);

    const run = async (action, success) => {
        busy.value = true;

        try {
            if (await action()) createNotification('success', success, 1500);
        } catch (err) {
            createNotification('error', `Error: ${err.message}`, 2500);
        } finally {
            busy.value = false;
        }
    };

    const copyImage = () =>
        run(async () => {
            await navigator.clipboard.write([
                new ClipboardItem({ 'image/png': Promise.resolve(render()).then(canvasBlob) }),
            ]);

            return true;
        }, 'Image copied!');

    const saveImage = () =>
        run(async () => {
            const name = fileName();
            const canvas = await render();
            const shared = shareCanvas(canvas, name);

            if (shared) return shared;

            const blob = await canvasBlob(canvas);

            return platform.pulls.saveImage({ fileName: name, bytes: new Uint8Array(await blob.arrayBuffer()) });
        }, 'Image saved!');

    return { busy, copyImage, saveImage };
}
