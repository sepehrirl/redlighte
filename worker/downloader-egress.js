const MAX_URL_LENGTH = 2048;
export function isPublicIPv4(value) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0) || (b === 31 && parts[2] === 196) || (b === 52 && parts[2] === 193) || (b === 88 && parts[2] === 99) || (b === 175 && parts[2] === 48) || (b === 51 && parts[2] === 100))) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && parts[2] === 100))) return false;
  if (a === 203 && b === 0 && parts[2] === 113) return false;
  return true;
}
export function isPublicIPv6(value) {
  const input = value.toLowerCase().split('%')[0];
  if (input.includes('.')) {
    const last = input.slice(input.lastIndexOf(':') + 1);
    if (!isPublicIPv4(last)) return false;
  }
  const halves = input.split('::');
  if (halves.length > 2) return false;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  if (groups.length !== 8 || groups.some(group => !/^[0-9a-f]{1,4}$/.test(group))) return false;
  const first = parseInt(groups[0], 16);
  if ((first & 0xe000) !== 0x2000) return false; // Only globally allocated unicast space
  if (groups.every(group => group === '0')) return false;
  if (groups.slice(0, 7).every(group => group === '0') && groups[7] === '1') return false;
  if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) return false;
  if (groups.slice(0, 6).every(group => group === '0')) return false; // IPv4-compatible and unspecified forms
  if (first === 0x2001 && (parseInt(groups[1], 16) <= 0x01ff || parseInt(groups[1], 16) === 0x0db8)) return false; // IETF protocol assignments and documentation
  if (first === 0x2002) return false; // 6to4 embeds IPv4
  if (first === 0x3fff && (parseInt(groups[1], 16) & 0xfff0) === 0) return false; // documentation range
  if (first === 0x0064 && parseInt(groups[1], 16) === 0xff9b) return false; // NAT64 well-known prefix
  if (first === 0x0100 && parseInt(groups[1], 16) === 0) return false; // discard-only prefix
  if (groups.slice(0, 5).every(group => group === '0') && groups[5] === 'ffff') {
    const v4 = [parseInt(groups[6], 16) >> 8, parseInt(groups[6], 16) & 255, parseInt(groups[7], 16) >> 8, parseInt(groups[7], 16) & 255].join('.');
    return isPublicIPv4(v4);
  }
  return true;
}

export function isSafeEgressUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
    if (url.port && !['80', '443'].includes(url.port)) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (/^[0-9.]+$/.test(host) || host.includes(':') || !host.includes('.') || host.endsWith('.')) return false;
    return true;
  } catch { return false; }
}
async function assertPublicDns(host) {
  const query = async type => {
    const endpoint = 'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(host) + '&type=' + type;
    const response = await fetch(endpoint, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error('DNS preflight failed');
    const data = await response.json();
    if (data.Status !== 0) throw new Error('DNS lookup failed');
    return (data.Answer || []).filter(answer => answer.type === (type === 'A' ? 1 : 28)).map(answer => answer.data);
  };
  const [v4, v6] = await Promise.all([query('A'), query('AAAA')]);
  if (!v4.length && !v6.length) throw new Error('No public DNS records');
  if (v4.some(ip => !isPublicIPv4(ip)) || v6.some(ip => !isPublicIPv6(ip))) throw new Error('Private or reserved DNS destination');
}
export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    if (incoming.pathname !== '/fetch' || request.method !== 'POST') return new Response('Not found', { status: 404 });
    let payload;
    try {
      const raw = await request.text();
      if (raw.length > 4096) return new Response('Request too large', { status: 413 });
      payload = JSON.parse(raw);
    } catch { return new Response('Invalid request', { status: 400 }); }
    if (!isSafeEgressUrl(payload?.url) || !['GET', 'HEAD'].includes(payload?.method)) return new Response('Destination rejected', { status: 400 });
    const target = new URL(payload.url);
    try {
      await assertPublicDns(target.hostname);
      const headers = new Headers({ 'User-Agent': 'RedlighteDownloader/1.0' });
      if (typeof payload.accept === 'string' && payload.accept.length <= 256) headers.set('Accept', payload.accept);
      const upstream = await fetch(target.href, { method: payload.method, redirect: 'manual', headers, signal: request.signal || AbortSignal.timeout(15 * 60 * 1000) });
      const responseHeaders = new Headers();
      for (const name of ['content-type', 'content-length', 'content-disposition', 'accept-ranges', 'last-modified', 'etag']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      responseHeaders.set('Cache-Control', 'no-store');
      return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
    } catch {
      return new Response('Safe outbound request failed', { status: 502 });
    }
  }
};
