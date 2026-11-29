// Unit test for api/chat.js with a fake Google API: busy → retry → fallback; all busy → clean 503.
const handler = require('../api/chat.js');
process.env.GEMINI_API_KEY = 'k';
const mkRes = () => { const r = { code: 0, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
(async () => {
  let seen = [];
  global.fetch = async (url) => { const m = url.split('/models/')[1].split(':')[0]; seen.push(m);
    if (m === 'gemini-flash-latest') return { ok: false, status: 503, json: async () => ({ error: { message: 'high demand' } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }) }; };
  let res = mkRes(); await handler({ method: 'POST', body: { payload: { contents: [{ role: 'user', parts: [{ text: 'q' }] }] } } }, res);
  console.log('fallback:', res.code, res.body._model, 'calls', seen.join(' > '));
  seen = []; global.fetch = async (url) => { seen.push(url.split('/models/')[1].split(':')[0]); return { ok: false, status: 503, json: async () => ({ error: { message: 'This model is currently experiencing high demand.' } }) }; };
  res = mkRes(); const t = Date.now(); await handler({ method: 'POST', body: { payload: { contents: [] } } }, res);
  console.log('all busy:', res.code, res.body.error.message.slice(0, 60), '| calls', seen.length, '| ms', Date.now() - t);
  global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Invalid argument' } }) });
  res = mkRes(); await handler({ method: 'POST', body: { payload: { contents: [] } } }, res); console.log('real 400 not retried:', res.code);
})();
