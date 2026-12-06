function normalizeHost(host) {
  return String(host || '').toLowerCase().replace(/\.$/, '');
}

export function createExtractorRegistry(extractors = []) {
  return extractors
    .filter(item => item && typeof item.id === 'string' && Array.isArray(item.hosts) && typeof item.match === 'function')
    .map(item => ({ ...item, hosts: item.hosts.map(normalizeHost).filter(Boolean) }));
}

export function resolveExtractor(input, registry = []) {
  let url;
  try { url = new URL(input); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
  const host = normalizeHost(url.hostname);
  for (const extractor of registry) {
    const hostMatches = extractor.hosts.some(allowed => allowed === '*' || host === allowed || host.endsWith('.' + allowed));
    if (!hostMatches) continue;
    try {
      if (extractor.match(url)) return extractor;
    } catch {
      // A broken optional extractor must not prevent other extractors from being considered.
    }
  }
  return null;
}
