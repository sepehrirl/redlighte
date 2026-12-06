import { createExtractorRegistry, resolveExtractor } from './registry.js';
import { extractHtml5MediaCandidates } from './html5.js';
import { extractYouTubeMediaCandidates } from './youtube.js';
import { extractInstagramMediaCandidates } from './instagram.js';

const BUILTIN_EXTRACTORS = createExtractorRegistry([
  {
    id: 'instagram',
    hosts: ['instagram.com', 'instagr.am'],
    match: url => ['http:', 'https:'].includes(url.protocol),
    extract: extractInstagramMediaCandidates
  },
  {
    id: 'youtube',
    hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
    match: url => ['http:', 'https:'].includes(url.protocol),
    extract: extractYouTubeMediaCandidates
  },
  {
    id: 'html5-media',
    hosts: ['*'],
    match: url => ['http:', 'https:'].includes(url.protocol),
    extract: extractHtml5MediaCandidates
  }
]);

export function extractRegisteredMedia(html, pageUrl, isSafeUrl) {
  const extractor = resolveExtractor(pageUrl, BUILTIN_EXTRACTORS);
  if (!extractor || typeof extractor.extract !== 'function') return [];
  const media = extractor.extract(html, pageUrl, isSafeUrl);
  if (extractor.id === 'html5-media') return media;
  if (media.some(item => item.downloadable !== false)) return media;
  const fallback = BUILTIN_EXTRACTORS.find(item => item.id === 'html5-media');
  const html5 = fallback ? fallback.extract(html, pageUrl, isSafeUrl) : [];
  return html5.length ? html5 : media;
}

export function listBuiltinExtractors() {
  return BUILTIN_EXTRACTORS.map(({ id, hosts }) => ({ id, hosts: [...hosts] }));
}
