const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function detectHardwareAcceleration() {
    try {
        const gl = document.createElement('canvas').getContext('webgl');

        if (!gl) return false;

        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);

        gl.getExtension('WEBGL_lose_context')?.loseContext();

        return !SOFTWARE_RENDERER.test(String(renderer ?? ''));
    } catch {
        return true;
    }
}
