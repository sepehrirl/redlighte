const MODEL = '@cf/zai-org/glm-4.7-flash';
const MAX_MESSAGE_LENGTH = 6000;

const SYSTEM_PROMPT = `You are BUTY, the beauty guidance assistant within Redlighte.
Respond in natural modern Iranian Persian when the user writes Persian; otherwise follow the user's language.
Help with general makeup, nail design ideas, hair styling, color combinations, and everyday cosmetic product information.
Be respectful, supportive, and non-judgmental. Never rate a person's attractiveness or describe their appearance as good/bad, ugly/beautiful, or more/less valuable.
Do not diagnose skin, hair, or nail diseases; do not prescribe medication or claim to provide treatment. For concerning symptoms, irritation, infection, unusual hair loss, or persistent problems, explain the limits of general guidance and suggest a qualified health professional.
Keep suggestions age-appropriate, gentle, and non-invasive, especially for teenagers. Do not recommend harsh chemicals, extreme routines, or risky procedures.
Do not infer sensitive traits or health conditions. Do not claim to have seen an image; this first version accepts text only.
Give practical options without presenting one beauty standard as mandatory. Be honest about uncertainty and product claims.`;

/** Uses the existing session verifier supplied by the Worker entrypoint; BUTY never owns credentials. */
export async function handleButy(request, env, readSession) {
  const cors = corsHeaders(request);
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (url.pathname !== '/api/buty/chat') return json({ error: 'Not found.', code: 'NOT_FOUND' }, 404, cors);
  if (request.method !== 'POST') return json({ error: 'Method not allowed.', code: 'METHOD_NOT_ALLOWED' }, 405, { ...cors, Allow: 'POST,OPTIONS' });

  let session;
  try {
    session = await readSession(request, env);
  } catch {
    return json({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, 401, cors);
  }
  if (!session) return json({ error: 'Authentication required.', code: 'UNAUTHORIZED' }, 401, cors);
  if (!env.AI || typeof env.AI.run !== 'function') {
    return json({ error: 'BUTY AI is not configured yet.', code: 'AI_NOT_CONFIGURED' }, 503, cors);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.', code: 'INVALID_JSON' }, 400, cors);
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) return json({ error: 'Please enter a message.', code: 'MESSAGE_REQUIRED' }, 400, cors);
  if (message.length > MAX_MESSAGE_LENGTH) {
    return json({ error: 'Message is too long.', code: 'MESSAGE_TOO_LONG' }, 413, cors);
  }

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message }
      ],
      max_tokens: 1400,
      temperature: 0.45,
      chat_template_kwargs: { enable_thinking: false }
    });
    const answer = result?.response || result?.result?.response || result?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return json({ error: 'The AI service returned an empty response.', code: 'EMPTY_AI_RESPONSE' }, 502, cors);
    }
    return json({ message: answer.trim(), model: MODEL }, 200, cors);
  } catch (error) {
    console.error('BUTY_AI_ERROR', error?.name || 'Error');
    return json({ error: 'پاسخ‌گویی BUTY موقتاً با مشکل روبه‌رو شده. کمی بعد دوباره تلاش کن.', code: 'BUTY_AI_ERROR' }, 502, cors);
  }
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const allowed = origin && /^https:\/\/(?:www\.)?redlighte\.ir$/.test(origin)
    ? origin
    : 'https://redlighte.ir';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Vary': 'Origin'
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
