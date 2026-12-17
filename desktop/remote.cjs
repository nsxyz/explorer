// Native transport for public GLB assets; never expose a general filesystem or IPC fetch.
function modelSource(value) {
    if (typeof value !== 'string' || value.length > 8192) throw Error('Invalid model URL');
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !url.pathname.toLowerCase().endsWith('.glb')) throw Error('Expected an HTTP(S) GLB URL without credentials');
    return url.href;
}
function textureSource(value) {
    if (typeof value !== 'string' || value.length > 8192) throw Error('Invalid texture URL');
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !/\.(png|jpe?g|webp)$/i.test(url.pathname)) throw Error('Expected an HTTP(S) image URL without credentials');
    return url.href;
}
async function fetchTexture(fetch, source, signal) {
    const url = textureSource(source);
    const ext = new URL(url).pathname.split('.').pop().toLowerCase();
    return fetchAsset(fetch, url, signal, 32 * 1024 * 1024, ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`);
}
async function fetchModel(fetch, source, signal) {
    return fetchAsset(fetch, modelSource(source), signal, 512 * 1024 * 1024, 'model/gltf-binary');
}
async function fetchAsset(fetch, source, signal, limit, contentType) {
    const response = await fetch(source, { credentials: 'omit', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]) });
    if (!response.ok || !response.body) throw Error(`Model server returned ${response.status}`);
    if (Number(response.headers.get('content-length')) > limit) { await response.body.cancel(); throw Error('Asset download exceeds transfer limit'); }
    const reader = response.body.getReader(); let bytes = 0;
    return new Response(new ReadableStream({
        async pull(controller) {
            try { const chunk = await reader.read(); if (chunk.done) { controller.close(); return; } bytes += chunk.value.byteLength; if (bytes > limit) { await reader.cancel(); throw Error('Asset download exceeds transfer limit'); } controller.enqueue(chunk.value); }
            catch (error) { controller.error(error); }
        },
        cancel(reason) { return reader.cancel(reason); }
    }), { headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' } });
}
module.exports = { modelSource, fetchModel, textureSource, fetchTexture };
