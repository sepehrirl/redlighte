export { parseHlsManifest } from './hls.js';
export { createExtractorRegistry, resolveExtractor } from './registry.js';

export const DOWNLOADER_ENGINE_VERSION = '0.1.0';
export const DOWNLOADER_ENGINE_CAPABILITIES = Object.freeze([
  'direct-http',
  'html5-metadata',
  'hls-manifest-inspection',
  'modular-extractors'
]);
