# CampusFest Growth Center: Attendee Growth (Challenge A)

**Lakavath Karthik Naik · IIT Madras · RISA Labs Growth APM assignment**

> **Thesis: stop buying registrations, start buying attendance.**
> The north-star unit metric is **cost per verified attendee (CPVA)**: net marketing spend ÷ distinct external people who were *admitted and verified* at the gate. Cost per sign-up is not the target.

| Deliverable | Where |
|---|---|
| 3-slide strategy (PDF) | Exported from the Slides deck (`RISA Growth APM — CampusFest Attendee Growth Strategy`) |
| Working product | `index.html` + `src/` + `api/chat.js` (deploy to Vercel, see **Setup**). A Claude-hosted copy also exists for the owner's demo |
| This README | Research, assumptions, calculations, framework, setup, tests, limitations |

---

## 1. Results at a glance

| | 2025 (cleaned data) | 2026 base | 2026 stretch |
|---|---|---|---|
| Verified external visitors | **2,050** | **2,443** (+19%) | **2,955** (venue cap; demand ≈ 3,345) |
| Marketing budget | ₹2,74,000 spent of ₹3,00,000 | ₹3,00,000 | ₹3,00,000 |
| Cost per verified attendee | ₹133.7 | ₹123 | ₹102 |

Same budget, ~19% more real visitors in the base case. The gain comes from moving money out of channels that buy sign-ups and into channels that buy attendance.

## 2. City: Chennai

- **Sourced:** Chennai district has 443 higher-education institutions (28 universities, 415 colleges) per the 2026 AISHE directory, as summarised by RAYSolute. That is a dense base of college clubs, which is the best-performing channel.
- **Personal advantage (stated as such):** I study at IIT Madras and have coordinated Saarang teams (Ambience, DevOps). That gives day-one access to the two cheapest channels, clubs and campus ambassadors.
- **Risks:** April heat and the end-semester exam calendar. Mitigation: evening programming, and dates before end-sems.
- Alternative considered: Bengaluru has more colleges, but I would start without a network there.

## 3. Data cleaning: what "attendance" means

The dataset's readme sets the rules, and the engine (`src/engine.js`) implements them:

1. Deduplicate exact stable IDs (import retries): daily marketing −2, registration history −4, check-ins −20.
2. Only **external** people count. Excluded: 40 internal, 10 staff, 10 test.
3. A visit = **admitted + verified** check-in. Excluded: 50 denied, 30 pending/unverified.
4. Count **distinct people**. 1,200 check-ins are the same person on day 2 or a re-scan; 725 people came both days.
5. Registration status = **latest history version effective at or before the selected end-of-day (IST)**. Nothing after the selected date may leak into that snapshot.
6. Impressions, clicks, sessions and form starts are anonymous events, not people. Reported reach cannot be summed.
7. Attribution = the campaign recorded on the registration. Walk-ins (125) are unattributed. The alternative is first-touch campaign (in `people`); the app's `query_data` tool can use either.

**3,390 raw check-in rows → 2,050 distinct verified external visitors.** A naive count overstates attendance by 65%.

### 2025 baseline by campaign (verified against an independent pandas analysis, `analysis/analyze.py`)

| Campaign | Spend | Registered | Visitors | Show rate | ₹ / registration | ₹ / verified visitor |
|---|---:|---:|---:|---:|---:|---:|
| Campus Ambassadors | ₹42,000 | 520 | 390 | 75.0% | ₹80.8 | ₹107.7 |
| **Paid Social** | ₹93,000 | 680 | 340 | **50.0%** | ₹136.8 | **₹273.5** |
| **Creator Partners** | ₹59,000 | 350 | 175 | **50.0%** | ₹168.6 | **₹337.1** |
| College Partnerships | ₹31,000 | 450 | 385 | **85.6%** | ₹68.9 | ₹80.5 |
| Student Referrals | ₹19,000 | 350 | 275 | 78.6% | ₹54.3 | **₹69.1** |
| Organic Search | ₹14,000 | 250 | 195 | 78.0% | ₹56.0 | ₹71.8 |
| Community Groups | ₹16,000 | 200 | 165 | 82.5% | ₹80.0 | ₹97.0 |
| Walk-ins (no campaign) | – | – | 125 | – | – | – |
| **Total** | **₹2,74,000** | **2,800** | **2,050** | 68.8%* | ₹97.9 | **₹133.7** |

\*Registrant show rate excludes walk-ins (1,925 ÷ 2,800).

**Key findings**
- Paid Social + Creators took **55.5% of spend** (₹1,52,000) but brought **26.8% of campaign visitors** (515 of 1,925).
- Paid Social got more expensive as it scaled: cost per registration was **₹113 in February and ₹199 in March**.
- Paid Social had the most opt-outs (117).
- **Leading indicators that work:** brochure downloaders showed up **74.7% vs 61.9%**; people who asked a question **79.4% vs 68.0%**.
- **One that doesn't:** nurture-email opens and clicks showed no difference (68.9% vs 68.7%).
- Pipeline left on the table: 88 waitlisted and 29 stuck at "interested" never converted; 575 confirmed people did not show.

## 4. Growth model (`analysis/model.py`)

**Method.** For each channel *c*:

```
registrations_2026(c) = registrations_2025(c) × (spend_2026(c) / spend_2025(c)) ^ e
visitors_2026(c)      = registrations_2026(c) × show_rate(c)
total                 = Σ visitors + waitlist release + shuttles + walk-ins, capped at venue capacity
```

`e` is spend elasticity: an assumption about diminishing returns. Every other rate is a 2025 per-channel actual.

**Budget allocation (₹3,00,000):** College Partnerships/Squads 75k · Referrals 50k · Ambassadors 45k · Paid Social 35k · Community 20k · Creators 20k · Organic 15k · Reminders/overbooking 10k · Reserve 30k. The reserve is released at the week-6 checkpoint. The base case conservatively assumes it earns nothing.

### Assumptions (sourced vs assumed)

| Parameter | Base | Stretch | Basis |
|---|---|---|---|
| Spend elasticity `e` | 0.6 | 0.8 | **Assumption.** Paid Social's rising cost per sign-up shows diminishing returns; the club and referral channels got cheaper as they ramped |
| Deposit effect (Paid Social) | sign-ups −25%, show 72% | sign-ups −15%, show 78% | **External evidence + assumption.** Basecamp's refundable $100 deposit: sign-ups −35%, turnout +32% (single case). PheedLoop: paid vs non-paying attendees at the *same* event differ by only 2–4 pts, so the effect may be mostly filtering. Hence an A/B test |
| Referral show-rate lift (reward on check-in) | +3 pts | +6 pts | Assumption |
| Waitlist release | +60 | +90 | Derived: 117 stuck registrants × 77% confirmed show rate ≈ 90; base captures two-thirds |
| Reminder lift | 0 | +5% show | Assumption |
| Shuttles | 0 | +150 | Assumption: 4 buses × 2 days × 2 inbound trips × 50 seats = 800 seats × 40% fill × ~50% incremental. Sponsor-funded |
| Walk-ins | 125 | 150 | 2025 actual / assumption |
| Venue capacity | 2,000 per day | | **Assumption.** 35.4% of 2025 visitors came both days → unique cap = 2 × 2,000 ÷ 1.354 ≈ **2,955** |
| Benchmark show rate (dashboard projections) | 72% | | **Sourced:** PheedLoop median free-event no-show ≈ 28% |
| Audience sizes on slide 1 | | | **Assumptions:** 120 colleges × 5 clubs × 40 members ≈ 24,000; 2,800 registrants × 5 friends ≈ 14,000 |

### Base and stretch calculation

| Channel | Spend 2025 → 2026 | Visitors 2025 | Base 2026 | Stretch 2026 |
|---|---|---:|---:|---:|
| College Partnerships (squads) | 31k → 75k (90k stretch) | 385 | 654 | 948 |
| Student Referrals | 19k → 50k (65k stretch) | 275 | 510 | 831 |
| Campus Ambassadors | 42k → 45k | 390 | 407 | 433 |
| Paid Social (+ deposit) | 93k → 35k | 340 | 204 | 217 |
| Creator Partners (+ deposit in stretch) | 59k → 20k | 175 | 91 | 103 |
| Organic Search | 14k → 15k | 195 | 203 | 216 |
| Community Groups | 16k → 20k | 165 | 189 | 207 |
| **Campaign visitors** | | 1,925 | **2,258** | **2,955** |
| + waitlist release / shuttles / walk-ins | | 125 | 60 / 0 / 125 | 90 / 150 / 150 |
| **Total** | | **2,050** | **2,443** | 3,345 → **2,955 (cap)** |

Funnel totals (base / stretch): reach 9.6 L / 10.8 L impressions → identified 3,586 / 4,155 → registered 2,888 / 3,434 → verified visitors 2,443 / 2,955.

**Sensitivity to the one big assumption (elasticity):** e = 0 → 2,148 · 0.4 → 2,297 · 0.6 → 2,443 · 0.8 → 2,642. Even if reallocation does nothing, the plan beats 2025.

**Where the +393 comes from (base):** squads +269, referrals +235, deposit +15, waitlist +60, re-sizing other channels +48, minus the loss from cutting Paid Social and Creators −234.

## 5. Five bets and the prioritisation framework

**Framework.** Expected extra visitors = impact × confidence. Confidence tiers: 0.8 = proven in our own data, 0.5 = outside evidence, 0.3 = assumption. Then cost and dependencies decide the final order. The app's *Decide → Strategy bets* board makes these inputs editable.

| # | Bet | Impact | Conf. | Expected | Cost | Status |
|---|---|---:|---:|---:|---|---|
| 1 | Squad tickets via college clubs | +269 | 0.8 | 215 | +₹44k | **Double down** |
| 2 | Referral reward paid at the friend's check-in | +235 | 0.7 | 165 | +₹31k | **Double down** |
| 3 | ₹99 refundable deposit on Paid Social (A/B) | +15 (≤ +60) | 0.5 | 8 | ~₹2.34/deposit | **Test** |
| 4 | Overbooking by segment show rate + waitlist release | +60 | 0.6 | 36 | ₹10k | **Build** |
| 5 | Sponsor-funded college-cluster shuttles | +150 (stretch) | 0.3 | 45 | ₹0 ours | **Stretch only** |

**Why the deposit ranks 3rd although it is the signature idea.** On its own it adds about 15 visitors (189 → 204 at ₹35k). If it hits the scale thresholds it adds about 60, and Paid Social's CPVA falls from ₹185 to ₹140. Its main value is **information**: it decides whether the ₹35k Paid Social line and the ₹30k reserve stay on paid reach, and it produces the segment show rates that bet 4 needs. That is also why bet 3 ranks above bet 5 despite a lower expected value: bet 5 depends on an outside sponsor and has no data behind its key assumption.

**Deposit math.**
- Gateway cost: Razorpay standard 2% + 18% GST = ₹2.34 per ₹99. The fee is not reversed on refund.
- Breakeven: the deposit wins if `(1 − drop) × show_deposit > show_control`. With show 50% → 78%, breakeven drop = 1 − 0.50/0.78 = **35.9%**.
- Sample size for 80% power at α = 0.05 to detect a 50% → 72% show rate: n = (1.96 + 0.84)² × (0.25 + 0.2016) ÷ 0.22² ≈ **74 per arm**.

**Rejected, and why:**
- More Paid Social prospecting: cost per sign-up ₹113 → ₹199, 50% show, most opt-outs.
- More nurture email: no show-rate lift.
- Big-name influencers: Creators cost ₹337 per visitor.
- Discounts or free passes: entry is already free; the problem is commitment, not price.

## 6. Signals and thresholds (slide 3)

| Bet | Leading signal | Scale | Change | Stop |
|---|---|---|---|---|
| Squads | clubs signed by wk 4; squads full | ≥25 clubs and ≤₹100 per projected visitor → +₹15k | <50% squads full → allow 3-person squads | <10 clubs by wk 5 → money to referrals |
| Referrals | invites per registrant; friend sign-up rate | ≥1.5 invites, ≥25% sign up → +₹15k | <15% → bigger reward | >5% fake/duplicate referrals |
| Deposit | sign-up drop vs control; deposits paid; D-7 replies | drop ≤25%, paid ≥70%, replies ≥80% → extend to Creators | drop 25–36% → ₹49 or food credit | drop >36% → back to free |
| Overbooking | forecast vs D-3 replies; Day-1 gate count by 2 pm | error ≤5% → confirm up to capacity ÷ show rate | 5–10% → overbook half | Day-1 arrivals >95% of cap → waitlist only |
| Shuttles | sponsor signed by wk 6; seats booked | Day-1 fill ≥40% → keep routes | 20–40% → merge routes | no sponsor by wk 6, or fill <20% |

**Replaying 2025 with the dashboard's rules** (date slider + per-channel show priors):
- Creator Partners was flagged CUT from its first week (10 Feb).
- Paid Social was flagged CUT on 11 March, a month before the event. With a flat 72% benchmark it was flagged FIX on 1 March and CUT on 29 March.
- **Lesson:** the same rules flagged College Partnerships CUT on 11 March during a one-week lull (club sign-ups arrive in batches: 0 in the week of 3 March, then 64–97 a week). It became the best channel. So a CUT verdict opens a review with the owner instead of cutting budget automatically. The engine also has a ramp guard: a channel whose registrations grew ≥30% vs the prior 14 days is never CUT before the event.

## 7. The product: Growth Center

One engine (`src/engine.js`) computes every number. The dashboard and the AI analyst both call it, so they cannot disagree.

| Brief requirement | Where in the app |
|---|---|
| **1. Measure** (funnel, campaign KPIs, targets vs actuals, conversion, budgets, projections) | *Overview*: KPI tiles vs the target version in force, funnel, spend share vs attendee share, cumulative registrations vs goal, data-quality reconciliation. *Campaigns*: per-campaign funnel, CPVA, show rate, plan budget vs spend, projected visitors |
| **2. Diagnose** | *Diagnose*: stage-conversion heatmap indexed to the portfolio; weekly cost per registration by channel; last 14 days vs prior 14 days; people lost after registering |
| **3. Decide** | *Decide*: SCALE / KEEP / FIX / CUT verdicts with the numbers and thresholds behind each; budget simulator (states its elasticity assumption); editable strategy-bets board |
| **4. Execute** (persistent) | *Execute*: tasks kanban (owner, due date, status, priority; overdue relative to the selected date), decision log, ₹99-deposit experiment with live verdict, change history. *Campaigns*: edit status, budget, owner, notes; add a campaign; log or edit daily results; log registrations and check-ins. *Data*: replace any table from CSV, export/import, reset to original data. Every change recomputes all analytics |
| **5. AI analyst** | Right-hand panel (details below) |

**Time travel.** The date slider (or presets: Launch, Revised plan, T-7, Day 1, Final) recomputes everything as of that end-of-day IST. Before the event, visitors are *projected*: confirmed + 14-day registration pace × show-rate prior + walk-in prior. These are labelled assumptions. "Use 2025 actual show rates as priors" is for planning the next edition; it is labelled as leaking future data into 2025 snapshots.

### AI Growth Analyst: design

- **Tool-calling, not text generation over a dump.** The model gets 16 tools (the limit for Claude-hosted calls) that run the engine on the *current* (edited) data at the selected date:
  - `get_overview`, `get_campaign_metrics`, `get_funnel_diagnosis`, `get_trend`, `get_recent_change`, `get_recommendations`
  - `simulate_budget_reallocation`
  - `query_data`: a flexible group-by/filter over cleaned views, for unfamiliar questions
  - `calculate`: a safe arithmetic parser; no `eval`
  - `get_data_dictionary`: includes an explicit **not in the data** list
  - `get_plan_context` (includes experiments), `list_tasks` (includes the decision log)
  - `propose_task`, `propose_task_update`, `propose_decision`, `propose_campaign_change`
- **Guardrails in the system prompt:**
  - every number must come from a tool or `calculate`
  - check the data dictionary before saying something is missing
  - label claims Evidence / Assumption / Unknown
  - correlation is not causation
  - never claim a change was made before the user confirms
- **Insight → action with confirmation.** `propose_*` tools only create a card in the chat. The user clicks **Confirm** (or **Edit** first). Only then is the task, decision or campaign change saved, and it appears in *Execute* and the change history as "user via AI".
- **Follow-ups.** Conversation history is kept: Gemini's full content parts, including thought signatures; text turns for Claude.
- **Transparency.** Every tool call is shown as an expandable chip with its arguments and JSON result.
- **Backends.**
  1. Vercel function `api/chat.js` → Gemini, with the key on the server.
  2. Claude, when the page is opened as a Claude artifact.
  3. A Gemini key pasted in *Data & settings*, stored only in that browser.

  The model defaults to the `gemini-flash-latest` alias, configurable via `GEMINI_MODEL`.
- **Resilience.** Gemini's free tier sometimes returns 503 "high demand" or 429. Both the server function and the in-browser path then:
  - retry once
  - fall back across `gemini-flash-latest` → `gemini-flash-lite-latest` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`
  - stay on whichever model answered, resetting thought signatures when switching
  - if all are busy, show a plain message with a **Retry** button, rolling back the failed turn so the conversation stays valid

  Real errors (e.g. 400) are not retried. Tested in `tests/busy_test.py` and `tests/server_busy.test.js`.

## 8. Setup

### Run locally (no AI)
```bash
cd campusfest-growth-center
python -m http.server 8000      # or: npx serve .
# open http://localhost:8000
```
`dist/growth-center-standalone.html` is a single file you can double-click. It works offline; connect the AI by pasting a Gemini key in Data & settings.

### Deploy with the AI analyst (Vercel, free tier)
1. Get a free API key at Google AI Studio (aistudio.google.com → Get API key).
2. Push this folder to a GitHub repo, then go to vercel.com → **Add New Project** → import the repo. No build step; framework preset "Other".
3. Under **Settings → Environment Variables**, add `GEMINI_API_KEY`. Optionally add `GEMINI_MODEL` (e.g. a current Flash model name from the Gemini models page).
4. Deploy. The app checks `GET /api/chat` on load; the chat footer shows "AI: Gemini via server" when connected.

### Rebuild the standalone file and re-run the analysis
```bash
node build.js                                   # → dist/growth-center-standalone.html
python analysis/export_seed.py "data/Attendee Dataset.xlsx" src/seed.js
python analysis/analyze.py "data/Attendee Dataset.xlsx"
python analysis/model.py
```

## 9. Testing

- `node tests/engine.test.js` checks the engine against the pandas analysis. **All pass:**
  - 2,050 visitors, 125 walk-ins, 2,800 registered, 3,625 identified, ₹2,74,000 spend
  - status mix 2,500 / 183 / 88 / 29; 725 both-day visitors; duplicate counts
  - the full per-campaign table
  - no visitors leak into a 1 March snapshot; the target version switches on 15 March
  - an added daily row both changes spend and is deduplicated
- `tests/mock_gemini.py` + `tests/ai_flow.py` (Playwright) drive the full chat loop against a mock that speaks Gemini's API format. Verified:
  - tools run and results reach the model
  - thought signatures round-trip
  - **changed data changes the answer:** adding ₹50,000 to Creators moved its CPVA from ₹337 to ₹623
  - an invalid campaign id comes back as a clear tool error
  - "which colleges?" goes to the data dictionary and is answered as *not in the data*
  - a proposed task is created only after Confirm
- `tests/ui.py` renders every tab in headless Chrome and checks that an edited campaign budget survives a reload.
- **Changed-data stress test** (`tests/stress/`): `make_stress.py` builds a randomly changed dataset (seed 2026) as CSVs in the source format. The changes:
  - Paid Social spend doubled after 15 Mar; Community Groups paused
  - vendor credits and duplicate import rows added
  - 25% of Paid Social check-ins lost; 40 denied attempts and 20 pending check-ins added
  - 60 late cancellations
  - a new target version (visitors 2,400, budget ₹3.2L)

  `expected.py` computes the right answers independently with pandas. `upload_test.py` uploads the CSVs through the app's own *Replace table from CSV* screen and compares 18 measures on two dates: spend, registrations, status mix, visitors, walk-ins, target version, budget, and per-campaign figures. **All 18 pass**, and they persist after a reload. The same run confirms that the AI analyst's tools return the changed numbers (e.g. Paid Social ₹470.7 per visitor, ₹500 over budget). They also reject an unknown field like `college`. `tests/stress/csv/TEST_SCRIPT.md` has 11 questions with expected answers for a live AI test.

**Question bank with expected answers** (from the original data, date = 20 Apr 2025 unless stated):

| Question | Expected |
|---|---|
| How many people actually attended? | 2,050 distinct verified external visitors (incl. 125 walk-ins); not 3,390 rows |
| Show rate of Paid Social vs College Partnerships | 50.0% vs 85.6% |
| Overall cost per verified attendee | ₹133.7 (₹2,74,000 ÷ 2,050) |
| Move ₹30,000 from Paid Social to College Partnerships | ≈ +122 visitors at elasticity 0.6 (assumption) |
| On 5 April, registrations and projected visitors? | 2,581 registered; ~1,889 projected (72% prior); ₹2,52,900 spent |
| Day 1 vs Day 2 visitors | 1,430 and 1,345; 725 came both days |
| Do brochure downloaders attend more? | 74.7% vs 61.9% (correlation, not proof) |
| Which colleges / ages / genders? | Not in the data: say so, offer what is available |
| Did the Beardo / sponsor activation increase attendance? | Not in this dataset; and an activation link records association, not uplift |
| Which tasks are overdue (as of 20 Apr)? | T-105 (creator roster audit, due 18 Apr) |

## 10. Tools used, and what was reused, modified and verified

- **Claude (Anthropic)** as an AI pair for analysis, modelling, code and the deck. Every figure was re-computed and checked: pandas analysis vs JS engine tests.
- **Google Gemini API** (free tier) for the deployed analyst; **Claude** for the hosted demo.
- **Python** (pandas, openpyxl) for analysis; **Node.js** for engine tests and the build script; **Playwright + Chrome** for UI and AI-loop tests.
- **Vercel** for hosting plus one serverless function.
- No UI or chart libraries: the dashboard, SVG charts and markdown renderer are hand-written. The colour palette follows a validated colour-vision-deficiency-safe categorical order.
- **Reused:** the provided dataset, unchanged and embedded as `src/seed.js`, with duplicates kept so the cleaning is visible.
- **Simulated (clearly labelled in the app):** the ₹99 deposit experiment inputs, and six example plan tasks.

## 11. Known limitations

- **Persistence is per browser** (localStorage). Changes survive reloads but are not shared between people. Export/import JSON moves them. A shared database (e.g. Supabase) is the next step.
- **Projections before the event** depend on a show-rate prior, and are flagged as such. With a flat benchmark prior, pre-event cost per verified attendee cannot tell channels apart by show rate.
- **Elasticity is assumed**, not estimated. The 2025 data has no spend experiments, so causal response to spend is unknown; the sensitivity table brackets it.
- **Attribution** is the registration's recorded campaign. Multi-touch paths are not modelled. Walk-ins are unattributed, which is not proof of zero cost.
- **Venue capacity, audience sizes, shuttle and deposit effects** are assumptions. The external deposit evidence is a single case plus a contrary large-sample finding.
- **The AI analyst** is only as good as its tools. It cannot see raw free text (e.g. reasons for cancellation), and its quality depends on the chosen model. Gemini model names change; set `GEMINI_MODEL` if the default alias is retired.
- The dataset is a fictional 2025 event. The Chennai plan treats it as last year's history.

## 12. Sources

- AISHE directory 2026, Chennai district HEIs (via RAYSolute): https://www.raysolute.com/education-consulting-chennai.html
- PheedLoop Event Data Lab #05 (free vs paid no-show): https://pheedloop.com/blog/event-data-lab-report-5
- PheedLoop Event Data Lab #06 (paid vs non-paying within the same event): https://pheedloop.com/blog/event-data-lab-report-06
- Basecamp's $100 refundable deposit: https://basecamp.com/breakfast · Skift Meetings coverage: https://newsletters.skift.com/p/the-best-100-attendees-didn-t-have-to-spend · figures as reported: https://www.mobilocard.com/news/free-registration-is-a-manufactured-number
- Razorpay pricing (2% + GST): https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/ · MDR not reversed on refunds: https://razorpay.com/blog/refunds-and-mdr-in-payment-gateways/
- Gemini API models: https://ai.google.dev/gemini-api/docs/models
