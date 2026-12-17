import { createSpatialDocument } from '../viewer/model/createSpatialDocument';
self.onmessage = (event: MessageEvent<{
    id: number;
    source: string;
}>) => { const { id, source } = event.data; try {
    const start = performance.now();
    if (source.length > 8 * 1024 * 1024)
        throw Error('Source exceeds 8 MiB');
    const document = createSpatialDocument(source);
    self.postMessage({ id, document, ms: performance.now() - start });
}
catch (error) {
    self.postMessage({ id, error: String(error) });
} };
