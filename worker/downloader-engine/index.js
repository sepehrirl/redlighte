export { parseHlsManifest, createHlsSegmentStream, selectHlsVariant } from './hls.js';
export { extractHtml5MediaCandidates } from './html5.js';
export { extractYouTubeMediaCandidates } from './youtube.js';
export { extractInstagramMediaCandidates } from './instagram.js';
export { extractRegisteredMedia, listBuiltinExtractors } from './builtins.js';
export { createExtractorRegistry, resolveExtractor } from './registry.js';

export const DOWNLOADER_ENGINE_VERSION = '0.1.0';
export const DOWNLOADER_ENGINE_CAPABILITIES = Object.freeze([
  'direct-http',
  'html5-metadata',
  'html5-source-attributes',
  'hls-manifest-inspection',
  'hls-mpegts-vod-transfer',
  'hls-master-variant-selection',
  'modular-extractors'
]);
