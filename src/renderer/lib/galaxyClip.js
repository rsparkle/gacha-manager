import {
    BufferTarget,
    CanvasSource,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
    WebMOutputFormat,
    canEncodeVideo,
} from 'mediabunny';

export const CLIP_SECONDS = 9;
const FPS = 30;
const MAX_WIDTH = 1920;

const FORMATS = [
    {
        codec: 'avc',
        extension: 'mp4',
        type: 'video/mp4',
        format: () => new Mp4OutputFormat({ fastStart: 'in-memory' }),
    },
    { codec: 'vp9', extension: 'webm', type: 'video/webm', format: () => new WebMOutputFormat() },
];

const even = (value) => Math.max(2, Math.round(value / 2) * 2);

const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function pickFormat(width, height) {
    for (const format of FORMATS) {
        if (await canEncodeVideo(format.codec, { width, height, quality: QUALITY_HIGH, frameRate: FPS })) {
            return format;
        }
    }

    return null;
}

export async function recordClip({ width, height, draw, onProgress }) {
    const scale = Math.min(2, MAX_WIDTH / width);
    const canvas = document.createElement('canvas');

    canvas.width = even(width * scale);
    canvas.height = even(height * scale);

    const choice = await pickFormat(canvas.width, canvas.height);

    if (!choice) throw new Error('Video recording is not supported here');

    const surface = { canvas, ctx: canvas.getContext('2d'), width, height, dpr: canvas.width / width };
    const output = new Output({ format: choice.format(), target: new BufferTarget() });
    const source = new CanvasSource(canvas, { codec: choice.codec, quality: QUALITY_HIGH, keyFrameInterval: 2 });
    const frames = CLIP_SECONDS * FPS;

    output.addVideoTrack(source, { frameRate: FPS });
    await output.start();

    try {
        for (let frame = 0; frame < frames; frame++) {
            draw(surface, frame / frames);
            await source.add(frame / FPS, 1 / FPS);
            onProgress?.((frame + 1) / frames);

            if (frame % 6 === 5) await nextTick();
        }

        await output.finalize();
    } catch (err) {
        await output.cancel().catch(() => {});
        throw err;
    }

    return { blob: new Blob([output.target.buffer], { type: choice.type }), extension: choice.extension };
}
