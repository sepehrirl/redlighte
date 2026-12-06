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
  if (media.length || extractor.id === 'html5-media') return media;
  const fallback = BUILTIN_EXTRACTORS.find(item => item.id === 'html5-media');
  return fallback ? fallback.extract(html, pageUrl, isSafeUrl) : [];
}

export function listBuiltinExtractors() {
  return BUILTIN_EXTRACTORS.map(({ id, hosts }) => ({ id, hosts: [...hosts] }));
}
