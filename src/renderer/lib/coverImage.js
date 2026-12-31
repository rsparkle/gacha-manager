let scratch;

function scratchContext(width, height) {
    scratch ??= document.createElement('canvas');

    if (scratch.width < width) scratch.width = width;
    if (scratch.height < height) scratch.height = height;

    const context = scratch.getContext('2d');

    context.globalCompositeOperation = 'copy';

    return context;
}

export function drawCover(canvas, image) {
    const { width, height } = canvas;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const context = canvas.getContext('2d');

    context.globalCompositeOperation = 'copy';

    let factor = 1;

    while (factor * scale < 1) factor *= 2;

    if (factor === 1) {
        context.drawImage(image, sourceX, 0, sourceWidth, sourceHeight, 0, 0, width, height);
        return;
    }

    const steps = scratchContext(width * factor, height * factor);

    steps.drawImage(image, sourceX, 0, sourceWidth, sourceHeight, 0, 0, width * factor, height * factor);

    for (; factor > 2; factor /= 2) {
        const stepWidth = width * factor;
        const stepHeight = height * factor;

        steps.drawImage(scratch, 0, 0, stepWidth, stepHeight, 0, 0, stepWidth / 2, stepHeight / 2);
    }

    context.drawImage(scratch, 0, 0, width * 2, height * 2, 0, 0, width, height);
}
