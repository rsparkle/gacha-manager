import platform from '#platform';

export function canvasBlob(canvas) {
    return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png'),
    );
}

const sharesFiles = () =>
    !platform.desktop && window.matchMedia?.('(pointer: coarse)').matches && typeof navigator.canShare === 'function';

const canvasFile = (canvas, fileName) => {
    const data = atob(canvas.toDataURL('image/png').split(',')[1]);

    return new File([Uint8Array.from(data, (char) => char.charCodeAt(0))], fileName, { type: 'image/png' });
};

export function shareCanvas(canvas, fileName) {
    if (!sharesFiles()) return null;

    const file = canvasFile(canvas, fileName);

    if (!navigator.canShare({ files: [file] })) return null;

    return navigator.share({ files: [file] }).then(
        () => false,
        (err) => {
            if (err?.name === 'AbortError') return false;

            throw err;
        },
    );
}
