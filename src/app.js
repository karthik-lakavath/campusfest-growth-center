/* CampusFest Growth Center — UI. Every number on screen comes from GCEngine. */
(function () {
  'use strict';
  const E = window.GCEngine, AI = window.GCAI, U = E.util;
  const STORE_KEY = 'campusfest-growth-center-v3';
  const SLOT = { C01: 'var(--s1)', C02: 'var(--s2)', C03: 'var(--s3)', C04: 'var(--s4)', C05: 'var(--s5)', C06: 'var(--s6)', C07: 'var(--s7)' };
  const colorOf = (id, i) => SLOT[id] || ['var(--s8)', 'var(--seq-650)', 'var(--seq-250)'][i % 3];

  // ---------- formatting ----------
  const nf = new Intl.NumberFormat('en-IN');
  const num = (n) => (n == null || !isFinite(n) ? '—' : nf.format(Math.round(n)));
  const inr = (n) => (n == null || !isFinite(n) ? '—' : (n < 0 ? '−₹' : '₹') + nf.format(Math.abs(Math.round(n))));
  const inr1 = (n) => (n == null || !isFinite(n) ? '—' : '₹' + (Math.round(n * 10) / 10).toLocaleString('en-IN'));
  const pct = (x, d = 0) => (x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%');
  const fdate = (d) => { if (!d) return '—'; const x = new Date(d.slice(0, 10) + 'T00:00:00Z'); return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };

  // ---------- tiny DOM helper (textContent only; never innerHTML with data) ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'style') el.setAttribute('style', v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = v; else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach((c) => { if (c == null || c === false) return; el.appendChild(c instanceof Node ? c : document.createTextNode(String(c))); });
    return el;
  }
  const S = (tag, attrs, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v); kids.flat().forEach((c) => c != null && el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)))); return el; };

  // ---------- store ----------
  function seedOverlay() {
    const ov = E.emptyOverlay();
    const T = (id, title, campaign_id, owner, due_date, status, priority, description) => ({ id, title, campaign_id, owner, due_date, status, priority, description, created_by: 'plan', created_at: '2025-04-14' });
    ov.tasks = [
      T('T-101', 'Cap Paid Social prospecting; keep retargeting only', 'C02', 'Arjun Verma', '2025-04-25', 'todo', 'high', '50% show rate and ₹274 per verified attendee in 2025; cost/registration rose from ₹113 (Feb) to ₹199 (Mar).'),
      T('T-102', 'Launch ₹99 refundable-deposit A/B test on Paid Social landing page', 'C02', 'Arjun Verma', '2025-05-05', 'todo', 'high', '50/50 split. Refund at the gate scan. Scale if registration drop ≤25%; stop if >36% (breakeven).'),
      T('T-103', 'Recruit 40 college clubs for 5-person Squad tickets', 'C04', 'Meera Iyer', '2025-05-10', 'doing', 'high', 'College Partnerships: 86% show rate, ₹81 per verified attendee in 2025.'),
      T('T-104', 'Switch referral reward trigger from sign-up to friend\'s check-in', 'C05', 'Dev Malhotra', '2025-04-30', 'todo', 'medium', 'Pay for attendance, not registrations.'),
      T('T-105', 'Audit creator roster: keep creators whose registrants show ≥70%', 'C03', 'Nisha Rao', '2025-04-18', 'todo', 'medium', 'Creator Partners: 50% show, ₹337 per verified attendee.'),
      T('T-106', 'Draft mobility-sponsor pitch for 4 college-cluster shuttle routes', null, 'Meera Iyer', '2025-05-15', 'todo', 'low', 'Stretch-only idea; no marketing budget.')
    ];
    ov.experiments = E.defaultExperiments();
    ov.ideas = [
      { id: 'I1', name: 'Squad tickets via college clubs', impact: 269, confidence: 0.8, cost_k: 44, evidence: 'College Partnerships: 86% show, ₹81/attendee; cost per registration fell to ₹48–53 in Mar–Apr.', depends: '—', status: 'double down' },
      { id: 'I2', name: 'Referral reward paid on friend\'s check-in', impact: 235, confidence: 0.7, cost_k: 31, evidence: 'Student Referrals: 79% show, ₹69/attendee (cheapest channel).', depends: '—', status: 'double down' },
      { id: 'I3', name: '₹99 refundable deposit (Paid Social A/B)', impact: 15, confidence: 0.5, cost_k: 2, evidence: 'Paid Social 50% show. External: Basecamp deposit cut sign-ups 35% but grew turnout 32%; PheedLoop finds only 2–4 pt paid/free gap within events.', depends: 'Decides where ₹65k (Paid Social + reserve) goes', status: 'test' },
      { id: 'I4', name: 'Show-rate overbooking + waitlist release', impact: 60, confidence: 0.6, cost_k: 10, evidence: '88 waitlisted + 29 interested never converted; 575 confirmed no-shows.', depends: 'Needs show rates per segment (I3)', status: 'build' },
      { id: 'I5', name: 'Sponsor-funded college-cluster shuttles', impact: 150, confidence: 0.3, cost_k: 0, evidence: 'Assumption — no distance data in the source.', depends: 'Needs a mobility sponsor to sign', status: 'stretch only' }
    ];
    ov.audit = [{ ts: new Date().toISOString(), actor: 'system', action: 'Loaded original source data', detail: 'CampusFest 2025 attendee dataset (unchanged)' }];
    return ov;
  }
  function load() { try { const raw = localStorage.getItem(STORE_KEY); if (raw) { const o = JSON.parse(raw); if (o && o.schema === 3) { (o.experiments || []).forEach((x) => { if (x.simulated == null && /SIMULATED/.test(x.data_label || '')) x.simulated = true; }); return o; } } } catch (e) { /* storage unavailable */ } return seedOverlay(); }
  let storageOk = true;
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(APP.ov)); storageOk = true; } catch (e) { storageOk = false; toast('Could not save to browser storage — changes last until reload. Export a backup.'); } }

  // ---------- app state ----------
  const APP = { ov: load(), M: null, ver: 0, asOf: null, tab: 'overview', sel: null, chatOpen: true, chat: [], conv: {}, pending: {}, busy: false, backend: 'none', proxyOk: false, sample: null };
  const cache = new Map();
  function rebuild() { APP.M = E.build(window.SEED_DATA, APP.ov); APP.ver++; cache.clear(); }
  function snap(d) { d = d || APP.asOf; const k = APP.ver + '|' + d; if (!cache.has(k)) cache.set(k, E.snapshot(APP.M, d)); return cache.get(k); }
  function commit(mut, action, detail, actor) {
    mut(APP.ov);
    APP.ov.audit = [{ ts: new Date().toISOString(), actor: actor || 'user', action, detail: detail || '' }].concat(APP.ov.audit || []).slice(0, 300);
    save(); rebuild(); render();
  }
  rebuild();
  const H0 = U.dayOf(APP.M.event.history_start), H1 = U.dayOf(APP.M.event.history_end);
  APP.asOf = H1;

  // ---------- tooltip ----------
  let tipEl;
  function tip(e, nodes) { if (!tipEl) { tipEl = h('div', { class: 'tip' }); document.body.appendChild(tipEl); } tipEl.replaceChildren(...nodes); tipEl.style.display = 'block'; const x = Math.min(e.clientX + 14, innerWidth - 300), y = Math.min(e.clientY + 14, innerHeight - 120); tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; }
  function untip() { if (tipEl) tipEl.style.display = 'none'; }
  function toast(msg) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.appendChild(t); setTimeout(() => t.remove(), 3200); }

  // ---------- charts (hand-rolled SVG; thin marks, one axis, hover on every mark) ----------
  function hbars({ rows, fmt = num, ref, height = 26, labelW = 138 }) {
    const W = 440, max = Math.max(...rows.map((r) => r.value || 0), ref ? ref.value : 0) * 1.12 || 1;
    const Hh = rows.length * height + 26;
    const x = (v) => labelW + (v / max) * (W - labelW - 60);
    const svg = S('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img' });
    if (ref) { const rx = x(ref.value); svg.appendChild(S('line', { x1: rx, x2: rx, y1: 0, y2: Hh - 18, stroke: 'var(--text-primary)', 'stroke-dasharray': '3 3', 'stroke-width': 1.5 })); svg.appendChild(S('text', { x: rx, y: Hh - 4, 'text-anchor': 'middle', style: 'fill:var(--text-primary)' }, ref.label)); }
    rows.forEach((r, i) => {
      const y = i * height + 6;
      svg.appendChild(S('text', { x: labelW - 8, y: y + 13, 'text-anchor': 'end' }, r.label));
      const bw = Math.max(1, x(r.value || 0) - labelW);
      const rect = S('rect', { x: labelW, y: y + 3, width: bw, height: height - 12, rx: 4, fill: r.color || 'var(--seq-450)' });
      svg.appendChild(rect);
      svg.appendChild(S('text', { x: labelW + bw + 6, y: y + 13, style: 'fill:var(--text-primary);font-weight:600;paint-order:stroke;stroke:var(--surface-1);stroke-width:4px;stroke-linejoin:round' }, fmt(r.value)));
      const hit = S('rect', { x: 0, y, width: W, height: height, fill: 'transparent' });
      hit.addEventListener('mousemove', (e) => tip(e, [h('b', null, r.label), h('div', null, fmt(r.value)), r.note ? h('div', null, r.note) : null]));
      hit.addEventListener('mouseleave', untip); svg.appendChild(hit);
    });
    return svg;
  }
  function lineChart({ series, height = 200, yFmt = num, refLines = [], xFmt = fdate, markX }) {
    const W = 460, P = { l: 50, r: 12, t: 10, b: 26 };
    const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort();
    const ymax = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.y)), ...refLines.map((r) => r.y)) * 1.08;
    const X = (v) => P.l + (xs.length <= 1 ? 0 : (xs.indexOf(v) / (xs.length - 1)) * (W - P.l - P.r));
    const Y = (v) => P.t + (1 - v / ymax) * (height - P.t - P.b);
    const svg = S('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img' });
    for (let i = 0; i <= 4; i++) { const v = (ymax / 4) * i; svg.appendChild(S('line', { x1: P.l, x2: W - P.r, y1: Y(v), y2: Y(v), class: 'gridline' })); svg.appendChild(S('text', { x: P.l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, yFmt(v))); }
    const step = Math.max(1, Math.ceil(xs.length / 7));
    xs.forEach((v, i) => { if (i % step === 0 || i === xs.length - 1) svg.appendChild(S('text', { x: X(v), y: height - 6, 'text-anchor': 'middle' }, xFmt(v))); });
    refLines.forEach((r) => { svg.appendChild(S('line', { x1: P.l, x2: W - P.r, y1: Y(r.y), y2: Y(r.y), stroke: 'var(--text-primary)', 'stroke-dasharray': '4 4', 'stroke-width': 1.2 })); svg.appendChild(S('text', { x: W - P.r, y: Y(r.y) - 5, 'text-anchor': 'end', style: 'fill:var(--text-primary)' }, r.label)); });
    if (markX && xs.length) { const mx = xs.filter((v) => v <= markX).pop(); if (mx) svg.appendChild(S('line', { x1: X(mx), x2: X(mx), y1: P.t, y2: height - P.b, stroke: 'var(--accent)', 'stroke-width': 1, opacity: 0.5 })); }
    series.forEach((s) => {
      const d = s.points.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('');
      svg.appendChild(S('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-dasharray': s.dash || null }));
    });
    const cross = S('line', { y1: P.t, y2: height - P.b, stroke: 'var(--border-strong)', visibility: 'hidden' }); svg.appendChild(cross);
    const hit = S('rect', { x: P.l, y: 0, width: W - P.l - P.r, height, fill: 'transparent' });
    hit.addEventListener('mousemove', (e) => {
      const bb = svg.getBoundingClientRect(); const vx = ((e.clientX - bb.left) / bb.width) * W;
      let best = xs[0], bd = 1e9; xs.forEach((v) => { const dd = Math.abs(X(v) - vx); if (dd < bd) { bd = dd; best = v; } });
      cross.setAttribute('x1', X(best)); cross.setAttribute('x2', X(best)); cross.setAttribute('visibility', 'visible');
      tip(e, [h('b', null, xFmt(best))].concat(series.map((s) => { const p = s.points.find((q) => q.x === best); return h('div', null, h('i', { class: 'dot', style: 'background:' + s.color }), s.name + ': ' + (p ? yFmt(p.y) : '—')); })));
    });
    hit.addEventListener('mouseleave', () => { untip(); cross.setAttribute('visibility', 'hidden'); });
    svg.appendChild(hit);
    return h('div', null, series.length > 1 ? h('div', { class: 'legend' }, series.map((s) => h('span', null, h('i', { style: 'background:' + s.color }), s.name))) : null, svg);
  }
  function funnel(stages) {
    const W = 460, rowH = 32, max = stages[0].value || 1, Hh = stages.length * rowH + 4;
    const ramp = ['var(--seq-250)', 'var(--seq-350)', 'var(--seq-350)', 'var(--seq-450)', 'var(--seq-450)', 'var(--seq-550)', 'var(--seq-650)'];
    const svg = S('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img' });
    stages.forEach((s, i) => {
      const y = i * rowH; const w = Math.max(2, Math.sqrt((s.value || 0) / max) * (W - 290));
      svg.appendChild(S('text', { x: 112, y: y + 20, 'text-anchor': 'end' }, s.label));
      svg.appendChild(S('rect', { x: 120, y: y + 6, width: w, height: rowH - 12, rx: 4, fill: ramp[i] || 'var(--seq-650)' }));
      const conv = i ? (stages[i - 1].value ? s.value / stages[i - 1].value : null) : null;
      svg.appendChild(S('text', { x: 126 + w, y: y + 20, style: 'fill:var(--text-primary);font-weight:600' }, num(s.value) + (conv != null ? '  ·  ' + pct(conv, 1) + ' of prev.' : '')));
      const hit = S('rect', { x: 0, y, width: W, height: rowH, fill: 'transparent' });
      hit.addEventListener('mousemove', (e) => tip(e, [h('b', null, s.label), h('div', null, num(s.value)), s.note ? h('div', null, s.note) : null]));
      hit.addEventListener('mouseleave', untip); svg.appendChild(hit);
    });
    return h('div', null, svg, h('div', { class: 'note' }, 'Bar length uses a square-root scale so late stages stay visible. Impressions → form starts are anonymous events; the last three stages are distinct people.'));
  }

  // ---------- markdown (escaped) for AI answers ----------
  function md(text) {
    const wrap = h('div');
    const inline = (s) => { const frag = document.createDocumentFragment(); const parts = s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g); parts.forEach((p) => { if (/^\*\*[^*]+\*\*$/.test(p)) frag.appendChild(h('b', null, p.slice(2, -2))); else if (/^`[^`]+`$/.test(p)) frag.appendChild(h('code', { class: 'mono' }, p.slice(1, -1))); else if (p) frag.appendChild(document.createTextNode(p)); }); return frag; };
    const lines = String(text || '').split('\n'); let list = null, table = null;
    const flush = () => { if (list) { wrap.appendChild(list); list = null; } if (table) { wrap.appendChild(table); table = null; } };
    lines.forEach((ln) => {
      const t = ln.trim();
      if (/^\|.*\|$/.test(t)) { if (/^\|[\s:-]+\|/.test(t) && t.replace(/[|\s:-]/g, '') === '') return; const cells = t.slice(1, -1).split('|').map((c) => c.trim()); if (!table) { if (list) { wrap.appendChild(list); list = null; } table = h('table'); table.appendChild(h('tr', null, cells.map((c) => h('th', null, inline(c))))); } else table.appendChild(h('tr', null, cells.map((c) => h('td', null, inline(c))))); return; }
      if (table) { wrap.appendChild(table); table = null; }
      let m;
      if ((m = /^[-*•]\s+(.*)/.exec(t))) { if (!list || list.tagName !== 'UL') { flush(); list = h('ul'); } list.appendChild(h('li', null, inline(m[1]))); return; }
      if ((m = /^\d+[.)]\s+(.*)/.exec(t))) { if (!list || list.tagName !== 'OL') { flush(); list = h('ol'); } list.appendChild(h('li', null, inline(m[1]))); return; }
      flush();
      if ((m = /^#{1,4}\s+(.*)/.exec(t))) wrap.appendChild(h('h4', null, inline(m[1])));
      else if (t) wrap.appendChild(h('p', null, inline(t)));
    });
    flush(); return wrap;
  }

  // ---------- header + nav ----------
  const PRESETS = [['Launch', '2025-01-31'], ['Revised plan', '2025-03-15'], ['T-7', '2025-04-05'], ['Day 1', '2025-04-12'], ['Final', H1]];
  function header() {
    const s = snap(); const total = U.daysBetween(H0, H1);
    const rng = h('input', { type: 'range', min: 0, max: total, value: U.daysBetween(H0, APP.asOf), 'aria-label': 'Snapshot date', oninput: (e) => { APP.asOf = U.addDays(H0, +e.target.value); render(); } });
    return h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('b', null, 'CampusFest Growth Center'), h('span', null, 'Attendee growth · cost per verified attendee')),
      h('div', { class: 'asof' }, h('span', { class: 'note' }, 'Data as of'), rng,
        h('input', { type: 'date', class: 'in', min: H0, max: H1, value: APP.asOf, onchange: (e) => { if (e.target.value) { APP.asOf = e.target.value; render(); } } }),
        h('span', { class: 'phase' }, s.phase === 'pre-event' ? `Pre-event · ${s.days_to_event} days to go` : s.phase === 'during-event' ? 'Festival live' : 'Post-event')),
      h('div', { class: 'presets' }, PRESETS.map(([l, d]) => h('button', { class: 'chip' + (APP.asOf === d ? ' on' : ''), onclick: () => { APP.asOf = d; render(); } }, l))),
      h('button', { class: 'btn' + (APP.chatOpen ? '' : ' primary'), onclick: () => { APP.chatOpen = !APP.chatOpen; render(); } }, APP.chatOpen ? 'Hide AI analyst' : 'Ask the AI analyst'));
  }
  const TABS = [['overview', 'Overview'], ['campaigns', 'Campaigns'], ['diagnose', 'Diagnose'], ['decide', 'Decide'], ['execute', 'Execute'], ['data', 'Data & settings']];
  function nav() {
    const overdue = (APP.ov.tasks || []).filter((t) => t.status !== 'done' && t.due_date && t.due_date < APP.asOf).length;
    return h('nav', { class: 'side' }, TABS.map(([id, label]) => h('button', { class: APP.tab === id ? 'on' : '', onclick: () => { APP.tab = id; render(); } }, label,
      id === 'execute' && overdue ? h('span', { class: 'count', title: 'overdue tasks' }, overdue) : null)),
      h('div', { class: 'foot' }, 'Fictional CampusFest 2025 data. Change the date to replay the campaign; nothing after that date is used.', h('br'), storageOk ? 'Changes save in this browser.' : 'Browser storage unavailable.'));
  }

  // ---------- views ----------
  function tile(label, value, meta, progress, badge, isCost) {
    const full = isCost ? (progress > 1 ? 'background:var(--critical)' : '') : (progress >= 1 ? 'background:var(--good)' : '');
    return h('div', { class: 'card tile' }, h('div', { class: 'label' }, h('span', null, label), badge || null), h('div', { class: 'value' }, value), h('div', { class: 'meta' }, meta),
      progress != null ? h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, progress * 100)}%;${full}` })) : null);
  }
  function verdictTag(v) { const m = { SCALE: ['good', '▲ Scale'], KEEP: ['neutral', '● Keep'], FIX: ['warn', '◆ Fix'], CUT: ['bad', '▼ Cut'], 'INSUFFICIENT DATA': ['neutral', '… Not enough data'] }[v] || ['neutral', v]; return h('span', { class: 'tag ' + m[0] }, m[1]); }

  function viewOverview() {
    const s = snap(), t = s.totals, T = s.targets, v = s.vs_target;
    const post = s.phase === 'post-event';
    const tiles = h('div', { class: 'grid g5' },
      tile('Verified external visitors', post || s.phase === 'during-event' ? num(t.verified_external_visitors) : '—',
        post ? `Goal ${num(T.visitors_goal)} · ${pct(v.visitors_pct)} · incl. ${t.walkin_visitors} walk-ins` : `Projected ${num(t.projected_verified_visitors)} vs goal ${num(T.visitors_goal)}`, post ? v.visitors_pct : v.projected_visitors_pct,
        post ? null : h('span', { class: 'tag assume', title: t.projection_basis }, 'projection')),
      tile('Registered external people', num(t.registered_external_people), `Goal ${num(T.registration_goal)} · ${pct(v.registered_pct)} · ${num(t.reg_pace_per_day)}/day (14d)`, v.registered_pct),
      tile('Identified external people', num(t.identified_external_people), `Goal ${num(T.identified_goal)} · ${pct(v.identified_pct)}`, v.identified_pct),
      tile('Net marketing spend', inr(t.spend), `Budget ${inr(T.budget)} · ${v.budget_remaining >= 0 ? inr(v.budget_remaining) + ' left' : inr(-v.budget_remaining) + ' over budget'}`, v.budget_used_pct, v.budget_remaining < 0 ? h('span', { class: 'tag bad' }, '✕ over budget') : null, true),
      tile('Cost per verified attendee', inr1(t.cost_per_verified_attendee), `Target ${inr1(T.target_cpva)} (budget ÷ visitor goal) · cost/registration ${inr1(t.cost_per_registration)}`, null,
        h('span', { class: 'tag ' + (post ? (t.cost_per_verified_attendee <= T.target_cpva ? 'good' : 'bad') : 'assume') }, (t.cost_per_verified_attendee <= T.target_cpva ? '✓ under target' : '✕ over target') + (post ? '' : ' (proj.)'))));

    const funnelCard = h('div', { class: 'card' }, h('h2', null, 'Funnel as of ' + fdate(APP.asOf)), funnel([
      { label: 'Impressions', value: t.impressions, note: 'Anonymous events' }, { label: 'Clicks', value: t.clicks }, { label: 'Landing sessions', value: t.sessions },
      { label: 'Form starts', value: t.form_starts, note: 'Anonymous form-start events' }, { label: 'Registered people', value: t.registered_external_people },
      { label: 'Confirmed now', value: t.status.confirmed, note: 'Latest status version at this date' }, { label: 'Verified visitors', value: t.verified_external_visitors, note: 'Admitted + verified, distinct external people' }]));

    // where the money went vs where attendees came from
    const camps = s.campaigns.filter((c) => c.spend || c.attended);
    const totSpend = camps.reduce((a, c) => a + Math.max(0, c.spend), 0) || 1;
    const attBase = post ? camps.reduce((a, c) => a + c.attended, 0) : camps.reduce((a, c) => a + (c.projected_attendees || 0), 0);
    const W = 460, rh = 30, Hh = camps.length * rh + 6;
    const svg = S('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img' });
    const maxShare = Math.max(...camps.map((c) => Math.max(c.spend / totSpend, (post ? c.attended : c.projected_attendees || 0) / (attBase || 1)))) * 1.15;
    camps.forEach((c, i) => {
      const y = i * rh; const ss = Math.max(0, c.spend) / totSpend, as = (post ? c.attended : (c.projected_attendees || 0)) / (attBase || 1);
      const X = (v) => (v / maxShare) * (W - 196);
      svg.appendChild(S('text', { x: 132, y: y + 18, 'text-anchor': 'end' }, c.campaign_name));
      svg.appendChild(S('rect', { x: 140, y: y + 5, width: Math.max(1, X(ss)), height: 9, rx: 3, fill: 'var(--s1)' }));
      svg.appendChild(S('rect', { x: 140, y: y + 16, width: Math.max(1, X(as)), height: 9, rx: 3, fill: 'var(--s2)' }));
      svg.appendChild(S('text', { x: 146 + Math.max(X(ss), X(as)), y: y + 19, style: `fill:${as < ss ? 'var(--critical-ink)' : 'var(--good-ink)'};font-weight:600` }, (as >= ss ? '+' : '') + Math.round((as - ss) * 100) + ' pts'));
      const hit = S('rect', { x: 0, y, width: W, height: rh, fill: 'transparent' });
      hit.addEventListener('mousemove', (e) => tip(e, [h('b', null, c.campaign_name), h('div', null, `Share of spend: ${pct(ss, 1)} (${inr(c.spend)})`), h('div', null, `Share of ${post ? 'verified visitors' : 'projected visitors'}: ${pct(as, 1)}`)]));
      hit.addEventListener('mouseleave', untip); svg.appendChild(hit);
    });
    const shareCard = h('div', { class: 'card' }, h('h2', null, 'Where the money went vs where attendees came from'),
      h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:var(--s1)' }), 'Share of spend'), h('span', null, h('i', { style: 'background:var(--s2)' }), post ? 'Share of verified visitors' : 'Share of projected visitors')), svg,
      h('div', { class: 'note' }, post ? 'Walk-ins (no campaign) are excluded from the attendee shares.' : 'Before the event, attendee shares use the projection (show-rate prior) — an assumption, not evidence.'));

    // cumulative trajectory (two charts, one axis each)
    const ser = E.series(APP.M, { granularity: 'day', from: H0, to: H1 });
    let cr = 0, cv = 0; const regPts = [], visPts = [];
    ser.forEach((r) => { cr += r.registrations || 0; cv += r.new_verified_visitors || 0; if (r.period <= APP.asOf) { regPts.push({ x: r.period, y: cr }); visPts.push({ x: r.period, y: cv }); } });
    const traj = h('div', { class: 'card' }, h('h2', null, 'Registrations vs goal (cumulative)'),
      lineChart({ series: [{ name: 'Registered people', color: 'var(--s1)', points: regPts }], refLines: [{ y: T.registration_goal, label: `Goal ${num(T.registration_goal)} (${T.version})` }], height: 190 }),
      h('div', { class: 'note' }, `Target versions change on ${s.targets.effective_at.slice(0, 10)}; the goal line shows the version in force on the selected date.`));

    const dq = s.data_quality;
    const dqCard = h('div', { class: 'card' }, h('h2', null, s.phase === 'pre-event' ? 'Data quality (check-ins start on event day, 12 Apr)' : `Data quality: how ${num(dq.naive_checkin_rows)} check-in rows became ${num(t.verified_external_visitors)} visitors`),
      h('div', { class: 'kv' },
        h('span', null, 'Check-in rows (raw)'), h('span', null, num(dq.naive_checkin_rows)),
        h('span', null, 'Import duplicates removed'), h('span', null, num(dq.duplicates_removed.checkins)),
        h('span', null, 'Internal / staff / test scans'), h('span', null, num(dq.checkins.non_external)),
        h('span', null, 'Denied, pending or unverified'), h('span', null, num(dq.checkins.denied + dq.checkins.pending_or_unverified)),
        h('span', null, 'Repeat admissions (same person, 2nd day or re-scan)'), h('span', null, num(dq.checkins.repeat_scans)),
        h('span', null, h('b', null, 'Distinct verified external visitors')), h('span', null, h('b', null, num(t.verified_external_visitors))),
        h('span', null, 'Other duplicates removed'), h('span', null, `daily ${dq.duplicates_removed.daily} · status history ${dq.duplicates_removed.reg_history}`),
        h('span', null, 'Excluded non-external people'), h('span', null, Object.entries(dq.excluded_people_types).map(([k, v]) => `${k} ${v}`).join(' · ')),
        h('span', null, 'Vendor credits in spend'), h('span', null, inr(dq.vendor_credits_inr))),
      h('div', { class: 'note', style: 'margin-top:8px' }, dq.notes.join(' ')));

    return h('div', null, h('h1', null, 'Overview'),
      h('p', { class: 'sub' }, 'North-star: distinct external people who were admitted and verified at the gate, and what each one cost. Registrations are an input, not the goal.'),
      tiles, h('div', { class: 'grid g2', style: 'margin-top:14px' }, funnelCard, shareCard, traj, dqCard));
  }

  function viewCampaigns() {
    const s = snap(); const rec = E.recommendations(APP.M, APP.asOf); const post = s.phase === 'post-event';
    const vmap = Object.fromEntries(rec.items.map((i) => [i.campaign_id, i]));
    const rows = s.campaigns.map((c, i) => h('tr', { class: 'click' + (APP.sel === c.campaign_id ? ' sel' : ''), onclick: () => { APP.sel = APP.sel === c.campaign_id ? null : c.campaign_id; render(); } },
      h('td', null, h('i', { class: 'dot', style: 'background:' + colorOf(c.campaign_id, i) }), c.campaign_name), h('td', { class: 'l' }, c.owner_name || '—'), h('td', { class: 'l' }, h('span', { class: 'tag neutral' }, c.status)),
      h('td', null, inr(c.spend)), h('td', null, c.planned_budget != null ? inr(c.planned_budget) + (c.budget_is_default ? '*' : '') : '—'),
      h('td', null, num(c.registered)), h('td', null, num(c.confirmed)), h('td', null, post ? num(c.attended) : num(c.projected_attendees) + '†'),
      h('td', null, post ? pct(c.show_rate) : '—'), h('td', null, inr1(c.cost_per_registration)), h('td', null, inr1(c.cost_per_verified_attendee) + (post ? '' : '†')),
      h('td', null, verdictTag(vmap[c.campaign_id] ? vmap[c.campaign_id].verdict : '—'))));
    const table = h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, 'Campaigns as of ' + fdate(APP.asOf)), h('span', { class: 'spacer' }), h('button', { class: 'btn', onclick: openAddCampaign }, '+ New campaign'), h('button', { class: 'btn', onclick: () => openDailyForm() }, '+ Log daily results'), h('button', { class: 'btn', onclick: openQuickAdd }, '+ Log registrations / check-ins')),
      h('div', { class: 'tablewrap' }, h('table', null, h('tr', null, ['Campaign', 'Owner', 'Status', 'Spend', 'Plan budget', 'Registered', 'Confirmed', post ? 'Visitors' : 'Proj. visitors', 'Show rate', 'Cost / reg.', 'Cost / visitor', 'Verdict'].map((x, i) => h('th', { class: i < 3 ? 'l' : '' }, x))), rows)),
      h('div', { class: 'note' }, '* Plan budget is a pro-rata split of the total budget until you edit it (the source has no per-campaign budgets). † Projection = confirmed + 14-day pace × show-rate prior (assumption). Click a row for detail, editing and daily data.'));
    const cpva = h('div', { class: 'card' }, h('h2', null, 'Cost per verified attendee by campaign'), hbars({ rows: s.campaigns.filter((c) => c.cost_per_verified_attendee != null).map((c, i) => ({ label: c.campaign_name, value: c.cost_per_verified_attendee, color: colorOf(c.campaign_id, i), note: `${inr(c.spend)} ÷ ${num(post ? c.attended : c.projected_attendees)} ${post ? 'visitors' : 'projected visitors'}` })), fmt: inr1, ref: { value: s.targets.target_cpva, label: 'target ' + inr1(s.targets.target_cpva) } }));
    const show = post ? h('div', { class: 'card' }, h('h2', null, 'Show rate: registered → verified visitor'), hbars({ rows: s.campaigns.map((c, i) => ({ label: c.campaign_name, value: c.show_rate, color: colorOf(c.campaign_id, i), note: `${num(c.attended)} of ${num(c.registered)} registered` })), fmt: (x) => pct(x), ref: { value: s.totals.show_rate_registrants, label: 'all ' + pct(s.totals.show_rate_registrants) } }))
      : h('div', { class: 'card' }, h('h2', null, 'Registration pace (last 14 days)'), hbars({ rows: s.campaigns.map((c, i) => ({ label: c.campaign_name, value: c.reg_pace_per_day, color: colorOf(c.campaign_id, i) })), fmt: (x) => (x == null ? '—' : x + '/day') }));
    return h('div', null, h('h1', null, 'Campaigns'), h('p', { class: 'sub' }, 'Manage campaigns and see their unit economics. Edits and new data rows update every chart, verdict and AI answer immediately.'),
      table, APP.sel ? campaignDetail(APP.sel) : null, h('div', { class: 'grid g2', style: 'margin-top:14px' }, cpva, show));
  }

  function campaignDetail(id) {
    const c = APP.M.campaigns.find((x) => x.campaign_id === id); if (!c) return null;
    const s = snap(); const m = s.campaigns.find((x) => x.campaign_id === id) || {};
    const ser = E.series(APP.M, { campaign_id: id, granularity: 'week', to: APP.asOf });
    const status = h('select', { class: 'in' }, ['active', 'paused', 'scaled', 'stopped'].map((x) => h('option', { value: x, selected: c.status === x ? true : null }, x)));
    const budget = h('input', { class: 'in', type: 'number', min: 0, step: 1000, value: c.planned_budget });
    const owner = h('input', { class: 'in', value: c.owner_name || '' });
    const notes = h('textarea', { class: 'in', rows: 2 }, c.notes || '');
    const daily = APP.M.daily.filter((d) => d.campaign_id === id && d.activity_date <= APP.asOf).sort((a, b) => (a.activity_date < b.activity_date ? 1 : -1));
    const showAll = APP.showAllDaily === id;
    return h('div', { class: 'card', style: 'margin-top:14px' },
      h('div', { class: 'row' }, h('h2', null, c.campaign_name + ' · ' + c.campaign_id), h('span', { class: 'tag neutral' }, c.channel || 'new'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => { APP.sel = null; render(); } }, 'Close')),
      h('p', { class: 'note' }, (c.target_audience || '') + (c.objective ? ' — ' + c.objective : '')),
      h('div', { class: 'grid g3' },
        h('div', null, h('h3', null, 'Funnel'), h('div', { class: 'kv' }, ...[['Impressions', num(m.impressions)], ['Clicks', num(m.clicks) + ' · CTR ' + pct(m.ctr, 1)], ['Landing sessions', num(m.sessions)], ['Form starts', num(m.starts)], ['Identified people (first touch)', num(m.identified)], ['Registered', num(m.registered) + ' · ' + pct(m.session_to_registration, 1) + ' of sessions'], ['Confirmed / cancelled / waitlisted', `${num(m.confirmed)} / ${num(m.cancelled)} / ${num(m.waitlisted)}`], ['Verified visitors', num(m.attended)], ['Opt-outs', num(m.opt_outs)], ['Spend vs plan', `${inr(m.spend)} of ${inr(c.planned_budget)} (${pct(m.budget_used)})`]].flatMap(([a, b]) => [h('span', null, a), h('span', null, b)]))),
        h('div', null, h('h3', null, 'Weekly registrations'), lineChart({ series: [{ name: 'Registrations', color: colorOf(id, 0), points: ser.map((r) => ({ x: r.period, y: r.registrations || 0 })) }], height: 150 }),
          h('h3', { style: 'margin-top:8px' }, 'Weekly cost per registration'), lineChart({ series: [{ name: 'Cost / registration', color: colorOf(id, 0), points: ser.filter((r) => r.cost_per_registration != null).map((r) => ({ x: r.period, y: r.cost_per_registration })) }], height: 150, yFmt: inr })),
        h('div', null, h('h3', null, 'Manage'), h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f' }, 'Status', status), h('label', { class: 'f' }, 'Planned budget (₹)', budget), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Owner', owner), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Notes', notes)),
          h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn primary', onclick: () => commit((ov) => { ov.campaignEdits[id] = Object.assign({}, ov.campaignEdits[id], { status: status.value, planned_budget: +budget.value, owner_name: owner.value, notes: notes.value }); }, 'Updated campaign ' + id, `status=${status.value}, budget=${budget.value}`) }, 'Save'),
            h('button', { class: 'btn', onclick: () => openTaskForm({ campaign_id: id, owner: c.owner_name }) }, '+ Task'), h('button', { class: 'btn', onclick: () => openDecisionForm({ campaign_id: id }) }, '+ Decision')))),
      h('h3', { style: 'margin-top:14px' }, `Daily results (${daily.length} rows up to ${fdate(APP.asOf)})`),
      h('div', { class: 'tablewrap', style: 'max-height:260px' }, h('table', null, h('tr', null, ['Date', 'Impr.', 'Clicks', 'Sessions', 'Starts', 'Spend', 'Source', ''].map((x) => h('th', null, x))),
        (showAll ? daily : daily.slice(0, 10)).map((d) => h('tr', null, h('td', null, d.activity_date), h('td', null, num(d.impressions)), h('td', null, num(d.clicks)), h('td', null, num(d.landing_page_sessions)), h('td', null, num(d.registration_starts)), h('td', null, inr(d.marketing_spend_inr)), h('td', null, d.platform), h('td', null, h('button', { class: 'btn sm', onclick: () => openDailyForm(d) }, 'Edit')))))),
      daily.length > 10 ? h('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => { APP.showAllDaily = showAll ? null : id; render(); } }, showAll ? 'Show fewer' : `Show all ${daily.length}`) : null);
  }

  function viewDiagnose() {
    const b = E.bottlenecks(APP.M, APP.asOf); const tr = E.trendCheck(APP.M, APP.asOf); const s = snap();
    const stages = b.campaigns[0] ? b.campaigns[0].stages.map((x) => x.label) : [];
    const color = (idx) => { if (idx == null) return 'var(--surface-2)'; const d = Math.max(-1, Math.min(1, (idx - 1) / 0.5)); const mix = (a, c, t) => `color-mix(in srgb, ${c} ${Math.round(Math.abs(t) * 85)}%, ${a})`; return d < 0 ? mix('var(--div-mid)', 'var(--div-neg)', d) : mix('var(--div-mid)', 'var(--div-pos)', d); };
    const heat = h('div', { class: 'card' }, h('h2', null, 'Where each campaign loses people (stage rate ÷ portfolio rate)'),
      h('div', { class: 'tablewrap' }, h('table', { class: 'heat' }, h('tr', null, h('th', { class: 'l' }, 'Campaign'), stages.map((x) => h('th', null, x)), h('th', { class: 'l' }, 'Weakest stage')),
        b.campaigns.map((c, i) => h('tr', null, h('td', { class: 'l' }, h('i', { class: 'dot', style: 'background:' + colorOf(c.campaign_id, i) }), c.campaign_name),
          c.stages.map((st) => { const td = h('td', { style: `background:${color(st.index)};${st.index != null && Math.abs(st.index - 1) > 0.35 ? 'color:#fff;font-weight:600' : ''}` }, st.value == null ? '—' : pct(st.value, 1)); td.addEventListener('mousemove', (e) => tip(e, [h('b', null, c.campaign_name + ' · ' + st.label), h('div', null, `${num(st.numerator)} ÷ ${num(st.denominator)} = ${pct(st.value, 1)}`), h('div', null, `Portfolio ${pct(st.portfolio, 1)} → index ${st.index}`)])); td.addEventListener('mouseleave', untip); return td; }),
          h('td', { class: 'l' }, c.is_bottleneck ? h('span', { class: 'tag warn' }, '◆ ' + c.worst_stage) : h('span', { class: 'note' }, c.worst_stage || '—')))))),
      h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:var(--div-neg)' }), 'worse than portfolio'), h('span', null, h('i', { style: 'background:var(--div-mid);border:1px solid var(--border)' }), 'at portfolio'), h('span', null, h('i', { style: 'background:var(--div-pos)' }), 'better than portfolio')),
      h('div', { class: 'note' }, b.caveat));
    const camps = APP.M.campaigns;
    const cpr = h('div', { class: 'card' }, h('h2', null, 'Weekly cost per registration by campaign'),
      lineChart({ series: camps.map((c, i) => ({ name: c.campaign_name, color: colorOf(c.campaign_id, i), points: E.series(APP.M, { campaign_id: c.campaign_id, granularity: 'week', to: APP.asOf }).filter((r) => r.cost_per_registration != null && r.registrations >= 5).map((r) => ({ x: r.period, y: r.cost_per_registration })) })).filter((x) => x.points.length), height: 240, yFmt: inr }),
      h('div', { class: 'note' }, 'Weeks with fewer than 5 registrations are hidden (too noisy). Hover for values. Rising lines = a channel saturating.'));
    const change = h('div', { class: 'card' }, h('h2', null, 'What changed: last 14 days vs the 14 days before'),
      h('div', { class: 'tablewrap' }, h('table', null, h('tr', null, ['Campaign', 'Spend (14d)', 'Reg. (14d)', 'Cost/reg. (14d)', 'Prior cost/reg.', 'Change'].map((x, i) => h('th', { class: i ? '' : 'l' }, x))),
        camps.map((c) => { const t = tr[c.campaign_id] || {}; return h('tr', null, h('td', null, c.campaign_name), h('td', null, inr(t.last14_spend)), h('td', null, num(t.last14_registrations)), h('td', null, inr1(t.last14_cost_per_registration)), h('td', null, inr1(t.prior14_cost_per_registration)),
          h('td', null, t.change_pct == null ? '—' : h('span', { class: 'tag ' + (t.change_pct > 0.3 ? 'bad' : t.change_pct < -0.1 ? 'good' : 'neutral') }, (t.change_pct > 0 ? '▲ +' : '▼ ') + Math.round(t.change_pct * 100) + '%'))); }))));
    const leaks = s.phase === 'post-event' ? h('div', { class: 'card' }, h('h2', null, 'People lost after registering'), hbars({ rows: b.people_leaks.map((l, i) => ({ label: l.campaign_name, value: l.registered_not_attended, color: colorOf(s.campaigns[i].campaign_id, i), note: 'Registered but never a verified visitor' })) })) : null;
    return h('div', null, h('h1', null, 'Diagnose'), h('p', { class: 'sub' }, 'Find the stage where each campaign loses people, and whether it is getting worse. The heatmap compares each campaign with the whole portfolio at the selected date.'), heat, h('div', { class: 'grid g2', style: 'margin-top:14px' }, cpr, change, leaks));
  }

  function viewDecide() {
    const rec = E.recommendations(APP.M, APP.asOf);
    const recCard = h('div', { class: 'card' }, h('h2', null, 'Scale / keep / fix / cut — as of ' + fdate(APP.asOf)), h('p', { class: 'note' }, rec.rules + ' Target: ' + rec.target_basis + '.'),
      rec.items.map((r) => h('div', { style: 'padding:10px 0;border-bottom:1px solid var(--border)' }, h('div', { class: 'row' }, verdictTag(r.verdict), h('b', null, r.campaign_name), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => openTaskForm({ campaign_id: r.campaign_id, title: `${r.verdict === 'SCALE' ? 'Scale' : r.verdict === 'CUT' ? 'Cut back' : 'Fix'} ${r.campaign_name}`, description: r.reasons.join(' ') }) }, '+ Task'), h('button', { class: 'btn sm', onclick: () => openDecisionForm({ campaign_id: r.campaign_id, decision: { SCALE: 'scale', CUT: 'stop', FIX: 'change' }[r.verdict] || 'keep', rationale: r.reasons.join(' ') }) }, 'Log decision')), h('ul', { style: 'margin:4px 0 0;padding-left:18px' }, r.reasons.map((x) => h('li', { class: 'note' }, x))))));
    // simulator
    APP.sim = APP.sim || [{ from: 'C02', to: 'C04', amount: 30000 }];
    const camps = APP.M.campaigns;
    const simRows = APP.sim.map((m, i) => h('div', { class: 'row', style: 'margin-bottom:6px' }, 'Move', h('input', { class: 'in', type: 'number', step: 1000, value: m.amount, style: 'width:110px', onchange: (e) => { m.amount = +e.target.value; render(); } }), 'from',
      h('select', { class: 'in', onchange: (e) => { m.from = e.target.value || null; render(); } }, h('option', { value: '' }, '(new money)'), camps.map((c) => h('option', { value: c.campaign_id, selected: m.from === c.campaign_id ? true : null }, c.campaign_name))), 'to',
      h('select', { class: 'in', onchange: (e) => { m.to = e.target.value || null; render(); } }, h('option', { value: '' }, '(cut)'), camps.map((c) => h('option', { value: c.campaign_id, selected: m.to === c.campaign_id ? true : null }, c.campaign_name))),
      h('button', { class: 'btn sm', onclick: () => { APP.sim.splice(i, 1); render(); } }, '✕')));
    const sim = E.simulate(APP.M, APP.asOf, APP.sim);
    const simCard = h('div', { class: 'card' }, h('h2', null, 'Budget simulator'), simRows, h('button', { class: 'btn sm', onclick: () => { APP.sim.push({ from: null, to: 'C05', amount: 10000 }); render(); } }, '+ Add move'),
      h('div', { class: 'callout', style: 'margin:10px 0' }, h('b', null, (sim.total_delta >= 0 ? '+' : '') + num(sim.total_delta) + ' attendees'), ` (${num(sim.total_before)} → ${num(sim.total_after)}). `, h('span', { class: 'tag assume' }, 'assumption'), ' ' + sim.assumption),
      h('div', { class: 'tablewrap' }, h('table', null, h('tr', null, ['Campaign', 'Spend', '→', 'Attendees', '→', 'Δ'].map((x, i) => h('th', { class: i ? '' : 'l' }, x))), sim.rows.filter((r) => r.spend_before !== r.spend_after).map((r) => h('tr', null, h('td', null, r.campaign_name), h('td', null, inr(r.spend_before)), h('td', null, inr(r.spend_after)), h('td', null, num(r.attendees_before)), h('td', null, num(r.attendees_after)), h('td', null, (r.delta > 0 ? '+' : '') + num(r.delta)))))),
      sim.warnings.length ? h('div', { class: 'callout warn' }, sim.warnings.join(' ')) : null,
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', onclick: () => openDecisionForm({ campaign_id: APP.sim[0] && (APP.sim[0].to || APP.sim[0].from), decision: 'change', rationale: `Simulated reallocation: ${APP.sim.map((m) => `${inr(m.amount)} ${m.from ? 'from ' + APP.M.campName[m.from] : '(new)'} → ${m.to ? APP.M.campName[m.to] : '(cut)'}`).join('; ')}. Estimated ${sim.total_delta >= 0 ? '+' : ''}${sim.total_delta} attendees (elasticity ${sim.elasticity}).` }) }, 'Log as decision')));
    // ideas board
    const ideas = (APP.ov.ideas || []).map((x) => Object.assign({}, x, { expected: Math.round(x.impact * x.confidence), score: Math.round((x.impact * x.confidence) / (x.cost_k + 5) * 10) / 10 }));
    const ideaCard = h('div', { class: 'card' }, h('h2', null, 'Strategy bets (prioritisation: expected Δ attendees = impact × confidence; efficiency = expected ÷ (₹k + 5))'),
      ideas.map((x, i) => h('div', { class: 'idea' }, h('div', { class: 'rank' }, i + 1), h('div', null, h('b', null, x.name), ' ', h('span', { class: 'tag ' + (x.status === 'double down' ? 'good' : x.status === 'test' ? 'info' : x.status === 'stretch only' ? 'neutral' : 'warn') }, x.status),
        h('div', { class: 'note' }, `Impact +${x.impact} × confidence ${x.confidence} = expected +${x.expected} · cost ₹${x.cost_k}k · efficiency ${x.score}`), h('div', { class: 'note' }, 'Evidence: ' + x.evidence), h('div', { class: 'note' }, 'Dependency: ' + x.depends)),
        h('button', { class: 'btn sm', onclick: () => openIdeaForm(x) }, 'Edit'))),
      h('p', { class: 'note' }, 'Rank = expected attendees, then dependencies: I3 (deposit test) sits above I4 because overbooking needs the show-rate data the test produces; I5 is last because it depends on a sponsor signing. Rejected: more Paid Social prospecting, more nurture email (opened/clicked registrants showed 69% vs 69%), discounts on a free event.'));
    return h('div', null, h('h1', null, 'Decide'), h('p', { class: 'sub' }, 'Turn the numbers into choices. Verdicts follow explicit thresholds you can change in Settings; the simulator states its assumption.'), h('div', { class: 'grid g2' }, recCard, h('div', { class: 'grid' }, simCard, ideaCard)));
  }

  function viewExecute() {
    const tasks = APP.ov.tasks || [];
    const cols = [['todo', 'To do'], ['doing', 'Doing'], ['blocked', 'Blocked'], ['done', 'Done']];
    const kan = h('div', { class: 'kanban' }, cols.map(([st, label]) => { const list = tasks.filter((t) => t.status === st); return h('div', { class: 'col' }, h('h3', null, h('span', null, label), h('span', null, list.length)),
      list.length ? list.sort((a, b) => (a.due_date || '9') < (b.due_date || '9') ? -1 : 1).map((t) => { const over = t.status !== 'done' && t.due_date && t.due_date < APP.asOf; return h('div', { class: 'task' + (over ? ' overdue' : ''), onclick: () => openTaskForm(t) }, h('div', { class: 't' }, t.title),
        h('div', { class: 'm' }, h('span', null, t.owner || 'unassigned'), h('span', null, 'due ' + fdate(t.due_date)), t.campaign_id ? h('span', null, APP.M.campName[t.campaign_id]) : null, h('span', { class: 'tag ' + (t.priority === 'high' ? 'bad' : t.priority === 'medium' ? 'warn' : 'neutral') }, t.priority), over ? h('span', { class: 'tag bad' }, 'overdue') : null, t.created_by && t.created_by.startsWith('ai') ? h('span', { class: 'tag info' }, 'from AI') : null)); }) : h('div', { class: 'empty' }, 'Nothing here')); }));
    const dec = h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, 'Decision log'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => openDecisionForm({}) }, '+ Decision')),
      (APP.ov.decisions || []).length ? h('table', null, h('tr', null, ['Date', 'Campaign', 'Decision', 'Rationale', 'By'].map((x) => h('th', { class: 'l' }, x))), APP.ov.decisions.map((d) => h('tr', null, h('td', { class: 'l' }, d.date), h('td', { class: 'l' }, APP.M.campName[d.campaign_id] || d.campaign_id || '—'), h('td', { class: 'l' }, h('span', { class: 'tag info' }, d.decision)), h('td', { class: 'l', style: 'white-space:normal' }, d.rationale, d.evidence ? h('div', { class: 'note' }, 'Evidence: ' + d.evidence) : null), h('td', { class: 'l' }, d.created_by)))) : h('div', { class: 'empty' }, 'No decisions yet. Log one from Decide, a campaign, or the AI analyst.'));
    const exps = (APP.ov.experiments || E.defaultExperiments()).map((x, xi) => { const ev = E.evaluateExperiment(x); const arm = (k) => { const a = x.arms[k]; const fields = Object.keys(a).filter((f) => f !== 'label'); return h('div', null, h('h3', null, a.label), h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, fields.map((f) => h('label', { class: 'f' }, f.replace(/_/g, ' '), h('input', { type: 'number', value: a[f] == null ? '' : a[f], placeholder: 'after event', onchange: (e) => commit((ov) => { ov.experiments = ov.experiments || E.defaultExperiments(); ov.experiments[xi].arms[k][f] = e.target.value === '' ? null : +e.target.value; ov.experiments[xi].simulated = false; ov.experiments[xi].data_label = 'Live inputs entered by the team.'; }, 'Updated experiment input', `${k}.${f}=${e.target.value}`) }))))); };
      return h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, x.name), x.simulated ? h('span', { class: 'tag assume' }, 'simulated inputs') : h('span', { class: 'tag info' }, 'live inputs'), h('span', { class: 'tag neutral' }, 'evidence: ' + ev.evidence_basis)), h('p', { class: 'note' }, x.hypothesis + ' ' + x.data_label),
        h('div', { class: 'grid g2' }, arm('control'), arm('deposit')),
        h('table', { style: 'margin-top:10px' }, h('tr', null, ['Check', 'Value', 'Threshold', ''].map((t) => h('th', { class: 'l' }, t))), ev.checks.map((c) => h('tr', null, h('td', { class: 'l' }, c.check), h('td', { class: 'l' }, c.value == null ? '—' : String(c.value) + (c.compare != null ? ` (control ${c.compare})` : '')), h('td', { class: 'l' }, c.threshold), h('td', { class: 'l' }, c.stop ? h('span', { class: 'tag bad' }, '✕ stop') : c.pass ? h('span', { class: 'tag good' }, '✓ pass') : h('span', { class: 'tag warn' }, '◆ not yet'))))),
        h('div', { class: 'callout' + (x.simulated ? ' warn' : ''), style: 'margin-top:10px' }, h('b', null, 'Verdict: ' + ev.verdict), ` · Expected verified attendees per 1,000 sessions: control ${ev.expected_attendees_per_1000_sessions.control}, deposit ${ev.expected_attendees_per_1000_sessions.deposit} (${ev.expected_attendees_per_1000_sessions.basis}).`)); });
    const audit = h('div', { class: 'card' }, h('h2', null, 'Change history'), h('div', { class: 'tablewrap', style: 'max-height:260px' }, h('table', null, h('tr', null, ['When', 'Who', 'What', 'Detail'].map((x) => h('th', { class: 'l' }, x))), (APP.ov.audit || []).slice(0, 80).map((a) => h('tr', null, h('td', { class: 'l' }, new Date(a.ts).toLocaleString('en-IN')), h('td', { class: 'l' }, a.actor), h('td', { class: 'l' }, a.action), h('td', { class: 'l', style: 'white-space:normal' }, a.detail))))));
    return h('div', null, h('h1', null, 'Execute'), h('p', { class: 'sub' }, `Tasks, owners, deadlines and decisions. "Today" is the selected date (${fdate(APP.asOf)}), so overdue items follow the timeline.`),
      h('div', { class: 'row', style: 'margin-bottom:10px' }, h('button', { class: 'btn primary', onclick: () => openTaskForm({}) }, '+ New task')), kan, h('div', { class: 'grid g2', style: 'margin-top:14px' }, dec, exps, audit));
  }

  function viewData() {
    const st = APP.M.settings;
    const set = (k, v) => commit((ov) => { ov.settings = Object.assign({}, ov.settings, { [k]: v }); }, 'Changed setting ' + k, String(v));
    const numIn = (k, step) => h('input', { class: 'in', type: 'number', step: step || 0.01, value: st[k], onchange: (e) => set(k, +e.target.value) });
    const s = snap(H1);
    const settings = h('div', { class: 'card' }, h('h2', null, 'Assumptions & thresholds'),
      h('div', { class: 'form' },
        h('label', { class: 'f' }, 'Show-rate prior mode', h('select', { class: 'in', onchange: (e) => set('showPriorMode', e.target.value) }, h('option', { value: 'benchmark', selected: st.showPriorMode === 'benchmark' ? true : null }, 'Benchmark (one rate)'), h('option', { value: 'custom', selected: st.showPriorMode === 'custom' ? true : null }, 'Custom per campaign'))),
        h('label', { class: 'f' }, 'Benchmark show rate', numIn('showPriorGlobal')), h('label', { class: 'f' }, 'Walk-in prior (people)', numIn('walkinPrior', 1)), h('label', { class: 'f' }, 'Spend elasticity', numIn('elasticity')),
        h('label', { class: 'f' }, 'Scale if CPVA ≤ × target', numIn('scaleCpvaRatio')), h('label', { class: 'f' }, 'Cut if CPVA ≥ × target', numIn('stopCpvaRatio')), h('label', { class: 'f' }, 'Cut if show rate <', numIn('stopShowRate')),
        h('label', { class: 'f' }, 'Bottleneck index <', numIn('bottleneckIndex')), h('label', { class: 'f' }, 'Fix if cost/reg rises >', numIn('trendWorsePct')), h('label', { class: 'f' }, 'Min spend for verdict (₹)', numIn('minSpendForVerdict', 500))),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: () => commit((ov) => { const m = {}; s.campaigns.forEach((c) => (m[c.campaign_id] = c.show_rate)); ov.settings = Object.assign({}, ov.settings, { showPriorMode: 'custom', showPriorByCampaign: m }); }, 'Loaded 2025 actual show rates as priors', 'For 2026 planning. Leaks final outcomes into 2025 pre-event snapshots.') }, 'Use 2025 actual show rates as priors (2026 planning mode)'),
        h('button', { class: 'btn', onclick: () => commit((ov) => { ov.settings = {}; }, 'Reset settings to defaults') }, 'Reset to defaults')),
      h('p', { class: 'note' }, 'Benchmark 72% = PheedLoop median free-event no-show of ~28%. Using 2025 actual show rates for 2025 snapshots would leak the future — the button is meant for planning the next edition.'),
      st.showPriorMode === 'custom' ? h('div', { class: 'note' }, 'Custom priors: ' + Object.entries(st.showPriorByCampaign || {}).map(([k, v]) => `${APP.M.campName[k] || k} ${pct(v)}`).join(' · ')) : null);
    const ai = h('div', { class: 'card' }, h('h2', null, 'AI analyst connection'),
      h('div', { class: 'form' }, h('label', { class: 'f' }, 'Backend', h('select', { class: 'in', onchange: (e) => { set('aiBackend', e.target.value); setTimeout(pickBackend, 0); } }, [['auto', 'Auto'], ['proxy', 'Server (Vercel + GEMINI_API_KEY)'], ['claude', 'Claude (when opened in Claude)'], ['gemini-key', 'Gemini key in this browser']].map(([v, l]) => h('option', { value: v, selected: st.aiBackend === v ? true : null }, l)))),
        h('label', { class: 'f' }, 'Gemini model', h('input', { class: 'in', value: st.geminiModel, onchange: (e) => set('geminiModel', e.target.value.trim()) })),
        h('label', { class: 'f', style: 'grid-column:span 2' }, 'Gemini API key (stored only in this browser)', h('input', { class: 'in', type: 'password', value: st.geminiKey, placeholder: 'AIza…', onchange: (e) => { set('geminiKey', e.target.value.trim()); setTimeout(pickBackend, 0); } }))),
      h('p', { class: 'note' }, `Connected: ${backendLabel()}. Server proxy ${APP.proxyOk ? 'available' : 'not found'}; Claude ${APP.sample ? 'available' : 'not available'}.`));
    const csvIn = h('input', { type: 'file', accept: '.csv,text/csv' });
    const tableSel = h('select', { class: 'in' }, [['daily', 'Daily marketing (campaign_daily.csv)'], ['registrations', 'Registrations'], ['reg_history', 'Registration history'], ['checkins', 'Check-ins'], ['people', 'People'], ['interactions', 'Interest & engagement'], ['targets', 'Targets'], ['campaigns', 'Campaigns']].map(([v, l]) => h('option', { value: v }, l)));
    const data = h('div', { class: 'card' }, h('h2', null, 'Data'),
      h('p', { class: 'note' }, 'Original source data is embedded unchanged. Your edits are an overlay on top, so "Reset" always returns to the source. To test with changed data, replace a table with a CSV that uses the source column names.'),
      h('div', { class: 'row' }, tableSel, csvIn, h('button', { class: 'btn', onclick: () => importCsv(tableSel.value, csvIn.files[0]) }, 'Replace table from CSV'), APP.ov.tableReplacements && Object.keys(APP.ov.tableReplacements).length ? h('span', { class: 'tag warn' }, 'Replaced: ' + Object.keys(APP.ov.tableReplacements).join(', ')) : null),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: exportState }, 'Export my changes (JSON)'), h('label', { class: 'btn' }, 'Import changes', h('input', { type: 'file', accept: '.json', class: 'sr', onchange: (e) => importState(e.target.files[0]) })),
        h('button', { class: 'btn danger', onclick: () => { if (confirm('Discard all edits, tasks and decisions and return to the original source data?')) { APP.ov = seedOverlay(); save(); rebuild(); render(); toast('Back to the original data'); } } }, 'Reset to original data')),
      h('h3', { style: 'margin-top:14px' }, 'What the data does not contain'), h('ul', null, E.DATA_DICTIONARY.not_available.map((x) => h('li', { class: 'note' }, x))));
    return h('div', null, h('h1', null, 'Data & settings'), h('div', { class: 'grid g2' }, settings, h('div', { class: 'grid' }, ai, data)));
  }

  // ---------- forms ----------
  function modal(title, body, onSave, saveLabel) {
    const bg = h('div', { class: 'modal-bg', onclick: (e) => { if (e.target === bg) bg.remove(); } });
    bg.appendChild(h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, h('h2', null, title), body, h('div', { class: 'row', style: 'margin-top:14px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: () => bg.remove() }, 'Cancel'), onSave ? h('button', { class: 'btn primary', onclick: () => { if (onSave() !== false) bg.remove(); } }, saveLabel || 'Save') : null)));
    document.body.appendChild(bg); const f = bg.querySelector('input,textarea,select'); if (f) f.focus();
  }
  const campSelect = (val, allowNone) => h('select', { class: 'in' }, allowNone ? h('option', { value: '' }, '— none —') : null, APP.M.campaigns.map((c) => h('option', { value: c.campaign_id, selected: val === c.campaign_id ? true : null }, c.campaign_name)));
  function openTaskForm(t) {
    const isNew = !t.id;
    const f = { title: h('input', { class: 'in', value: t.title || '' }), description: h('textarea', { class: 'in', rows: 3 }, t.description || ''), campaign: campSelect(t.campaign_id, true), owner: h('input', { class: 'in', value: t.owner || '' }),
      due: h('input', { class: 'in', type: 'date', value: t.due_date || U.addDays(APP.asOf, 7) }), status: h('select', { class: 'in' }, ['todo', 'doing', 'blocked', 'done'].map((x) => h('option', { value: x, selected: (t.status || 'todo') === x ? true : null }, x))), priority: h('select', { class: 'in' }, ['high', 'medium', 'low'].map((x) => h('option', { value: x, selected: (t.priority || 'medium') === x ? true : null }, x))) };
    modal(isNew ? 'New task' : 'Edit task ' + t.id, h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Title', f.title), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Description / evidence', f.description), h('label', { class: 'f' }, 'Campaign', f.campaign), h('label', { class: 'f' }, 'Owner', f.owner), h('label', { class: 'f' }, 'Due', f.due), h('label', { class: 'f' }, 'Status', f.status), h('label', { class: 'f' }, 'Priority', f.priority),
      !isNew ? h('button', { class: 'btn danger', onclick: () => { commit((ov) => { ov.tasks = ov.tasks.filter((x) => x.id !== t.id); }, 'Deleted task ' + t.id, t.title); document.querySelector('.modal-bg').remove(); } }, 'Delete task') : null), () => {
      if (!f.title.value.trim()) { toast('Title is required'); return false; }
      const rec = { title: f.title.value.trim(), description: f.description.value, campaign_id: f.campaign.value || null, owner: f.owner.value, due_date: f.due.value, status: f.status.value, priority: f.priority.value };
      commit((ov) => { if (isNew) ov.tasks.unshift(Object.assign({ id: 'T-' + Math.random().toString(36).slice(2, 6).toUpperCase(), created_by: 'user', created_at: APP.asOf }, rec)); else Object.assign(ov.tasks.find((x) => x.id === t.id), rec); }, (isNew ? 'Created task: ' : 'Updated task: ') + rec.title, `${rec.owner || 'unassigned'} · due ${rec.due_date} · ${rec.status}`);
    });
  }
  function openDecisionForm(d) {
    const f = { campaign: campSelect(d.campaign_id, true), decision: h('select', { class: 'in' }, ['scale', 'change', 'stop', 'keep'].map((x) => h('option', { value: x, selected: d.decision === x ? true : null }, x))), rationale: h('textarea', { class: 'in', rows: 4 }, d.rationale || ''), evidence: h('textarea', { class: 'in', rows: 2 }, d.evidence || '') };
    modal('Log a decision', h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f' }, 'Campaign', f.campaign), h('label', { class: 'f' }, 'Decision', f.decision), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Rationale', f.rationale), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Evidence (numbers at the time)', f.evidence)), () => {
      commit((ov) => { ov.decisions.unshift({ id: 'D-' + Date.now().toString(36), campaign_id: f.campaign.value || null, decision: f.decision.value, rationale: f.rationale.value, evidence: f.evidence.value, date: APP.asOf, created_by: 'user' }); }, 'Logged decision: ' + f.decision.value, APP.M.campName[f.campaign.value] || '');
    });
  }
  function openIdeaForm(x) {
    const f = { impact: h('input', { class: 'in', type: 'number', value: x.impact }), confidence: h('input', { class: 'in', type: 'number', step: 0.05, min: 0, max: 1, value: x.confidence }), cost: h('input', { class: 'in', type: 'number', value: x.cost_k }), status: h('select', { class: 'in' }, ['double down', 'test', 'build', 'stretch only', 'rejected'].map((v) => h('option', { value: v, selected: x.status === v ? true : null }, v))) };
    modal('Edit bet: ' + x.name, h('div', { class: 'form' }, h('label', { class: 'f' }, 'Impact (Δ attendees)', f.impact), h('label', { class: 'f' }, 'Confidence 0–1', f.confidence), h('label', { class: 'f' }, 'Cost (₹k)', f.cost), h('label', { class: 'f' }, 'Status', f.status)), () => commit((ov) => { Object.assign(ov.ideas.find((i) => i.id === x.id), { impact: +f.impact.value, confidence: +f.confidence.value, cost_k: +f.cost.value, status: f.status.value }); }, 'Updated bet ' + x.name));
  }
  function openAddCampaign() {
    const f = { name: h('input', { class: 'in', placeholder: 'e.g. ₹99 Deposit test arm' }), channel: h('input', { class: 'in', placeholder: 'paid_social' }), owner: h('input', { class: 'in' }), budget: h('input', { class: 'in', type: 'number', value: 10000 }), audience: h('input', { class: 'in' }) };
    modal('New campaign', h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f' }, 'Name', f.name), h('label', { class: 'f' }, 'Channel', f.channel), h('label', { class: 'f' }, 'Owner', f.owner), h('label', { class: 'f' }, 'Planned budget (₹)', f.budget), h('label', { class: 'f', style: 'grid-column:1/-1' }, 'Target audience', f.audience)), () => {
      if (!f.name.value.trim()) { toast('Name is required'); return false; }
      const n = APP.M.campaigns.length + 1; const id = 'C' + String(n).padStart(2, '0') + (APP.M.campaigns.some((c) => c.campaign_id === 'C' + String(n).padStart(2, '0')) ? 'X' : '');
      commit((ov) => { ov.campaignsAdded.push({ campaign_id: id, campaign_name: f.name.value.trim(), channel: f.channel.value || 'other', target_audience: f.audience.value, objective: '', owner_name: f.owner.value, owner_id: null, created_at: APP.asOf + 'T09:00:00', planned_start_at: APP.asOf + 'T09:00:00', planned_end_at: APP.M.event.event_ends_at }); ov.campaignEdits[id] = { planned_budget: +f.budget.value }; }, 'Created campaign ' + f.name.value, id);
    });
  }
  function openDailyForm(d) {
    const isNew = !d;
    d = d || { campaign_id: APP.sel || 'C01', activity_date: APP.asOf, impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0 };
    const f = { campaign: campSelect(d.campaign_id), date: h('input', { class: 'in', type: 'date', min: H0, max: H1, value: d.activity_date }) };
    const numF = ['impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr']; numF.forEach((k) => (f[k] = h('input', { class: 'in', type: 'number', value: d[k] })));
    modal(isNew ? 'Log daily results' : 'Edit daily row ' + d.activity_id, h('div', null, h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f' }, 'Campaign', f.campaign), h('label', { class: 'f' }, 'Date', f.date), numF.map((k) => h('label', { class: 'f' }, k.replace(/_/g, ' '), f[k]))),
      h('p', { class: 'note' }, 'Spend is net (debits minus credits); a negative number records a vendor credit.'),
      !isNew ? h('button', { class: 'btn danger', onclick: () => { commit((ov) => { if (ov.dailyAdded.some((x) => x.activity_id === d.activity_id)) ov.dailyAdded = ov.dailyAdded.filter((x) => x.activity_id !== d.activity_id); else ov.dailyDeleted.push(d.activity_id); }, 'Deleted daily row ' + d.activity_id); document.querySelector('.modal-bg').remove(); } }, 'Delete row') : null), () => {
      const rec = { campaign_id: f.campaign.value, activity_date: f.date.value, platform: isNew ? 'manual entry' : d.platform }; numF.forEach((k) => (rec[k] = Math.round(+f[k].value || 0)));
      if (rec.clicks > rec.impressions) { toast('Clicks cannot exceed impressions'); return false; }
      commit((ov) => { if (isNew) ov.dailyAdded.push(Object.assign({ activity_id: 'AD-M-' + Date.now().toString(36) }, rec)); else if (ov.dailyAdded.some((x) => x.activity_id === d.activity_id)) Object.assign(ov.dailyAdded.find((x) => x.activity_id === d.activity_id), rec); else ov.dailyEdits[d.activity_id] = rec; }, (isNew ? 'Logged daily results for ' : 'Edited daily row for ') + APP.M.campName[rec.campaign_id], `${rec.activity_date}: spend ₹${rec.marketing_spend_inr}, sessions ${rec.landing_page_sessions}`);
    });
  }
  function openQuickAdd() {
    const f = { kind: h('select', { class: 'in' }, h('option', { value: 'reg' }, 'New registrations'), h('option', { value: 'ck' }, 'Verified check-ins (existing registrants)')), campaign: campSelect(APP.sel || 'C01'), date: h('input', { class: 'in', type: 'date', min: H0, max: H1, value: APP.asOf }), count: h('input', { class: 'in', type: 'number', min: 1, max: 500, value: 20 }), status: h('select', { class: 'in' }, ['confirmed', 'interested', 'waitlisted', 'cancelled'].map((x) => h('option', { value: x }, x))) };
    modal('Log registrations or check-ins', h('div', null, h('div', { class: 'form', style: 'grid-template-columns:1fr 1fr' }, h('label', { class: 'f' }, 'Type', f.kind), h('label', { class: 'f' }, 'Campaign', f.campaign), h('label', { class: 'f' }, 'Date', f.date), h('label', { class: 'f' }, 'How many people', f.count), h('label', { class: 'f' }, 'Status (registrations)', f.status)),
      h('p', { class: 'note' }, 'Creates person-level records with new IDs (external people). Check-ins are added for registrants of that campaign who have not been admitted yet; the date should be a festival day.')), () => {
      const n = Math.max(1, Math.min(500, +f.count.value || 0)); const cid = f.campaign.value, d = f.date.value; const stamp = Date.now().toString(36);
      if (f.kind.value === 'reg') {
        commit((ov) => { for (let i = 0; i < n; i++) { const pid = `M${stamp}${i}`, rid = `RM${stamp}${i}`; ov.peopleAdded.push({ person_id: pid, person_name: 'Manual entry', person_type: 'external', first_seen_at: d + 'T09:00:00', first_touch_source: 'campaign', first_campaign_id: cid }); ov.registrationsAdded.push({ registration_id: rid, person_id: pid, campaign_id: cid, registered_at: d + 'T10:00:00' }); ov.historyAdded.push({ history_id: `HM${stamp}${i}`, registration_id: rid, person_id: pid, campaign_id: cid, effective_at: d + 'T10:00:00', status: f.status.value }); } }, `Logged ${n} registrations`, `${APP.M.campName[cid]} on ${d} (${f.status.value})`);
      } else {
        const attended = new Set(APP.M.checkins.filter((k) => k.result === 'admitted' && k.verification === 'verified').map((k) => k.person_id));
        const pool = APP.M.registrations.filter((r) => r.campaign_id === cid && APP.M.isExt(r.person_id) && !attended.has(r.person_id) && r.registered_at <= d + 'T23:59:59').slice(0, n);
        if (!pool.length) { toast('No un-admitted registrants left for that campaign by that date'); return false; }
        commit((ov) => { pool.forEach((r, i) => ov.checkinsAdded.push({ event_id: `CKM${stamp}${i}`, person_id: r.person_id, registration_id: r.registration_id, campaign_id: cid, occurred_at: d + 'T14:00:00', result: 'admitted', verification: 'verified', source: 'manual' })); }, `Logged ${pool.length} verified check-ins`, `${APP.M.campName[cid]} on ${d}`);
      }
    });
  }
  function parseCsv(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch; }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.length > 1 || r[0]);
  }
  function importCsv(table, file) {
    if (!file) { toast('Choose a CSV file first'); return; }
    file.text().then((txt) => {
      const rows = parseCsv(txt.replace(/^\uFEFF/, '')); if (rows.length < 2) { toast('The CSV has no data rows'); return; } const cols = rows[0].map((c) => c.trim().replace(/^"|"$/g, '')); const need = window.SEED_DATA[table].cols;
      const missing = need.filter((c) => !cols.includes(c)); if (missing.length) { toast('Missing columns: ' + missing.join(', ')); return; }
      const numeric = new Set(['impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr', 'identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr']);
      const norm = (c, v) => { if (v === '') return null; if (numeric.has(c)) return +v; if (/_at$/.test(c) && v) return v.replace(' ', 'T').slice(0, 19); if (c === 'activity_date') return v.slice(0, 10); return v; };
      const objs = rows.slice(1).map((r) => { const o = {}; need.forEach((c) => (o[c] = norm(c, (r[cols.indexOf(c)] || '').trim()))); return o; });
      commit((ov) => { ov.tableReplacements = Object.assign({}, ov.tableReplacements, { [table]: objs }); }, `Replaced table ${table} from CSV`, `${objs.length} rows from ${file.name}`);
      toast(`Replaced ${table}: ${objs.length} rows`);
    });
  }
  function exportState() { const b = new Blob([JSON.stringify(APP.ov, null, 1)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(b), download: 'growth-center-changes.json' }); document.body.appendChild(a); a.click(); a.remove(); }
  function importState(file) { if (!file) return; file.text().then((t) => { try { const o = JSON.parse(t); if (o.schema !== 3) throw new Error('wrong schema'); APP.ov = o; save(); rebuild(); render(); toast('Imported'); } catch (e) { toast('Import failed: ' + e.message); } }); }

  // ---------- AI analyst panel ----------
  function backendLabel() { return { proxy: 'Gemini via server', claude: 'Claude', 'gemini-key': 'Gemini (browser key)', none: 'not connected' }[APP.backend]; }
  function pickBackend() {
    const want = APP.M.settings.aiBackend; const hasKey = !!APP.M.settings.geminiKey;
    const avail = { proxy: APP.proxyOk, claude: !!APP.sample, 'gemini-key': hasKey };
    APP.backend = want !== 'auto' ? (avail[want] ? want : 'none') : APP.proxyOk ? 'proxy' : APP.sample ? 'claude' : hasKey ? 'gemini-key' : 'none';
    renderChat();
  }
  async function detect() {
    try { const r = await fetch('api/chat', { method: 'GET' }); if (r.ok) { const j = await r.json(); APP.proxyOk = !!j.configured; if (j.model && !APP.ov.settings.geminiModel) APP.M.settings.geminiModel = j.model; } } catch (e) { /* no proxy */ }
    pickBackend();
    try { if (window.claude && typeof window.claude.use === 'function') { const s = await window.claude.use('sample'); if (s) APP.sample = s; } } catch (e) { /* not in Claude */ }
    pickBackend();
  }
  function planContext() {
    return { thesis: 'Stop buying registrations, start buying attendance. North star: cost per verified attendee (CPVA).',
      city_plan: 'Next edition planned for Chennai (443 higher-education institutions in Chennai district, AISHE directory 2026 via RAYSolute) — this is plan context, not in the dataset.',
      ideas_ranked: (APP.ov.ideas || []).map((x, i) => Object.assign({ rank: i + 1, expected_delta_attendees: Math.round(x.impact * x.confidence) }, x)),
      model_2026: { base_target_verified_visitors: 2443, stretch_target: 2955, stretch_note: 'stretch demand ~3,345 is capped by assumed venue capacity (2,000/day, 35% attend both days → 2,955 unique)', budget_inr: 300000, basis: '2025 unit economics + reallocation with elasticity 0.6 (base) / 0.8 (stretch)' },
      settings: (({ showPriorMode, showPriorGlobal, showPriorByCampaign, walkinPrior, elasticity, scaleCpvaRatio, stopCpvaRatio, stopShowRate, bottleneckIndex, trendWorsePct }) => ({ showPriorMode, showPriorGlobal, showPriorByCampaign, walkinPrior, elasticity, scaleCpvaRatio, stopCpvaRatio, stopShowRate, bottleneckIndex, trendWorsePct }))(APP.M.settings) };
  }
  function aiCtx(msg) {
    return { asOf: APP.asOf, backend: APP.backend, sample: APP.sample, model: () => APP.M, snapshot: (d) => snap(d || APP.asOf), settings: () => APP.M.settings, planContext,
      onToolCall: (c) => { msg.tools.push(c); renderChat(); },
      onStatus: (t) => { msg.status = t; renderChat(); },
      propose: (kind, args) => { const id = 'P' + (Object.keys(APP.pending).length + 1); APP.pending[id] = { id, kind, args, state: 'pending' }; msg.pending.push(id); renderChat(); return { pending_action_id: id, status: 'awaiting_user_confirmation', message: 'Shown to the user as a confirmation card. It is NOT applied until they click Confirm.' }; } };
  }
  function applyPending(p) {
    const a = p.args;
    if (p.kind === 'task_create') commit((ov) => { ov.tasks.unshift({ id: 'T-' + Math.random().toString(36).slice(2, 6).toUpperCase(), title: a.title, description: (a.description || '') + (a.rationale ? '\nWhy: ' + a.rationale : ''), campaign_id: a.campaign_id || null, owner: a.owner || '', due_date: a.due_date || U.addDays(APP.asOf, 7), status: 'todo', priority: a.priority || 'medium', created_by: 'ai (confirmed by user)', created_at: APP.asOf }); }, 'Created task from AI analyst: ' + a.title, a.rationale || '', 'user via AI');
    if (p.kind === 'task_update') commit((ov) => { const t = ov.tasks.find((x) => x.id === a.task_id); if (!t) return; ['status', 'owner', 'due_date', 'priority'].forEach((k) => { if (a[k]) t[k] = a[k]; }); if (a.note) t.description = (t.description || '') + '\nUpdate: ' + a.note; }, 'Updated task from AI analyst: ' + a.task_id, JSON.stringify(a), 'user via AI');
    if (p.kind === 'decision') commit((ov) => { ov.decisions.unshift({ id: 'D-' + Date.now().toString(36), campaign_id: a.campaign_id, decision: a.decision, rationale: a.rationale, evidence: a.evidence || '', date: APP.asOf, created_by: 'ai (confirmed by user)' }); }, 'Logged decision from AI analyst', `${a.decision} ${APP.M.campName[a.campaign_id]}`, 'user via AI');
    if (p.kind === 'campaign_change') commit((ov) => { ov.campaignEdits[a.campaign_id] = Object.assign({}, ov.campaignEdits[a.campaign_id], a.status ? { status: a.status } : {}, a.planned_budget != null ? { planned_budget: a.planned_budget } : {}, a.notes ? { notes: a.notes } : {}); }, 'Changed campaign from AI analyst: ' + a.campaign_id, JSON.stringify(a), 'user via AI');
    p.state = 'done'; renderChat();
  }
  function pendingCard(id) {
    const p = APP.pending[id]; const a = p.args;
    const titles = { task_create: 'Create task?', task_update: 'Update task ' + a.task_id + '?', decision: 'Log decision?', campaign_change: 'Change campaign?' };
    const fields = Object.entries(a).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k.replace(/_/g, ' '), k === 'campaign_id' ? (APP.M.campName[v] || v) : String(v)]);
    const inputs = {};
    const body = p.state === 'editing' ? h('div', { class: 'form', style: 'grid-template-columns:1fr' }, Object.keys(a).filter((k) => typeof a[k] !== 'object').map((k) => h('label', { class: 'f' }, k, inputs[k] = h('input', { class: 'in', value: a[k] == null ? '' : a[k] })))) : h('div', { class: 'kv' }, fields.flatMap(([k, v]) => [h('span', null, k), h('span', null, v)]));
    return h('div', { class: 'pending ' + (p.state === 'done' ? 'done' : p.state === 'dismissed' ? 'dismissed' : '') }, h('div', { class: 'ttl' }, p.state === 'done' ? '✓ Done — saved to the management tool' : p.state === 'dismissed' ? 'Dismissed' : titles[p.kind]), body,
      p.state === 'pending' || p.state === 'editing' ? h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn primary sm', onclick: () => { if (p.state === 'editing') Object.keys(inputs).forEach((k) => { const v = inputs[k].value; a[k] = typeof a[k] === 'number' ? +v : v; }); applyPending(p); } }, 'Confirm'),
        p.state === 'pending' ? h('button', { class: 'btn sm', onclick: () => { p.state = 'editing'; renderChat(); } }, 'Edit') : null, h('button', { class: 'btn sm', onclick: () => { p.state = 'dismissed'; renderChat(); } }, 'Dismiss')) : null);
  }
  const SUGGEST = ['Which campaign wastes the most budget relative to actual attendance, and why?', 'Compare Paid Social with College Partnerships on cost per verified attendee.', 'If we move ₹30,000 from Paid Social to College Partnerships, what happens?', 'Make that a task for the Paid Social owner, due in a week.', 'Which colleges did most attendees come from?', 'What did the funnel look like on 5 April, a week before the event — what should we have done then?', 'Which tasks are overdue?', 'Is the ₹99 deposit test ready to scale?'];
  let chatEls = null;
  function renderChat() {
    if (!chatEls) return;
    const body = chatEls.body; body.replaceChildren();
    if (!APP.chat.length) body.appendChild(h('div', null, h('p', { class: 'note' }, 'Ask about performance, bottlenecks, budget moves or tasks. Answers use the current data and the date selected above, and show the tools used. Changes need your confirmation.'), h('div', { class: 'suggest' }, SUGGEST.map((q) => h('button', { onclick: () => send(q) }, q)))));
    APP.chat.forEach((m) => {
      if (m.role === 'user') return body.appendChild(h('div', { class: 'msg user' }, m.text));
      if (m.role === 'error') return body.appendChild(h('div', { class: 'msg err' }, m.text, m.retry && !APP.busy ? h('div', { style: 'margin-top:6px' }, h('button', { class: 'btn sm', onclick: () => { APP.chat = APP.chat.filter((x) => x !== m); send(m.retry); } }, 'Retry')) : null));
      body.appendChild(h('div', { class: 'msg ai' }, m.tools.length ? h('div', { class: 'tools' }, m.tools.map((t) => h('details', { class: 'toolcall' + (t.error ? ' bad' : '') }, h('summary', null, `${t.name}(${Object.entries(t.args).filter(([, v]) => v != null).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : v)).join(', ').slice(0, 90)})${t.error ? ' — error' : ''}`), h('pre', null, JSON.stringify(t.result, null, 1).slice(0, 6000))))) : null,
        m.text ? md(m.text) : h('div', { class: 'typing' }, m.status || 'Analysing…'), m.pending.map(pendingCard)));
    });
    chatEls.status.textContent = 'AI: ' + backendLabel() + ' · context date ' + fdate(APP.asOf);
    chatEls.send.disabled = APP.busy; body.scrollTop = body.scrollHeight;
  }
  async function send(text) {
    text = (text || '').trim(); if (!text || APP.busy) return;
    if (APP.backend === 'none') { APP.chat.push({ role: 'user', text }, { role: 'error', text: 'The AI analyst is not connected. Deploy with a GEMINI_API_KEY (see README), open this page inside Claude, or paste a free Gemini key in Data & settings.' }); renderChat(); return; }
    const msg = { role: 'ai', text: '', tools: [], pending: [] };
    APP.chat.push({ role: 'user', text }, msg); APP.busy = true; renderChat();
    try { msg.text = await AI.ask(aiCtx(msg), APP.conv, text, (t) => { msg.text = t; renderChat(); }); }
    catch (e) { APP.chat = APP.chat.filter((x) => x !== msg || x.tools.length); msg.text = msg.tools.length ? '(stopped before a final answer)' : ''; APP.chat.push({ role: 'error', text: (e.busy ? '' : 'AI error: ') + (e.message || e), retry: text }); }
    APP.busy = false; render();
  }
  function chatPanel() {
    const ta = h('textarea', { placeholder: 'Ask the growth analyst…', 'aria-label': 'Message', onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const v = ta.value; ta.value = ''; send(v); } } });
    const sendBtn = h('button', { class: 'btn primary', onclick: () => { const v = ta.value; ta.value = ''; send(v); } }, 'Send');
    const status = h('span');
    chatEls = { body: h('div', { class: 'chat-body', 'aria-live': 'polite' }), status, send: sendBtn };
    const el = h('aside', { class: 'chat' + (APP.chatOpen ? '' : ' closed') }, h('div', { class: 'chat-head' }, h('b', null, 'AI Growth Analyst'), h('span', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => { APP.chat = []; APP.conv = {}; renderChat(); } }, 'New chat')),
      chatEls.body,
      h('div', { class: 'chat-foot' }, ta, h('div', { class: 'backend' }, status, sendBtn)));
    return el;
  }

  // ---------- render ----------
  let chatNode = null;
  function render() {
    const root = document.getElementById('app');
    const views = { overview: viewOverview, campaigns: viewCampaigns, diagnose: viewDiagnose, decide: viewDecide, execute: viewExecute, data: viewData };
    const scroll = root.querySelector('main') ? root.querySelector('main').scrollTop : 0;
    if (!chatNode) chatNode = chatPanel();
    chatNode.className = 'chat' + (APP.chatOpen ? '' : ' closed');
    let mainEl;
    try { mainEl = h('main', null, views[APP.tab]()); } catch (e) { console.error(e); mainEl = h('main', null, h('div', { class: 'msg err' }, 'View error: ' + e.message)); }
    root.replaceChildren(h('div', { class: 'app' }, header(), nav(), mainEl, chatNode));
    root.querySelector('main').scrollTop = scroll;
    renderChat();
  }
  window.GC = { APP, render, snap, send, tool: (name, args) => AI.makeExecutor(aiCtx({ tools: [], pending: [] }))(name, args) };
  render(); detect();
})();
