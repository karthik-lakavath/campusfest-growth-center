// Vercel serverless function: keeps GEMINI_API_KEY on the server.
// The browser runs the tool loop against its own data; this relays one model call,
// retrying busy errors (503/429/5xx) and falling back across Flash models.
const FALLBACKS = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
const BUSY = (status, msg) => [429, 500, 502, 503, 504].includes(status) || /overload|high demand|unavailable|try again later|resource.?exhausted/i.test(msg || '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resetSignatures = (contents, mode) => (contents || []).forEach((c) => (c.parts || []).forEach((p) => { if (p.thoughtSignature) { if (mode === 'drop') delete p.thoughtSignature; else p.thoughtSignature = 'skip_thought_signature_validator'; } }));

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, configured: !!process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || FALLBACKS[0] });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { return res.status(400).json({ error: 'Invalid JSON' }); } }
  const payload = body && body.payload;
  if (!payload || !Array.isArray(payload.contents)) return res.status(400).json({ error: 'payload.contents required' });
  if (JSON.stringify(payload).length > 900000) return res.status(413).json({ error: 'Conversation too long — clear the chat' });
  const preferred = typeof body.model === 'string' && /^[\w.-]{3,60}$/.test(body.model) ? body.model : null;
  const models = [preferred, process.env.GEMINI_MODEL, ...FALLBACKS].filter((m, i, a) => m && a.indexOf(m) === i);
  const started = Date.now(); let last = null;
  for (const m of models) {
    if (preferred && m !== preferred) resetSignatures(payload.contents, 'bypass');
    let dropped = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() - started > 22000) break; // stay inside the function time limit
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload)
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok) { j._model = m; return res.status(200).json(j); }
        last = { status: r.status, message: (j.error && j.error.message) || 'HTTP ' + r.status };
        if (r.status === 404) break; // unknown model → next
        if (r.status === 400 && /signature/i.test(last.message) && !dropped) { resetSignatures(payload.contents, 'drop'); dropped = true; attempt--; continue; }
        if (!BUSY(r.status, last.message)) return res.status(r.status).json({ error: { message: last.message } });
        await sleep(attempt === 0 ? 1200 : 200);
      } catch (e) { last = { status: 503, message: e.message }; await sleep(800); }
    }
  }
  return res.status(503).json({ error: { message: `Gemini is overloaded right now (${last ? last.message : 'no response'}). Tried: ${models.join(', ')}.` } });
};
