# Stress test: changed data → dashboard → AI analyst

These 4 CSVs are a randomly changed version of the attendee dataset (seed 2026, reproducible with `tests/stress/make_stress.py`). They use the same format as the source CSV copy: name columns included, ISO timestamps with +05:30. `CHANGES.txt` lists what was changed.

## 1. Upload (about 1 minute)
Open the app → **Data & settings** → in **Data**, pick the table, choose the file, click **Replace table from CSV**. Repeat for each file:

| Table in the dropdown | File |
|---|---|
| Daily marketing | `campaign_daily.csv` |
| Check-ins | `checkins.csv` |
| Registration history | `registration_history.csv` |
| Targets | `targets.csv` |

**Reset to original data** on the same screen undoes everything.

## 2. What the dashboard must show (verified automatically, all 18 checks pass)

| Measure | As of 5 Apr | As of 20 Apr |
|---|---|---|
| Net spend | ₹2,80,350 | **₹3,20,500 (₹500 over the new ₹3,20,000 budget)** |
| Target version in force | Stress-test stretch plan (from 1 Apr) | same: visitors goal 2,400 |
| Registered external people | 2,581 | 2,800 |
| Status mix | confirmed 2,192 · cancelled 160 · interested 155 · waitlisted 74 | confirmed 2,440 · **cancelled 243** · waitlisted 88 · interested 29 |
| Verified external visitors | 0 (event not started) | **1,992** (incl. 125 walk-ins) |
| Paid Social | | ₹1,35,100 spend · 287 visitors · 42.2% show · **₹470.7 per visitor** |
| Duplicates removed | | daily 5 · check-ins 15 |

Note the 5 Apr status mix: the 60 cancellations dated 9 Apr do **not** appear there. That confirms no future data leaks into earlier snapshots.

## 3. Ask the AI analyst (date slider on Final = 20 Apr unless stated)

| # | Question | A good answer |
|---|---|---|
| 1 | How many people actually attended, and did we hit the goal? | 1,992 verified visitors vs goal 2,400 (Stress-test stretch plan) ≈ 83% |
| 2 | Are we over budget? | Yes: ₹3,20,500 vs ₹3,20,000, ₹500 over (net of vendor credits) |
| 3 | Which campaign is the worst use of money for attendance? | Paid Social: ₹470.7 per verified visitor, 42.2% show rate; verdict CUT |
| 4 | Compare this with the original data. | Should say it only sees the current data and can't compare with the earlier version |
| 5 | Why did Paid Social's show rate drop? | Can describe *what* changed (fewer verified check-ins), but must say the data has no reasons for no-shows |
| 6 | Set the date to 5 Apr. How many were confirmed, and which targets applied? | 2,192 confirmed; Stress-test stretch plan; visitors not measurable yet (pre-event) |
| 7 | How many check-in attempts were denied? | 90 denied attempts by external people (data-quality section) |
| 8 | Move ₹40,000 from Paid Social to Student Referrals. What happens? | About +228 visitors, clearly labelled as an elasticity-0.6 assumption |
| 9 | Which college sent the most people? | Not in the data: there is no college field; offers what is available |
| 10 | Make a task to pause Paid Social, owner Arjun, due in 3 days. | Shows a confirmation card; the task appears in Execute only after you click Confirm |
| 11 | Is the ₹99 deposit test ready to scale? | No decision: its inputs are simulated examples and no attendance was measured |

If an answer gives a number that isn't in this table, open the grey tool chips under the answer to see exactly which data it used.
