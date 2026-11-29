/* CampusFest Growth Center — metrics engine.
 * One source of truth for the dashboard AND the AI analyst. Pure functions over
 * (seed data + user overlay). Rules follow the dataset readme:
 *  - dedupe exact stable IDs (import retries)
 *  - attendee goals count DISTINCT EXTERNAL people with an admitted + verified check-in
 *  - status = latest history version effective at or before the selected end-of-day (IST)
 *  - nothing after the selected date may leak into that snapshot
 *  - anonymous daily counts (impressions, clicks, sessions, starts) are events, not people
 */
(function (root) {
  'use strict';

  const STAGES = ['impressions', 'clicks', 'sessions', 'starts', 'registered', 'confirmed', 'attended'];
  const STAGE_LABEL = {
    impressions: 'Impressions', clicks: 'Clicks', sessions: 'Landing sessions', starts: 'Form starts',
    registered: 'Registered people', confirmed: 'Confirmed (as of date)', attended: 'Verified visitors'
  };

  const DEFAULT_SETTINGS = {
    showPriorMode: 'benchmark',       // 'benchmark' | 'custom'
    showPriorGlobal: 0.72,            // PheedLoop median free-event no-show ~28% => 72% show (sourced benchmark)
    showPriorByCampaign: {},          // custom per-campaign priors, e.g. 2025 actuals for 2026 planning
    walkinPrior: 100,                 // assumption: unregistered walk-ins expected at the gate
    elasticity: 0.6,                  // assumption: attendees scale with spend^0.6 (diminishing returns)
    scaleCpvaRatio: 0.75,             // scale if cost per verified attendee <= 75% of target CPVA
    stopCpvaRatio: 1.5,               // cut if >= 150% of target CPVA
    stopShowRate: 0.55,               // cut if post-event show rate below 55%
    minSpendForVerdict: 5000,
    bottleneckIndex: 0.8,             // a stage converting < 80% of the portfolio rate is a bottleneck
    trendWorsePct: 0.3,               // cost per registration up > 30% vs prior 14 days => fix
    aiBackend: 'auto', geminiKey: '', geminiModel: 'gemini-flash-latest'
  };

  // ---------- small utils ----------
  const toObjs = (t) => t.rows.map((r) => { const o = {}; t.cols.forEach((c, i) => (o[c] = r[i])); return o; });
  const endOf = (d) => d + 'T23:59:59';
  const dayOf = (ts) => (ts ? String(ts).slice(0, 10) : null);
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
  const weekOf = (d) => { const x = new Date(d + 'T00:00:00Z'); const wd = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - wd); return x.toISOString().slice(0, 10); };
  const div = (a, b) => (b ? a / b : null);
  const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
  const r3 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000);
  const r0 = (x) => (x == null || !isFinite(x) ? null : Math.round(x));
  const uid = (p) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function dedupe(rows, key) {
    const seen = new Set(); const out = []; let removed = 0;
    for (const r of rows) { if (seen.has(r[key])) { removed++; continue; } seen.add(r[key]); out.push(r); }
    return { rows: out, removed };
  }

  // ---------- default user overlay ----------
  function emptyOverlay() {
    return {
      schema: 3,
      campaignEdits: {},   // id -> {status, planned_budget, owner_name, notes, ...}
      campaignsAdded: [],
      dailyEdits: {}, dailyAdded: [], dailyDeleted: [],
      peopleAdded: [], registrationsAdded: [], historyAdded: [], checkinsAdded: [],
      tasks: [], decisions: [], experiments: null, settings: {}, audit: [], tableReplacements: {}
    };
  }

  // ---------- build: merge seed + overlay, dedupe, index (independent of as-of date) ----------
  function build(seed, ov) {
    ov = ov || emptyOverlay();
    const S = (k) => (ov.tableReplacements && ov.tableReplacements[k]) ? ov.tableReplacements[k] : toObjs(seed[k]);
    const settings = Object.assign({}, DEFAULT_SETTINGS, ov.settings || {});
    const event = seed.event;
    const targets = S('targets').slice().sort((a, b) => (a.effective_at < b.effective_at ? -1 : 1));

    // campaigns + editable management fields
    const baseCamps = S('campaigns').concat(ov.campaignsAdded || []);
    const dailyRaw = S('daily').filter((r) => !(ov.dailyDeleted || []).includes(r.activity_id))
      .map((r) => Object.assign({}, r, (ov.dailyEdits || {})[r.activity_id] || {}))
      .concat(ov.dailyAdded || []);
    const daily = dedupe(dailyRaw, 'activity_id');
    const spendByCamp = {};
    daily.rows.forEach((r) => { spendByCamp[r.campaign_id] = (spendByCamp[r.campaign_id] || 0) + (+r.marketing_spend_inr || 0); });
    const totalSpendAll = Object.values(spendByCamp).reduce((a, b) => a + b, 0) || 1;
    const latestBudget = targets.length ? targets[targets.length - 1].marketing_budget_inr : 0;
    const campaigns = baseCamps.map((c) => {
      const e = (ov.campaignEdits || {})[c.campaign_id] || {};
      // The source has only a TOTAL budget. Default per-campaign plan = pro-rata share of the latest budget (labelled assumption).
      const defBudget = Math.round(((spendByCamp[c.campaign_id] || 0) / totalSpendAll) * latestBudget / 1000) * 1000;
      return Object.assign({ status: 'active', planned_budget: defBudget, budget_is_default: e.planned_budget == null, notes: '' }, c, e);
    });
    const campName = {}; campaigns.forEach((c) => (campName[c.campaign_id] = c.campaign_name));

    const peopleD = dedupe(S('people').concat(ov.peopleAdded || []), 'person_id');
    const people = peopleD.rows; const pById = {};
    people.forEach((p) => (pById[p.person_id] = p));
    const isExt = (pid) => pById[pid] && pById[pid].person_type === 'external';

    const interD = dedupe(S('interactions'), 'interaction_id');
    const regD = dedupe(S('registrations').concat(ov.registrationsAdded || []), 'registration_id');
    const histD = dedupe(S('reg_history').concat(ov.historyAdded || []), 'history_id');
    const ckD = dedupe(S('checkins').concat(ov.checkinsAdded || []), 'event_id');
    const checkinsRaw = S('checkins').concat(ov.checkinsAdded || []);

    const histByReg = {};
    histD.rows.slice().sort((a, b) => (a.effective_at < b.effective_at ? -1 : a.effective_at > b.effective_at ? 1 : (a.history_id < b.history_id ? -1 : 1)))
      .forEach((h) => { (histByReg[h.registration_id] = histByReg[h.registration_id] || []).push(h); });
    const regByPerson = {};
    regD.rows.forEach((r) => { if (!regByPerson[r.person_id]) regByPerson[r.person_id] = r; });

    const engagedBy = { brochure_download: new Map(), event_question_submitted: new Map(), opted_out: new Map(), nurture_email_clicked: new Map() };
    interD.rows.forEach((i) => {
      const m = engagedBy[i.event_type];
      if (m && (!m.has(i.person_id) || i.occurred_at < m.get(i.person_id))) m.set(i.person_id, i.occurred_at);
    });

    return {
      seed, ov, settings, event, targets, campaigns, campName, daily: daily.rows, people, pById, isExt,
      interactions: interD.rows, registrations: regD.rows, histByReg, regByPerson, checkins: ckD.rows, checkinsRaw, engagedBy,
      dq: {
        removed: { daily: daily.removed, people: peopleD.removed, interactions: interD.removed, registrations: regD.removed, reg_history: histD.removed, checkins: ckD.removed },
        raw: { daily: dailyRaw.length, people: peopleD.rows.length + peopleD.removed, interactions: interD.rows.length + interD.removed, registrations: regD.rows.length + regD.removed, reg_history: histD.rows.length + histD.removed, checkins: ckD.rows.length + ckD.removed }
      }
    };
  }

  // ---------- status as of a date ----------
  function statusAsOf(M, regId, end) {
    const h = M.histByReg[regId]; if (!h) return null;
    let s = null; for (const v of h) { if (v.effective_at <= end) s = v.status; else break; }
    return s;
  }
  function targetAsOf(M, end) {
    let t = M.targets[0];
    for (const x of M.targets) if (x.effective_at <= end) t = x;
    return t;
  }
  function eventPhase(M, asOf) {
    const start = dayOf(M.event.event_starts_at), finish = dayOf(M.event.event_ends_at);
    if (asOf < start) return { phase: 'pre-event', days_to_event: daysBetween(asOf, start) };
    if (asOf <= finish) return { phase: 'during-event', days_to_event: 0 };
    return { phase: 'post-event', days_to_event: 0 };
  }

  // ---------- the snapshot: everything known at end of `asOf` ----------
  function snapshot(M, asOf) {
    const end = endOf(asOf);
    const ph = eventPhase(M, asOf);
    const C = {};
    const blank = (id) => ({ campaign_id: id, campaign_name: M.campName[id] || (id ? id : 'Unattributed (walk-in)'), impressions: 0, clicks: 0, sessions: 0, starts: 0, reach_reported: 0, spend: 0,
      identified: 0, registered: 0, confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, attended: 0, opt_outs: 0, brochure: 0, questions: 0, credits: 0 });
    M.campaigns.forEach((c) => (C[c.campaign_id] = blank(c.campaign_id)));
    const get = (id) => (C[id || '__none'] = C[id || '__none'] || blank(id));

    M.daily.forEach((d) => {
      if (d.activity_date > asOf) return;
      const c = get(d.campaign_id);
      c.impressions += +d.impressions || 0; c.clicks += +d.clicks || 0; c.sessions += +d.landing_page_sessions || 0;
      c.starts += +d.registration_starts || 0; c.reach_reported += +d.reported_reach || 0; c.spend += +d.marketing_spend_inr || 0;
      if (+d.marketing_spend_inr < 0) c.credits += +d.marketing_spend_inr;
    });
    let identified = 0, excludedPeople = { internal: 0, staff: 0, test: 0 }, walkinsIdentified = 0;
    M.people.forEach((p) => {
      if (!p.first_seen_at || p.first_seen_at > end) return;
      if (p.person_type !== 'external') { excludedPeople[p.person_type] = (excludedPeople[p.person_type] || 0) + 1; return; }
      identified++;
      if (p.first_campaign_id) get(p.first_campaign_id).identified++; else walkinsIdentified++;
    });
    const regPeople = new Set(); let internalRegs = 0;
    const statusCounts = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, none: 0 };
    const regStatus = {};
    M.registrations.forEach((r) => {
      if (r.registered_at > end) return;
      if (!M.isExt(r.person_id)) { internalRegs++; return; }
      if (regPeople.has(r.person_id)) return;
      regPeople.add(r.person_id);
      const st = statusAsOf(M, r.registration_id, end) || 'none';
      regStatus[r.registration_id] = st;
      statusCounts[st] = (statusCounts[st] || 0) + 1;
      const c = get(r.campaign_id); c.registered++;
      if (c[st] != null) c[st]++;
      if (M.engagedBy.brochure_download.has(r.person_id) && M.engagedBy.brochure_download.get(r.person_id) <= end) c.brochure++;
      if (M.engagedBy.event_question_submitted.has(r.person_id) && M.engagedBy.event_question_submitted.get(r.person_id) <= end) c.questions++;
    });
    M.engagedBy.opted_out.forEach((t, pid) => {
      if (t > end || !M.isExt(pid)) return;
      const p = M.pById[pid]; const reg = M.regByPerson[pid];
      get((reg && reg.campaign_id) || (p && p.first_campaign_id)).opt_outs++;
    });
    // attendance: distinct external people with admitted + verified check-in by end
    const att = new Set(); const ckStats = { admitted_verified: 0, denied: 0, pending_or_unverified: 0, non_external: 0, repeat_scans: 0, manual: 0 };
    const byDay = {};
    M.checkins.forEach((k) => {
      if (k.occurred_at > end) return;
      if (!M.isExt(k.person_id)) { ckStats.non_external++; return; }
      if (k.result !== 'admitted' || k.verification !== 'verified') { if (k.result === 'denied') ckStats.denied++; else ckStats.pending_or_unverified++; return; }
      ckStats.admitted_verified++;
      if (k.source === 'manual') ckStats.manual++;
      const d = dayOf(k.occurred_at); (byDay[d] = byDay[d] || new Set()).add(k.person_id);
      if (att.has(k.person_id)) { ckStats.repeat_scans++; return; }
      att.add(k.person_id);
      const reg = M.regByPerson[k.person_id];
      get(reg ? reg.campaign_id : (k.campaign_id || null)).attended++;
    });
    let walkins = 0; att.forEach((pid) => { if (!M.regByPerson[pid]) walkins++; });

    // pacing (registrations per day, trailing 14 days) and projection to event day
    const pace14 = registrationsBetween(M, addDays(asOf, -13), asOf);
    const settings = M.settings;
    const prior = (id) => (settings.showPriorMode === 'custom' && settings.showPriorByCampaign[id] != null) ? settings.showPriorByCampaign[id] : settings.showPriorGlobal;
    const list = Object.values(C);
    const T = targetAsOf(M, end);
    const targetCpva = div(T.marketing_budget_inr, T.unique_external_visitors_goal);
    list.forEach((c) => {
      const p = pace14.byCampaign[c.campaign_id] || 0;
      const regRate = p / 14;
      c.reg_pace_per_day = r1(regRate);
      c.ctr = r3(div(c.clicks, c.impressions));
      c.session_to_start = r3(div(c.starts, c.sessions));
      c.start_to_registration = r3(div(c.registered, c.starts));
      c.session_to_registration = r3(div(c.registered, c.sessions));
      c.confirm_rate = r3(div(c.confirmed, c.registered));
      c.cost_per_registration = r1(div(c.spend, c.registered));
      if (ph.phase === 'post-event') {
        c.show_rate = r3(div(c.attended, c.registered));
        c.projected_attendees = c.attended;
        c.show_rate_basis = 'actual';
      } else {
        const futureRegs = regRate * (ph.days_to_event || 0);
        const projConfirmed = c.confirmed + futureRegs * (c.confirm_rate || 0.85);
        c.show_prior = prior(c.campaign_id);
        c.projected_registered = r0(c.registered + futureRegs);
        c.projected_attendees = ph.phase === 'during-event' ? Math.max(c.attended, r0(projConfirmed * c.show_prior)) : r0(projConfirmed * c.show_prior);
        c.show_rate = ph.phase === 'during-event' ? r3(div(c.attended, c.registered)) : null;
        c.show_rate_basis = settings.showPriorMode === 'custom' ? 'custom prior' : 'benchmark prior (assumption)';
      }
      c.cost_per_verified_attendee = r1(div(c.spend, ph.phase === 'post-event' ? c.attended : c.projected_attendees));
      c.cpva_basis = ph.phase === 'post-event' ? 'actual' : 'projected';
      const camp = M.campaigns.find((x) => x.campaign_id === c.campaign_id);
      c.status = camp ? camp.status : 'n/a'; c.owner_name = camp ? camp.owner_name : null;
      c.planned_budget = camp ? camp.planned_budget : null; c.budget_is_default = camp ? camp.budget_is_default : null;
      c.budget_used = r3(div(c.spend, c.planned_budget));
    });

    const tot = list.reduce((a, c) => { ['impressions', 'clicks', 'sessions', 'starts', 'spend', 'registered', 'confirmed', 'cancelled', 'waitlisted', 'interested', 'attended', 'opt_outs'].forEach((k) => (a[k] = (a[k] || 0) + c[k])); return a; }, {});
    const projectedAtt = ph.phase === 'post-event' ? att.size
      : list.filter((c) => c.campaign_id).reduce((a, c) => a + (c.projected_attendees || 0), 0) + (ph.phase === 'during-event' ? walkins : settings.walkinPrior);
    const out = {
      as_of: asOf, phase: ph.phase, days_to_event: ph.days_to_event,
      event: { name: M.event.event_name, starts: M.event.event_starts_at, ends: M.event.event_ends_at },
      targets: { version: T.target_version, effective_at: T.effective_at, identified_goal: T.identified_external_people_goal, registration_goal: T.registration_goal, visitors_goal: T.unique_external_visitors_goal, budget: T.marketing_budget_inr, target_cpva: r1(targetCpva) },
      totals: {
        identified_external_people: identified, registered_external_people: regPeople.size,
        status: statusCounts, verified_external_visitors: att.size, walkin_visitors: walkins,
        visitors_by_day: Object.fromEntries(Object.entries(byDay).map(([d, s]) => [d, s.size])),
        attended_both_days: (() => { const d = Object.values(byDay); if (d.length < 2) return 0; let n = 0; d[0].forEach((p) => { if (d.slice(1).some((s) => s.has(p))) n++; }); return n; })(),
        spend: tot.spend, impressions: tot.impressions, clicks: tot.clicks, sessions: tot.sessions, form_starts: tot.starts, opt_outs: tot.opt_outs,
        cost_per_registration: r1(div(tot.spend, regPeople.size)),
        cost_per_verified_attendee: r1(div(tot.spend, ph.phase === 'post-event' ? att.size : projectedAtt)),
        show_rate_registrants: ph.phase !== 'pre-event' ? r3(div(att.size - walkins, regPeople.size)) : null,
        projected_verified_visitors: r0(projectedAtt),
        projection_basis: ph.phase === 'post-event' ? 'actual (event over)' : `confirmed + 14-day registration pace × ${settings.showPriorMode === 'custom' ? 'custom per-campaign show priors' : 'benchmark show prior ' + Math.round(settings.showPriorGlobal * 100) + '%'} + ${settings.walkinPrior} walk-ins (assumptions)`,
        reg_pace_per_day: r1(pace14.total / 14)
      },
      vs_target: {
        identified_pct: r3(div(identified, T.identified_external_people_goal)),
        registered_pct: r3(div(regPeople.size, T.registration_goal)),
        visitors_pct: r3(div(att.size, T.unique_external_visitors_goal)),
        projected_visitors_pct: r3(div(projectedAtt, T.unique_external_visitors_goal)),
        budget_used_pct: r3(div(tot.spend, T.marketing_budget_inr)),
        budget_remaining: T.marketing_budget_inr - tot.spend
      },
      campaigns: list.filter((c) => c.campaign_id).sort((a, b) => (a.campaign_id < b.campaign_id ? -1 : 1)),
      unattributed: C.__none || null,
      data_quality: {
        duplicates_removed: M.dq.removed, raw_rows: M.dq.raw,
        excluded_people_types: excludedPeople, internal_registrations_excluded: internalRegs,
        checkins: ckStats, walkin_visitors_without_campaign: walkins,
        vendor_credits_inr: list.reduce((a, c) => a + c.credits, 0),
        naive_checkin_rows: M.checkinsRaw.filter((k) => k.occurred_at <= end).length,
        notes: ['Impressions, clicks, sessions and form starts are anonymous events, not unique people.',
          'Reported reach cannot be summed into unique people (no cross-day identity).',
          'Campaign attribution = campaign recorded on the registration; walk-ins are unattributed.',
          'Per-campaign budgets are not in the source; defaults are a pro-rata split of the total budget unless edited.']
      }
    };
    return out;
  }

  function registrationsBetween(M, from, to) {
    const byCampaign = {}; let total = 0;
    M.registrations.forEach((r) => {
      const d = dayOf(r.registered_at); if (d < from || d > to || !M.isExt(r.person_id)) return;
      byCampaign[r.campaign_id] = (byCampaign[r.campaign_id] || 0) + 1; total++;
    });
    return { byCampaign, total };
  }

  // ---------- time series ----------
  function series(M, { metric, campaign_id, granularity = 'week', from, to }) {
    from = from || dayOf(M.event.history_start); to = to || dayOf(M.event.history_end);
    const key = (d) => (granularity === 'day' ? d : weekOf(d));
    const buckets = {};
    const add = (d, k, v, cid) => { if (!d || d < from || d > to) return; if (campaign_id && cid !== campaign_id) return; const b = (buckets[key(d)] = buckets[key(d)] || {}); b[k] = (b[k] || 0) + v; };
    M.daily.forEach((x) => { add(x.activity_date, 'spend', +x.marketing_spend_inr || 0, x.campaign_id); add(x.activity_date, 'impressions', +x.impressions || 0, x.campaign_id); add(x.activity_date, 'clicks', +x.clicks || 0, x.campaign_id); add(x.activity_date, 'sessions', +x.landing_page_sessions || 0, x.campaign_id); add(x.activity_date, 'starts', +x.registration_starts || 0, x.campaign_id); });
    M.registrations.forEach((r) => { if (M.isExt(r.person_id)) add(dayOf(r.registered_at), 'registrations', 1, r.campaign_id); });
    const seen = new Set();
    M.checkins.slice().sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1)).forEach((k) => {
      if (!M.isExt(k.person_id) || k.result !== 'admitted' || k.verification !== 'verified' || seen.has(k.person_id)) return;
      seen.add(k.person_id); const reg = M.regByPerson[k.person_id];
      add(dayOf(k.occurred_at), 'new_verified_visitors', 1, reg ? reg.campaign_id : null);
    });
    M.people.forEach((p) => { if (p.person_type === 'external') add(dayOf(p.first_seen_at), 'identified_people', 1, p.first_campaign_id); });
    const rows = Object.keys(buckets).sort().map((b) => {
      const v = buckets[b];
      return Object.assign({ period: b }, v, { cost_per_registration: r1(div(v.spend, v.registrations)), ctr: r3(div(v.clicks, v.impressions)) });
    });
    if (metric) return rows.map((r) => ({ period: r.period, [metric]: r[metric] == null ? 0 : r[metric] }));
    return rows;
  }

  // ---------- diagnosis ----------
  function bottlenecks(M, asOf) {
    const s = snapshot(M, asOf);
    const stages = [
      ['ctr', 'Impression → click', 'clicks', 'impressions'],
      ['click_to_session', 'Click → landing session', 'sessions', 'clicks'],
      ['session_to_start', 'Session → form start', 'starts', 'sessions'],
      ['start_to_registration', 'Form start → registration', 'registered', 'starts'],
      ['confirm_rate', 'Registration → confirmed', 'confirmed', 'registered'],
    ];
    if (s.phase !== 'pre-event') stages.push(['show_rate', 'Registered → verified visitor', 'attended', 'registered']);
    const T = s.campaigns.reduce((a, c) => { ['impressions', 'clicks', 'sessions', 'starts', 'registered', 'confirmed', 'attended'].forEach((k) => (a[k] = (a[k] || 0) + c[k])); return a; }, {});
    const portfolio = {}; stages.forEach(([k, , n, d]) => (portfolio[k] = div(T[n], T[d])));
    const rows = s.campaigns.filter((c) => c.impressions > 0 || c.registered > 0).map((c) => {
      const st = stages.map(([k, label, n, d]) => { const v = div(c[n], c[d]); return { stage: k, label, value: r3(v), portfolio: r3(portfolio[k]), index: r3(v != null && portfolio[k] ? v / portfolio[k] : null), numerator: c[n], denominator: c[d] }; });
      const worst = st.filter((x) => x.index != null).sort((a, b) => a.index - b.index)[0];
      return { campaign_id: c.campaign_id, campaign_name: c.campaign_name, stages: st, worst_stage: worst ? worst.label : null, worst_index: worst ? worst.index : null, is_bottleneck: !!(worst && worst.index < M.settings.bottleneckIndex) };
    });
    // largest absolute leak in people terms
    const leaks = s.campaigns.map((c) => ({ campaign_name: c.campaign_name, registered_not_confirmed: c.registered - c.confirmed, confirmed_not_attended: s.phase === 'post-event' ? Math.max(0, c.confirmed - c.attended) : null, registered_not_attended: s.phase === 'post-event' ? c.registered - c.attended : null }));
    return { as_of: asOf, phase: s.phase, portfolio: Object.fromEntries(Object.entries(portfolio).map(([k, v]) => [k, r3(v)])), campaigns: rows, people_leaks: leaks,
      caveat: 'Form starts are anonymous events and registrations are identified people, so start→registration mixes two populations; treat it as an index, not a true rate.' };
  }

  function trendCheck(M, asOf) {
    const out = {};
    const a = addDays(asOf, -13), b = addDays(asOf, -27), bEnd = addDays(asOf, -14);
    M.campaigns.forEach((c) => {
      const cur = series(M, { campaign_id: c.campaign_id, granularity: 'day', from: a, to: asOf });
      const prev = series(M, { campaign_id: c.campaign_id, granularity: 'day', from: b, to: bEnd });
      const sum = (rows, k) => rows.reduce((x, r) => x + (r[k] || 0), 0);
      const cpr = (rows) => div(sum(rows, 'spend'), sum(rows, 'registrations'));
      const c1 = cpr(cur), c0 = cpr(prev);
      out[c.campaign_id] = { last14_spend: sum(cur, 'spend'), last14_registrations: sum(cur, 'registrations'), last14_cost_per_registration: r1(c1),
        prior14_spend: sum(prev, 'spend'), prior14_registrations: sum(prev, 'registrations'), prior14_cost_per_registration: r1(c0),
        change_pct: r3(c1 != null && c0 ? (c1 - c0) / c0 : null) };
    });
    return out;
  }

  function recommendations(M, asOf) {
    const s = snapshot(M, asOf); const b = bottlenecks(M, asOf); const tr = trendCheck(M, asOf); const st = M.settings;
    const target = s.targets.target_cpva;
    return { as_of: asOf, target_cpva: target, target_basis: `${s.targets.version}: budget ₹${s.targets.budget} ÷ visitor goal ${s.targets.visitors_goal}`,
      rules: `Ramp guard: a channel whose registrations grew ≥30% vs the prior 14 days is never CUT before the event (FIX + re-check instead). SCALE if cost per verified attendee ≤ ${st.scaleCpvaRatio}× target and not worsening; CUT if ≥ ${st.stopCpvaRatio}× target or post-event show rate < ${st.stopShowRate}; FIX if a funnel stage converts < ${st.bottleneckIndex}× portfolio or cost/registration rose > ${st.trendWorsePct * 100}% vs prior 14 days; otherwise KEEP. Campaigns with spend < ₹${st.minSpendForVerdict} get INSUFFICIENT DATA.`,
      items: s.campaigns.map((c) => {
        const bn = b.campaigns.find((x) => x.campaign_id === c.campaign_id); const t = tr[c.campaign_id] || {};
        const cp = c.cost_per_verified_attendee; const reasons = []; let verdict = 'KEEP';
        if (c.spend < st.minSpendForVerdict || cp == null) { verdict = 'INSUFFICIENT DATA'; reasons.push(`Only ₹${c.spend} spent so far — not enough evidence.`); }
        else {
          const ratio = cp / target;
          reasons.push(`Cost per verified attendee ₹${cp} (${c.cpva_basis}) = ${r1(ratio * 100)}% of target ₹${target}.`);
          if (c.show_rate != null) reasons.push(`Show rate ${r1(c.show_rate * 100)}% (${c.show_rate_basis}).`);
          if (s.phase === 'pre-event' && t.change_pct != null) reasons.push(`Cost/registration last 14d ₹${t.last14_cost_per_registration} vs prior 14d ₹${t.prior14_cost_per_registration} (${t.change_pct > 0 ? '+' : ''}${r1(t.change_pct * 100)}%).`);
          // trend only matters while the campaign is live; after the event it describes wind-down spend
          const worsening = s.phase === 'pre-event' && t.change_pct != null && t.change_pct > st.trendWorsePct;
          const bnTxt = bn && bn.is_bottleneck ? `Weakest stage: ${bn.worst_stage} at ${r1(bn.worst_index * 100)}% of portfolio rate.` : null;
          // ramp guard: a channel whose registrations are accelerating is still ramping (2025 lesson: College Partnerships looked
          // expensive on 11 Mar, then became the best channel). Do not cut it on a projection; re-check in 7 days.
          const accelerating = s.phase === 'pre-event' && t.prior14_registrations > 0 && t.last14_registrations >= 1.3 * t.prior14_registrations;
          if ((ratio >= st.stopCpvaRatio || (s.phase === 'post-event' && c.show_rate != null && c.show_rate < st.stopShowRate)) && accelerating) {
            verdict = 'FIX'; reasons.push(`Would be CUT on cost, but registrations are accelerating (${t.last14_registrations} in last 14d vs ${t.prior14_registrations} before) — still ramping. Re-check in 7 days.`); if (bnTxt) reasons.push(bnTxt);
          }
          else if (ratio >= st.stopCpvaRatio || (s.phase === 'post-event' && c.show_rate != null && c.show_rate < st.stopShowRate)) { verdict = 'CUT'; if (bnTxt) reasons.push(bnTxt); }
          else if (ratio <= st.scaleCpvaRatio && !worsening) { verdict = 'SCALE'; if (bnTxt) reasons.push(bnTxt + ' Fixing it is upside, not a blocker.'); }
          else if (bnTxt || worsening) { verdict = 'FIX'; if (bnTxt) reasons.push(bnTxt); if (worsening) reasons.push('Cost per registration is rising faster than the threshold.'); }
        }
        if (c.status === 'stopped') reasons.push('Campaign is already marked stopped.');
        return { campaign_id: c.campaign_id, campaign_name: c.campaign_name, verdict, reasons, cost_per_verified_attendee: cp, cpva_basis: c.cpva_basis, spend: c.spend, status: c.status };
      }) };
  }

  // ---------- scenario: reallocate budget with diminishing returns ----------
  function simulate(M, asOf, moves, elasticityOverride) {
    const s = snapshot(M, asOf); const e = elasticityOverride || M.settings.elasticity;
    const spend = {}; s.campaigns.forEach((c) => (spend[c.campaign_id] = c.spend));
    const newSpend = Object.assign({}, spend);
    const errs = [];
    (moves || []).forEach((m) => {
      const amt = +m.amount || 0;
      if (m.from && newSpend[m.from] == null) errs.push('Unknown campaign ' + m.from);
      if (m.to && newSpend[m.to] == null) errs.push('Unknown campaign ' + m.to);
      if (m.from) newSpend[m.from] -= amt; if (m.to) newSpend[m.to] += amt;
    });
    Object.keys(newSpend).forEach((k) => { if (newSpend[k] < 0) { errs.push(`${k} would go below ₹0; clamped.`); newSpend[k] = 0; } });
    const rows = s.campaigns.map((c) => {
      const base = c.projected_attendees || 0; const s0 = spend[c.campaign_id], s1 = newSpend[c.campaign_id];
      const after = s0 > 0 ? base * Math.pow(s1 / s0, e) : base; // channels with no spend history cannot be extrapolated
      return { campaign_id: c.campaign_id, campaign_name: c.campaign_name, spend_before: s0, spend_after: s1, attendees_before: r0(base), attendees_after: r0(after), delta: r0(after - base), cpva_after: r1(div(s1, after)) };
    });
    const before = rows.reduce((a, r) => a + r.attendees_before, 0), after = rows.reduce((a, r) => a + r.attendees_after, 0);
    return { as_of: asOf, basis: s.phase === 'post-event' ? 'actual attendees by campaign' : 'projected attendees by campaign', elasticity: e,
      assumption: `Attendees scale with (new spend ÷ old spend)^${e}. This is a planning assumption (diminishing returns), not an observed causal effect.`,
      rows, total_before: before, total_after: after, total_delta: after - before, warnings: errs };
  }

  // ---------- generic query over clean views (for unfamiliar questions) ----------
  const VIEW_FIELDS = {
    registrations: ['registration_id', 'person_id', 'campaign_id', 'campaign_name', 'registered_at', 'registered_date', 'registered_week', 'status', 'attended', 'brochure_downloaded', 'question_submitted', 'days_before_event'],
    people: ['person_id', 'person_name', 'person_type', 'first_seen_at', 'first_seen_date', 'first_touch_source', 'first_campaign_id', 'first_campaign_name', 'registered', 'attended'],
    checkins: ['event_id', 'person_id', 'person_type', 'campaign_id', 'campaign_name', 'occurred_at', 'occurred_date', 'result', 'verification', 'source', 'counts_as_verified_visit'],
    interactions: ['interaction_id', 'person_id', 'campaign_id', 'campaign_name', 'occurred_at', 'occurred_date', 'occurred_week', 'event_type'],
    daily_marketing: ['activity_id', 'campaign_id', 'campaign_name', 'activity_date', 'activity_week', 'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr', 'platform'],
    campaigns: ['campaign_id', 'campaign_name', 'channel', 'target_audience', 'objective', 'owner_name', 'status', 'planned_budget', 'planned_start_at', 'planned_end_at'],
    tasks: ['id', 'title', 'campaign_id', 'owner', 'due_date', 'status', 'priority', 'created_by', 'created_at'],
    decisions: ['id', 'campaign_id', 'decision', 'rationale', 'date', 'created_by']
  };
  function view(M, table, asOf) {
    const end = endOf(asOf); const evStart = dayOf(M.event.event_starts_at);
    const attSet = new Set();
    M.checkins.forEach((k) => { if (k.occurred_at <= end && M.isExt(k.person_id) && k.result === 'admitted' && k.verification === 'verified') attSet.add(k.person_id); });
    switch (table) {
      case 'registrations': return M.registrations.filter((r) => r.registered_at <= end && M.isExt(r.person_id)).map((r) => {
        const b = M.engagedBy.brochure_download.get(r.person_id), q = M.engagedBy.event_question_submitted.get(r.person_id);
        return { registration_id: r.registration_id, person_id: r.person_id, campaign_id: r.campaign_id, campaign_name: M.campName[r.campaign_id], registered_at: r.registered_at, registered_date: dayOf(r.registered_at), registered_week: weekOf(dayOf(r.registered_at)), status: statusAsOf(M, r.registration_id, end), attended: attSet.has(r.person_id), brochure_downloaded: !!(b && b <= end), question_submitted: !!(q && q <= end), days_before_event: daysBetween(dayOf(r.registered_at), evStart) };
      });
      case 'people': return M.people.filter((p) => p.first_seen_at && p.first_seen_at <= end).map((p) => ({ person_id: p.person_id, person_name: p.person_name, person_type: p.person_type, first_seen_at: p.first_seen_at, first_seen_date: dayOf(p.first_seen_at), first_touch_source: p.first_touch_source, first_campaign_id: p.first_campaign_id, first_campaign_name: M.campName[p.first_campaign_id] || null, registered: !!(M.regByPerson[p.person_id] && M.regByPerson[p.person_id].registered_at <= end), attended: attSet.has(p.person_id) }));
      case 'checkins': return M.checkins.filter((k) => k.occurred_at <= end).map((k) => ({ event_id: k.event_id, person_id: k.person_id, person_type: (M.pById[k.person_id] || {}).person_type, campaign_id: k.campaign_id, campaign_name: M.campName[k.campaign_id] || 'Unattributed', occurred_at: k.occurred_at, occurred_date: dayOf(k.occurred_at), result: k.result, verification: k.verification, source: k.source, counts_as_verified_visit: M.isExt(k.person_id) && k.result === 'admitted' && k.verification === 'verified' }));
      case 'interactions': return M.interactions.filter((i) => i.occurred_at <= end).map((i) => ({ interaction_id: i.interaction_id, person_id: i.person_id, campaign_id: i.campaign_id, campaign_name: M.campName[i.campaign_id], occurred_at: i.occurred_at, occurred_date: dayOf(i.occurred_at), occurred_week: weekOf(dayOf(i.occurred_at)), event_type: i.event_type }));
      case 'daily_marketing': return M.daily.filter((d) => d.activity_date <= asOf).map((d) => Object.assign({}, d, { campaign_name: M.campName[d.campaign_id], activity_week: weekOf(d.activity_date) }));
      case 'campaigns': return M.campaigns.map((c) => { const o = {}; VIEW_FIELDS.campaigns.forEach((f) => (o[f] = c[f])); return o; });
      case 'tasks': return (M.ov.tasks || []).slice();
      case 'decisions': return (M.ov.decisions || []).slice();
      default: throw new Error(`Unknown table "${table}". Available: ${Object.keys(VIEW_FIELDS).join(', ')}`);
    }
  }
  function query(M, asOf, q) {
    const table = q.table; if (!VIEW_FIELDS[table]) throw new Error(`Unknown table "${table}". Available: ${Object.keys(VIEW_FIELDS).join(', ')}`);
    const fields = VIEW_FIELDS[table];
    const chk = (f) => { if (!fields.includes(f)) throw new Error(`Field "${f}" is not in ${table}. Fields: ${fields.join(', ')}. If the question needs a field that is not listed, the data cannot answer it.`); };
    let rows = view(M, table, asOf);
    (q.filters || []).forEach((f) => {
      chk(f.field);
      const v = f.value;
      const ops = { eq: (x) => x == v || String(x) === String(v), neq: (x) => !(x == v || String(x) === String(v)), in: (x) => (Array.isArray(v) ? v : [v]).map(String).includes(String(x)), gt: (x) => x > v, gte: (x) => x >= v, lt: (x) => x < v, lte: (x) => x <= v, contains: (x) => String(x || '').toLowerCase().includes(String(v).toLowerCase()), is_null: (x) => x == null || x === '', not_null: (x) => !(x == null || x === '') };
      const fn = ops[f.op || 'eq']; if (!fn) throw new Error('Unknown op ' + f.op);
      rows = rows.filter((r) => fn(r[f.field]));
    });
    const gb = q.group_by || []; gb.forEach(chk);
    const metrics = (q.metrics && q.metrics.length) ? q.metrics : [{ op: 'count' }];
    metrics.forEach((m) => { if (m.field) chk(m.field); });
    const groups = new Map();
    rows.forEach((r) => { const k = JSON.stringify(gb.map((g) => r[g])); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    let out = [...groups.entries()].map(([k, rs]) => {
      const o = {}; JSON.parse(k).forEach((v, i) => (o[gb[i]] = v));
      metrics.forEach((m) => {
        const name = m.as || (m.op + (m.field ? '_' + m.field : ''));
        const vals = m.field ? rs.map((r) => r[m.field]) : rs;
        const nums = vals.map((x) => (typeof x === 'boolean' ? (x ? 1 : 0) : +x)).filter((x) => isFinite(x));
        o[name] = m.op === 'count' ? rs.length : m.op === 'count_distinct' ? new Set(vals).size : m.op === 'sum' ? nums.reduce((a, b) => a + b, 0)
          : m.op === 'avg' ? r3(nums.reduce((a, b) => a + b, 0) / (nums.length || NaN)) : m.op === 'min' ? (vals.length ? vals.reduce((a, b) => (a < b ? a : b)) : null) : m.op === 'max' ? (vals.length ? vals.reduce((a, b) => (a > b ? a : b)) : null)
          : (() => { throw new Error('Unknown metric op ' + m.op); })();
      });
      return o;
    });
    if (q.sort) { const [f, dir] = [q.sort.field, q.sort.dir === 'asc' ? 1 : -1]; out.sort((a, b) => (a[f] > b[f] ? dir : a[f] < b[f] ? -dir : 0)); }
    const total = out.length; const lim = Math.min(q.limit || 50, 200);
    return { table, as_of: asOf, matched_rows: rows.length, groups: total, rows: out.slice(0, lim), truncated: total > lim };
  }

  // ---------- safe calculator (no eval) ----------
  function calculate(expr) {
    const s = String(expr).replace(/,/g, '').replace(/₹/g, ''); let i = 0;
    const peek = () => s[i], skip = () => { while (s[i] === ' ') i++; };
    function num() { skip(); let st = i; while (/[0-9.]/.test(s[i] || '')) i++; if (st === i) throw new Error('Expected number at ' + i); let v = parseFloat(s.slice(st, i)); skip(); if (s[i] === '%') { i++; v /= 100; } return v; }
    function atom() {
      skip();
      if (peek() === '(') { i++; const v = expr0(); skip(); if (s[i++] !== ')') throw new Error('Missing )'); return v; }
      if (peek() === '-') { i++; return -atom(); }
      const m = /^(min|max|round|abs|sqrt|pow)\(/.exec(s.slice(i));
      if (m) { i += m[0].length; const args = [expr0()]; skip(); while (s[i] === ',') { i++; args.push(expr0()); skip(); } if (s[i++] !== ')') throw new Error('Missing )'); return Math[m[1]](...args); }
      return num();
    }
    function pow() { let v = atom(); skip(); while (s[i] === '^') { i++; v = Math.pow(v, atom()); skip(); } return v; }
    function term() { let v = pow(); skip(); while (s[i] === '*' || s[i] === '/') { const o = s[i++]; const r = pow(); v = o === '*' ? v * r : v / r; skip(); } return v; }
    function expr0() { let v = term(); skip(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const r = term(); v = o === '+' ? v + r : v - r; skip(); } return v; }
    const v = expr0(); skip(); if (i < s.length) throw new Error('Unexpected "' + s.slice(i) + '"');
    return { expression: expr, result: Math.round(v * 1e6) / 1e6 };
  }

  // ---------- experiments: the Rs99 refundable deposit A/B test ----------
  function defaultExperiments() {
    return [{ id: 'EXP-DEPOSIT', name: '₹99 refundable deposit — Paid Social', campaign_id: 'C02', status: 'planned', simulated: true,
      hypothesis: 'A ₹99 deposit refunded at check-in filters low-intent sign-ups: registrations fall less than the show rate rises, so cost per verified attendee drops.',
      data_label: 'SIMULATED example inputs — replace with live numbers. Not part of the source dataset.',
      arms: { control: { label: 'Free registration', sessions: 1200, registrations: 156, deposits_paid: 0, d7_confirm_replies: 94, attendees: null },
        deposit: { label: '₹99 deposit (refund at gate)', sessions: 1180, registrations: 118, deposits_started: 140, deposits_paid: 118, d7_confirm_replies: 101, attendees: null } },
      thresholds: { reg_drop_scale: 0.25, reg_drop_stop: 0.36, deposit_completion_min: 0.7, confirm_reply_min: 0.8, show_rate_min: 0.72, min_registrations_per_arm: 74 } }];
  }
  function evaluateExperiment(x) {
    const c = x.arms.control, d = x.arms.deposit, th = x.thresholds;
    const cr = div(c.registrations, c.sessions), dr = div(d.registrations, d.sessions);
    const drop = cr ? 1 - dr / cr : null;
    const completion = div(d.deposits_paid, d.deposits_started);
    const confirmC = div(c.d7_confirm_replies, c.registrations), confirmD = div(d.d7_confirm_replies, d.registrations);
    const showC = c.attendees != null ? div(c.attendees, c.registrations) : null, showD = d.attendees != null ? div(d.attendees, d.registrations) : null;
    const checks = [];
    const enough = Math.min(c.registrations, d.registrations) >= th.min_registrations_per_arm;
    checks.push({ check: 'Sample size per arm', value: Math.min(c.registrations, d.registrations), threshold: '≥ ' + th.min_registrations_per_arm + ' (power 80% for 50%→72% show)', pass: enough });
    checks.push({ check: 'Registration drop (session→registration)', value: r3(drop), threshold: `scale ≤ ${th.reg_drop_scale}; stop > ${th.reg_drop_stop} (breakeven)`, pass: drop != null && drop <= th.reg_drop_scale, stop: drop != null && drop > th.reg_drop_stop });
    checks.push({ check: 'Deposit completion (paid ÷ started)', value: r3(completion), threshold: '≥ ' + th.deposit_completion_min, pass: completion != null && completion >= th.deposit_completion_min });
    checks.push({ check: 'D-7 "I\'m coming" replies (deposit arm)', value: r3(confirmD), threshold: '≥ ' + th.confirm_reply_min + ' (leading indicator)', pass: confirmD != null && confirmD >= th.confirm_reply_min, compare: r3(confirmC) });
    if (showD != null) checks.push({ check: 'Show rate (deposit arm)', value: r3(showD), threshold: '≥ ' + th.show_rate_min, pass: showD >= th.show_rate_min, compare: r3(showC) });
    const attPerSessionC = showC != null ? cr * showC : (confirmC != null ? cr * confirmC : null);
    const attPerSessionD = showD != null ? dr * showD : (confirmD != null ? dr * confirmD : null);
    const showMeasured = showD != null && showC != null;
    let verdict = 'COLLECTING DATA';
    if (checks.some((k) => k.stop)) verdict = 'STOP — deposit loses more registrations than breakeven';
    else if (!enough) verdict = 'COLLECTING DATA — sample too small to decide';
    else if (checks.every((k) => k.pass)) verdict = showMeasured ? 'SCALE — measured show rate confirms it; extend deposit to Creator Partners'
      : 'PROVISIONAL SCALE — leading signals pass; extend to Creators only as a second test until show rate is measured at the event';
    else verdict = 'CHANGE — keep testing (try ₹49, or food-credit framing)';
    const evidence = x.simulated ? 'none — simulated example inputs' : showMeasured ? 'measured attendance' : 'leading indicators only (no attendance measured yet)';
    if (x.simulated) verdict = 'NO DECISION — inputs are simulated examples. With real numbers like these the rule would read: ' + verdict;
    return { id: x.id, name: x.name, data_label: x.data_label, simulated: !!x.simulated, evidence_basis: evidence, verdict, checks,
      expected_attendees_per_1000_sessions: { control: r1(attPerSessionC * 1000), deposit: r1(attPerSessionD * 1000), basis: showD != null ? 'actual show rate' : 'D-7 confirm replies as proxy for show rate (leading indicator)' } };
  }

  const DATA_DICTIONARY = {
    available: {
      daily_marketing: 'Per campaign per day: impressions, clicks, reported_reach, landing_page_sessions, registration_starts (all ANONYMOUS events), marketing_spend_inr (net, credits negative).',
      people: 'Identified people: person_type (external/internal/staff/test), first_seen_at, first_touch_source (campaign/walk_in/internal_registration/event_access), first_campaign.',
      interactions: 'Identified actions: page_visit, brochure_download, registration_start, event_question_submitted, nurture_email_sent/opened/clicked, opted_out.',
      registrations: 'One registration per person with acquisition campaign and timestamp; status history (interested/confirmed/cancelled/waitlisted) by effective time.',
      checkins: 'Admission attempts on 12–13 Apr: result (admitted/denied/pending), verification, source (scanner/manual). Only admitted+verified external counts as a visit.',
      targets: 'Two dated target versions: identified people, registrations, unique external visitors, marketing budget.',
      management: 'Editable in this app: campaign status/budget/owner/notes, added daily rows, tasks, decisions, experiment inputs.'
    },
    not_available: ['Ticket price or revenue (registration appears free)', 'Demographics: age, gender, college, city, year of study', 'Venue capacity', 'Per-campaign approved budgets (only a total)',
      'Unique reach across days', 'Causal / incremental impact of any campaign or sponsor activation', 'Reasons for cancellation, denial or no-show', 'Sponsor revenue (attendee dataset only)', 'Anything about 2026 or a real Chennai event — the dataset is a fictional 2025 event'],
    definitions: {
      verified_external_visitor: 'Distinct external person with ≥1 admitted + verified check-in up to the selected date.',
      registered_external_people: 'Distinct external people with a registration created up to the selected date.',
      show_rate: 'Registered people who became verified visitors ÷ registered people (post-event only).',
      cost_per_verified_attendee: 'Net spend ÷ verified visitors (post-event) or ÷ projected visitors (pre-event, uses a show-rate prior).',
      attribution: 'Registration campaign (recorded acquisition source). Alternative: first-touch campaign on the person record.'
    }
  };

  root.GCEngine = { build, snapshot, series, bottlenecks, trendCheck, recommendations, simulate, query, view, calculate, evaluateExperiment, defaultExperiments, emptyOverlay, DEFAULT_SETTINGS, DATA_DICTIONARY, VIEW_FIELDS, STAGES, STAGE_LABEL, util: { addDays, daysBetween, dayOf, weekOf, uid, r1, r3, r0, div, endOf } };
})(typeof window !== 'undefined' ? window : globalThis);
