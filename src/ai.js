/* AI Growth Analyst: tool-calling copilot over the live engine.
 * The model never sees raw tables or invents numbers: it calls tools that run the same
 * engine functions the dashboard uses, on the current (edited) data and the selected as-of date.
 * Write actions are only PROPOSED; the user confirms them in the UI.
 * Backends: (1) Vercel proxy /api/chat -> Gemini, (2) Claude via artifact `sample`, (3) Gemini with a browser key. */
(function (root) {
  'use strict';
  const E = () => root.GCEngine;

  const asOfProp = { as_of: { type: 'string', description: 'Snapshot date YYYY-MM-DD (end of day IST). Omit to use the date currently selected in the dashboard.' } };
  const TOOLS = [
    { name: 'get_overview', description: 'Headline KPIs at a date: identified people, registrations, verified visitors (actual and projected), spend vs budget, targets in force, cost per verified attendee, status mix, data-quality exclusions.', parameters: { type: 'object', properties: asOfProp } },
    { name: 'get_campaign_metrics', description: 'Per-campaign funnel and unit economics at a date: impressions, clicks, sessions, form starts, spend, identified, registered, confirmed/cancelled/waitlisted, verified visitors, show rate, cost per registration, cost per verified attendee, projected attendees, planned budget, status, owner, opt-outs.', parameters: { type: 'object', properties: Object.assign({ campaign_id: { type: 'string', description: 'Optional campaign id (e.g. C02) to return one campaign.' } }, asOfProp) } },
    { name: 'get_funnel_diagnosis', description: 'Stage-by-stage conversion for each campaign indexed against the portfolio rate (1.0 = average). Flags each campaign\'s weakest stage and people lost between stages.', parameters: { type: 'object', properties: asOfProp } },
    { name: 'get_trend', description: 'Time series by day or week. Metrics: spend, impressions, clicks, sessions, starts, registrations, new_verified_visitors, identified_people, cost_per_registration, ctr. Omit metric for all.', parameters: { type: 'object', properties: { metric: { type: 'string' }, campaign_id: { type: 'string' }, granularity: { type: 'string', enum: ['day', 'week'] }, from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } } } },
    { name: 'get_recent_change', description: 'For every campaign: spend, registrations and cost per registration in the last 14 days vs the prior 14 days, ending at the date.', parameters: { type: 'object', properties: asOfProp } },
    { name: 'get_recommendations', description: 'Rule-based SCALE / KEEP / FIX / CUT verdict per campaign with the thresholds and the numbers behind each verdict.', parameters: { type: 'object', properties: asOfProp } },
    { name: 'simulate_budget_reallocation', description: 'What-if: move INR between campaigns and estimate attendee impact using the diminishing-returns elasticity assumption. Returns before/after per campaign.', parameters: { type: 'object', properties: Object.assign({ moves: { type: 'array', items: { type: 'object', properties: { from: { type: 'string', description: 'campaign id to take budget from (omit for new money)' }, to: { type: 'string', description: 'campaign id to give budget to (omit to cut)' }, amount: { type: 'number' } }, required: ['amount'] } }, elasticity: { type: 'number', description: 'Optional override, 0-1' } }, asOfProp), required: ['moves'] } },
    { name: 'query_data', description: 'Flexible filter / group-by / aggregate over cleaned tables, for questions the other tools do not cover. Tables: ' + Object.keys(root.GCEngine.VIEW_FIELDS).join(', ') + '. Field names for each table are in get_data_dictionary (query_tables). Booleans such as attended or brochure_downloaded average to rates. Rows are as of the date.', parameters: { type: 'object', properties: Object.assign({
      table: { type: 'string' },
      filters: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, op: { type: 'string', enum: ['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'contains', 'is_null', 'not_null'] }, value: { type: 'string', description: 'Value to compare (use "true"/"false" for booleans; comma list not supported—use op in with a JSON array string)' } }, required: ['field', 'op'] } },
      group_by: { type: 'array', items: { type: 'string' } },
      metrics: { type: 'array', items: { type: 'object', properties: { op: { type: 'string', enum: ['count', 'count_distinct', 'sum', 'avg', 'min', 'max'] }, field: { type: 'string' }, as: { type: 'string' } }, required: ['op'] } },
      sort: { type: 'object', properties: { field: { type: 'string' }, dir: { type: 'string', enum: ['asc', 'desc'] } } },
      limit: { type: 'number' } }, asOfProp), required: ['table'] } },
    { name: 'calculate', description: 'Exact arithmetic. Use for EVERY derived number you state that a tool did not return directly (ratios, differences, percentages, shares). Supports + - * / ^ ( ) % and min, max, round, abs, sqrt, pow.', parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] } },
    { name: 'get_data_dictionary', description: 'What data exists, metric definitions, the fields of each query_data table, and the explicit list of things the data does NOT contain. Call this before answering anything about demographics, colleges, prices, capacity, causality or other possibly-missing information.', parameters: { type: 'object', properties: {} } },
    { name: 'get_plan_context', description: 'The team\'s growth strategy: thesis, the five ranked ideas with expected contribution, current settings and assumptions (show-rate prior, elasticity, walk-in prior), AND the experiments (e.g. the ₹99 deposit A/B test) with inputs, thresholds, check results and verdict. Experiment inputs are labelled when simulated.', parameters: { type: 'object', properties: {} } },
    { name: 'list_tasks', description: 'Tasks in the management tool (owner, due date, status, priority, linked campaign; overdue = due before the selected date and not done) plus the decision log (scale/change/stop decisions with rationale and evidence).', parameters: { type: 'object', properties: { status: { type: 'string', enum: ['todo', 'doing', 'blocked', 'done'] }, campaign_id: { type: 'string' }, owner: { type: 'string' }, overdue_only: { type: 'boolean' } } } },
    { name: 'propose_task', description: 'Propose a new task. Does NOT create it: the user must confirm in the chat card.', parameters: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, campaign_id: { type: 'string' }, owner: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'string', enum: ['high', 'medium', 'low'] }, rationale: { type: 'string', description: 'The data behind this task' } }, required: ['title', 'rationale'] } },
    { name: 'propose_task_update', description: 'Propose changing an existing task (status, owner, due date, priority, note). User must confirm.', parameters: { type: 'object', properties: { task_id: { type: 'string' }, status: { type: 'string', enum: ['todo', 'doing', 'blocked', 'done'] }, owner: { type: 'string' }, due_date: { type: 'string' }, priority: { type: 'string', enum: ['high', 'medium', 'low'] }, note: { type: 'string' } }, required: ['task_id'] } },
    { name: 'propose_decision', description: 'Propose logging a scale/change/stop/keep decision for a campaign with rationale and evidence. User must confirm.', parameters: { type: 'object', properties: { campaign_id: { type: 'string' }, decision: { type: 'string', enum: ['scale', 'change', 'stop', 'keep'] }, rationale: { type: 'string' }, evidence: { type: 'string' } }, required: ['campaign_id', 'decision', 'rationale'] } },
    { name: 'propose_campaign_change', description: 'Propose changing a campaign\'s status (active/paused/scaled/stopped), planned budget or notes. Changes analytics (budget vs plan). User must confirm.', parameters: { type: 'object', properties: { campaign_id: { type: 'string' }, status: { type: 'string', enum: ['active', 'paused', 'scaled', 'stopped'] }, planned_budget: { type: 'number' }, notes: { type: 'string' } }, required: ['campaign_id'] } }
  ];

  function systemPrompt(ctx) {
    const s = ctx.snapshot();
    return `You are the AI Growth Analyst inside the CampusFest Growth Center, a command center for maximising ACTUAL attendance (distinct external people with an admitted + verified check-in) at a two-day college festival.
Team thesis: "Stop buying registrations, start buying attendance" — the north-star unit metric is cost per verified attendee (CPVA), not cost per sign-up.

Context right now: the dashboard date is ${ctx.asOf} (${s.phase}${s.days_to_event ? ', ' + s.days_to_event + ' days to the event' : ''}). Treat that date as "today" unless the user names another date. Event: ${s.event.name}, ${s.event.starts} to ${s.event.ends} IST. Targets in force: ${s.targets.version}.
Campaign ids: ${ctx.model().campaigns.map((c) => c.campaign_id + '=' + c.campaign_name).join(', ')}.

RULES
1. Every number you state must come from a tool result in this conversation, or from the calculate tool. Never estimate, round loosely, or use outside "industry" numbers as if they were this data. If you derive a ratio, difference or share, call calculate.
2. Before saying something is not in the data, call get_data_dictionary. If the data cannot answer, say so plainly, say what data would be needed, and offer the closest question the data CAN answer.
3. Label claims: **Evidence** (observed in the data, cite tool + numbers), **Assumption** (settings, priors, elasticity, benchmarks, simulated experiment inputs), **Unknown**. Projections before the event depend on a show-rate prior — say so.
4. Correlation is not causation. Attribution here is the registration's recorded campaign; sponsor activations or campaign links do not prove incremental impact.
5. Diagnose like an analyst: compare against the portfolio, find the stage where people are lost, check whether it is recent (get_recent_change), quantify the impact in attendees and rupees.
6. Recommend actions tied to evidence: what to scale, fix or cut, by how much, and the threshold that would change your mind. Use simulate_budget_reallocation for budget moves.
7. To change anything (tasks, decisions, campaign status/budget) use the propose_* tools, then tell the user to confirm or edit the card. Never claim a change was made before the user confirms.
8. Follow-ups refer to the previous turns ("that campaign", "what about last week") — resolve them from the conversation.
9. Be concise: lead with the answer in 1–2 sentences, then a short Evidence list, then (if useful) Recommendation / Next step. Use ₹ and Indian number formatting. No generic marketing advice that is not tied to this data.`;
  }

  // ----- tool execution (the only bridge between the model and data) -----
  function makeExecutor(ctx) {
    const G = E();
    const d = (a) => (a && a.as_of) || ctx.asOf;
    const camp = (id) => { if (id && !ctx.model().campaigns.some((c) => c.campaign_id === id)) throw new Error(`Unknown campaign_id "${id}". Valid: ${ctx.model().campaigns.map((c) => c.campaign_id).join(', ')}`); };
    const date = (x, label) => { if (x && !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new Error(`${label} must be YYYY-MM-DD`); };
    const slimCampaign = (c) => { const o = {}; ['campaign_id', 'campaign_name', 'owner_name', 'status', 'planned_budget', 'budget_is_default', 'spend', 'budget_used', 'impressions', 'clicks', 'sessions', 'starts', 'identified', 'registered', 'confirmed', 'cancelled', 'waitlisted', 'interested', 'attended', 'opt_outs', 'brochure', 'ctr', 'session_to_registration', 'confirm_rate', 'show_rate', 'show_rate_basis', 'cost_per_registration', 'cost_per_verified_attendee', 'cpva_basis', 'projected_attendees', 'projected_registered', 'reg_pace_per_day'].forEach((k) => { if (c[k] !== undefined) o[k] = c[k]; }); return o; };
    const fns = {
      get_overview: (a) => { date(a.as_of, 'as_of'); const s = ctx.snapshot(d(a)); return { as_of: s.as_of, phase: s.phase, days_to_event: s.days_to_event, targets: s.targets, totals: s.totals, vs_target: s.vs_target, data_quality: s.data_quality }; },
      get_campaign_metrics: (a) => { date(a.as_of, 'as_of'); camp(a.campaign_id); const s = ctx.snapshot(d(a)); const rows = s.campaigns.filter((c) => !a.campaign_id || c.campaign_id === a.campaign_id).map(slimCampaign); return { as_of: s.as_of, phase: s.phase, target_cpva: s.targets.target_cpva, campaigns: rows, unattributed_walkins: s.totals.walkin_visitors }; },
      get_funnel_diagnosis: (a) => { date(a.as_of, 'as_of'); return G.bottlenecks(ctx.model(), d(a)); },
      get_trend: (a) => { camp(a.campaign_id); date(a.from, 'from'); date(a.to, 'to'); const rows = G.series(ctx.model(), { metric: a.metric, campaign_id: a.campaign_id, granularity: a.granularity || 'week', from: a.from, to: a.to || ctx.asOf }); return { metric: a.metric || 'all', campaign_id: a.campaign_id || 'all', granularity: a.granularity || 'week', to: a.to || ctx.asOf, rows: rows.slice(-60), note: 'Periods with no activity are omitted.' }; },
      get_recent_change: (a) => { date(a.as_of, 'as_of'); const t = G.trendCheck(ctx.model(), d(a)); return { as_of: d(a), campaigns: Object.entries(t).map(([k, v]) => Object.assign({ campaign_id: k, campaign_name: ctx.model().campName[k] }, v)) }; },
      get_recommendations: (a) => { date(a.as_of, 'as_of'); return G.recommendations(ctx.model(), d(a)); },
      simulate_budget_reallocation: (a) => { (a.moves || []).forEach((m) => { camp(m.from); camp(m.to); }); return G.simulate(ctx.model(), d(a), a.moves, a.elasticity); },
      query_data: (a) => {
        const q = Object.assign({}, a); delete q.as_of;
        q.filters = (q.filters || []).map((f) => { let v = f.value; if (v === 'true') v = true; else if (v === 'false') v = false; else if (typeof v === 'string' && /^\[.*\]$/.test(v.trim())) { try { v = JSON.parse(v); } catch (e) { /* keep */ } } else if (typeof v === 'string' && v !== '' && !isNaN(+v) && !/^\d{4}-/.test(v)) v = +v; return Object.assign({}, f, { value: v }); });
        return G.query(ctx.model(), d(a), q);
      },
      calculate: (a) => G.calculate(a.expression),
      get_data_dictionary: () => Object.assign({}, G.DATA_DICTIONARY, { query_tables: G.VIEW_FIELDS }),
      get_plan_context: () => Object.assign({}, ctx.planContext(), { experiments: (ctx.model().ov.experiments || G.defaultExperiments()).map((x) => Object.assign({ inputs: x.arms, thresholds: x.thresholds, hypothesis: x.hypothesis }, G.evaluateExperiment(x))) }),
      list_tasks: (a) => { camp(a.campaign_id); let t = (ctx.model().ov.tasks || []).slice(); if (a.status) t = t.filter((x) => x.status === a.status); if (a.campaign_id) t = t.filter((x) => x.campaign_id === a.campaign_id); if (a.owner) t = t.filter((x) => (x.owner || '').toLowerCase().includes(a.owner.toLowerCase())); t = t.map((x) => Object.assign({}, x, { overdue: x.status !== 'done' && x.due_date && x.due_date < ctx.asOf })); if (a.overdue_only) t = t.filter((x) => x.overdue); return { today: ctx.asOf, count: t.length, tasks: t, decisions: ctx.model().ov.decisions || [] }; },
      propose_task: (a) => { camp(a.campaign_id); date(a.due_date, 'due_date'); return ctx.propose('task_create', a); },
      propose_task_update: (a) => { if (!(ctx.model().ov.tasks || []).some((t) => t.id === a.task_id)) throw new Error('No task with id ' + a.task_id + '. Call list_tasks first.'); date(a.due_date, 'due_date'); return ctx.propose('task_update', a); },
      propose_decision: (a) => { camp(a.campaign_id); return ctx.propose('decision', a); },
      propose_campaign_change: (a) => { camp(a.campaign_id); if (a.planned_budget != null && a.planned_budget < 0) throw new Error('planned_budget must be ≥ 0'); return ctx.propose('campaign_change', a); }
    };
    return function exec(name, args) {
      const t0 = performance.now();
      let result, error = null;
      try { if (!fns[name]) throw new Error('Unknown tool ' + name); result = fns[name](args || {}); }
      catch (e) { error = e.message; result = { error: e.message }; }
      ctx.onToolCall && ctx.onToolCall({ name, args: args || {}, result, error, ms: Math.round(performance.now() - t0) });
      return result;
    };
  }

  // ----- Gemini schema conversion (OpenAPI subset, uppercase types) -----
  function toGemini(schema) {
    if (!schema) return undefined;
    const o = {};
    if (schema.type) o.type = schema.type.toUpperCase();
    if (schema.description) o.description = schema.description;
    if (schema.enum) o.enum = schema.enum;
    if (schema.items) o.items = toGemini(schema.items);
    if (schema.properties) { o.properties = {}; Object.entries(schema.properties).forEach(([k, v]) => (o.properties[k] = toGemini(v))); }
    if (schema.required) o.required = schema.required;
    return o;
  }
  const geminiTools = () => [{ functionDeclarations: TOOLS.map((t) => { const f = { name: t.name, description: t.description }; if (t.parameters && Object.keys(t.parameters.properties || {}).length) f.parameters = toGemini(t.parameters); return f; }) }];

  // ----- resilient Gemini calls: retry busy errors, fall back across Flash models, keep the working model -----
  const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  const BUSY = (status, msg) => [429, 500, 502, 503, 504].includes(status) || /overload|high demand|unavailable|try again later|resource.?exhausted/i.test(msg || '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Thought signatures are tied to the model that produced them. When we switch model mid-conversation,
  // replace them with Google's documented bypass value; if a model still rejects them, drop them.
  function resetSignatures(contents, mode) {
    contents.forEach((c) => (c.parts || []).forEach((p) => { if (p.thoughtSignature) { if (mode === 'drop') delete p.thoughtSignature; else p.thoughtSignature = 'skip_thought_signature_validator'; } }));
  }
  function busyError(tried) {
    const e = new Error(`Gemini is overloaded right now (tried ${tried.join(', ')}). This is on Google's side and usually clears in a minute — press Retry.`);
    e.busy = true; return e;
  }

  async function callGemini(ctx, payload, conv) {
    const st = ctx.settings(); const say = ctx.onStatus || (() => {});
    if (ctx.backend === 'proxy') {
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: conv.model || st.geminiModel, payload }) });
        const j = await r.json().catch(() => ({ error: { message: 'Bad JSON from proxy (HTTP ' + r.status + ')' } }));
        if (r.ok && !j.error) { if (j._model) conv.model = j._model; return j; }
        const msg = (j.error && (j.error.message || j.error)) || ('Proxy HTTP ' + r.status);
        if (!BUSY(r.status, msg)) throw new Error(msg);
        if (attempt < 2) { say('Gemini is busy — retrying in a moment…'); await sleep(2500 * (attempt + 1)); }
      }
      throw busyError(['server fallbacks', '3 attempts']);
    }
    if (!st.geminiKey) throw new Error('No Gemini key set (Data & settings).');
    const models = [conv.model, st.geminiModel, ...FALLBACK_MODELS].filter((v, i, a) => v && a.indexOf(v) === i);
    const tried = [];
    for (const m of models) {
      if (conv.model && m !== conv.model) resetSignatures(payload.contents, 'bypass');
      let dropped = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        let r, j;
        try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': st.geminiKey }, body: JSON.stringify(payload) }); j = await r.json().catch(() => ({})); }
        catch (e) { r = { ok: false, status: 503 }; j = { error: { message: 'Network error: ' + e.message } }; }
        if (r.ok) { conv.model = m; return j; }
        const msg = (j.error && j.error.message) || ('HTTP ' + r.status);
        if (r.status === 404) break; // model name not available for this key → next model
        if (r.status === 400 && /signature/i.test(msg) && !dropped) { resetSignatures(payload.contents, 'drop'); dropped = true; attempt--; continue; }
        if (!BUSY(r.status, msg)) throw new Error(`Gemini (${m}): ${msg}`);
        if (!tried.includes(m)) tried.push(m);
        say(attempt === 0 ? `${m} is busy — retrying…` : `${m} is still busy — trying another model…`);
        await sleep(attempt === 0 ? 1500 : 300);
      }
    }
    throw busyError(tried.length ? tried : models);
  }

  async function runGemini(ctx, conv, userText) {
    const exec = makeExecutor(ctx);
    conv.gemini = conv.gemini || [];
    const startLen = conv.gemini.length;
    conv.gemini.push({ role: 'user', parts: [{ text: userText }] });
    try {
      for (let round = 0; round < 10; round++) {
        const payload = { systemInstruction: { parts: [{ text: systemPrompt(ctx) }] }, contents: conv.gemini, tools: geminiTools(), generationConfig: { temperature: 0.2 } };
        const j = await callGemini(ctx, payload, conv);
        const cand = j.candidates && j.candidates[0];
        if (!cand || !cand.content) { const why = (j.promptFeedback && j.promptFeedback.blockReason) || (cand && cand.finishReason) || 'empty response'; throw new Error('Gemini returned no content (' + why + ')'); }
        conv.gemini.push(cand.content); // keep parts verbatim (thought signatures must round-trip)
        const calls = (cand.content.parts || []).filter((p) => p.functionCall);
        if (!calls.length) return (cand.content.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim() || '(no answer)';
        const responses = calls.map((p) => ({ functionResponse: { name: p.functionCall.name, response: { result: exec(p.functionCall.name, p.functionCall.args || {}) } } }));
        conv.gemini.push({ role: 'user', parts: responses });
      }
      return 'I stopped after 10 tool rounds without a final answer. Try a narrower question.';
    } catch (e) {
      conv.gemini.length = startLen; // drop the failed turn so a retry starts clean
      throw e;
    }
  }

  async function runClaude(ctx, conv, userText, onText) {
    const exec = makeExecutor(ctx);
    conv.claude = conv.claude || [];
    conv.claude.push({ role: 'user', content: userText });
    const msgs = [{ role: 'user', content: systemPrompt(ctx) + '\n\n(These are your standing instructions; the conversation follows.)' }, { role: 'assistant', content: 'Understood. I will answer only from tool results.' }].concat(conv.claude);
    const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters, execute: async (input) => exec(t.name, input || {}) }));
    const res = await ctx.sample(msgs, { tools, cache: false, modelTier: 'default', onText: onText ? ({ text }) => onText(text) : undefined });
    const text = (res && res.text ? res.text : '').trim();
    conv.claude.push({ role: 'assistant', content: text || '(no answer)' });
    return text;
  }

  async function ask(ctx, conv, userText, onText) {
    if (ctx.backend === 'claude') return runClaude(ctx, conv, userText, onText);
    if (ctx.backend === 'proxy' || ctx.backend === 'gemini-key') return runGemini(ctx, conv, userText);
    throw new Error('No AI backend connected. Deploy with GEMINI_API_KEY, open inside Claude, or paste a Gemini key in Settings.');
  }

  root.GCAI = { TOOLS, systemPrompt, makeExecutor, ask, geminiTools };
})(typeof window !== 'undefined' ? window : globalThis);
