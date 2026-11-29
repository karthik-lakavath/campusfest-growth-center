"""CampusFest 2026 (Chennai) attendee growth model.
Baseline unit economics = cleaned 2025 data (campaign_funnel.csv from analyze.py).
Every assumption is named in ASSUMPTIONS and printed, so the README can quote it."""
import json, math
import pandas as pd

f = pd.read_csv('analysis/campaign_funnel.csv', index_col=0)
WALKINS_2025 = 125
BUDGET = 300000

ASSUMPTIONS = {
    'base': dict(elasticity=0.60, deposit_reg_drop=0.25, deposit_show=0.72, referral_show_lift=0.03,
                 waitlist_recovery=60, reminder_lift=0.00, shuttle=0, walkins=125, reserve_to='none'),
    'stretch': dict(elasticity=0.80, deposit_reg_drop=0.15, deposit_show=0.78, referral_show_lift=0.06,
                    waitlist_recovery=90, reminder_lift=0.05, shuttle=150, walkins=150, reserve_to='winners'),
}
CAP_PER_DAY = 2000          # assumption: venue/security limit, unique visitors per day
REPEAT_SHARE = 725 / 2050   # 2025 data: share of attendees who came both days
UNIQUE_CAP = round(2 * CAP_PER_DAY / (1 + REPEAT_SHARE))

# 2026 allocation (INR). Reserve is released only to channels that pass checkpoints.
ALLOC = {'C04': 75000, 'C05': 50000, 'C01': 45000, 'C02': 35000, 'C03': 20000, 'C06': 15000, 'C07': 20000}
OPS = {'reminders_overbooking': 10000, 'reserve': 30000}
assert sum(ALLOC.values()) + sum(OPS.values()) == BUDGET


def run(name, a):
    rows = []
    alloc = dict(ALLOC)
    if a['reserve_to'] == 'winners':  # stretch: reserve goes to the two cheapest-per-attendee channels
        alloc['C04'] += 15000; alloc['C05'] += 15000
    for cid, r in f.iterrows():
        s0, s1 = r.spend, alloc[cid]
        k = (s1 / s0) ** a['elasticity']
        reg = r.registered * k
        show = r.show_rate
        if cid == 'C05':
            show = min(show + a['referral_show_lift'], 0.92)
        dep = cid == 'C02' or (cid == 'C03' and name == 'stretch')
        if dep:
            reg = reg * (1 - a['deposit_reg_drop'])
            show = a['deposit_show']
        show = min(show * (1 + a['reminder_lift']), 0.95)
        att = reg * show
        rows.append(dict(campaign=r.campaign_name, spend_2025=s0, spend_2026=s1, reach_2026=r.impr * k,
                         identified_2026=r.identified * k, registered_2026=reg, show_2026=show,
                         attended_2025=r.attended, attended_2026=att, deposit=dep))
    t = pd.DataFrame(rows)
    camp = t.attended_2026.sum()
    total_unc = camp + a['waitlist_recovery'] + a['shuttle'] + a['walkins']
    total = min(total_unc, UNIQUE_CAP)
    return t, dict(campaign_attendees=camp, waitlist=a['waitlist_recovery'], shuttle=a['shuttle'],
                   walkins=a['walkins'], uncapped=total_unc, total=total, cap=UNIQUE_CAP,
                   marketing_spend=sum(alloc.values()) + OPS['reminders_overbooking'] + (OPS['reserve'] if a['reserve_to'] == 'none' else 0),
                   registered=t.registered_2026.sum(), identified=t.identified_2026.sum(), reach=t.reach_2026.sum())


out = {}
for name, a in ASSUMPTIONS.items():
    t, s = run(name, a)
    s['cost_per_attendee'] = (s['marketing_spend']) / s['total']
    print(f'\n==== {name.upper()} ====')
    print(t.round(1).to_string(index=False))
    print({k: (round(v) if isinstance(v, float) else v) for k, v in s.items()})
    out[name] = dict(summary=s, channels=t.round(2).to_dict('records'))

# Idea-level increments vs 2025 (2,050), base case, computed one at a time
b = ASSUMPTIONS['base']
def att(cid, spend, show=None, reg_mult=1.0, e=b['elasticity']):
    r = f.loc[cid]
    return r.registered * (spend / r.spend) ** e * reg_mult * (show if show is not None else r.show_rate)
inc = {
    'Squad tickets (College Partnerships 31k->75k)': att('C04', 75000) - f.loc['C04', 'attended'],
    'Check-in referral rewards (19k->50k, +3pp show)': att('C05', 50000, f.loc['C05', 'show_rate'] + .03) - f.loc['C05', 'attended'],
    'Rs99 deposit on Paid Social (at 35k spend, vs no deposit at 35k)': att('C02', 35000, .72, .75) - att('C02', 35000),
    'Overbooking + waitlist release': b['waitlist_recovery'],
    'Sponsor shuttles (stretch only)': ASSUMPTIONS['stretch']['shuttle'],
    'Cut Paid Social 93k->35k + Creators 59k->20k (loss)': (att('C02', 35000) - f.loc['C02', 'attended']) + (att('C03', 20000) - f.loc['C03', 'attended']),
    'Ambassadors/Organic/Community re-sizing': sum(att(c, ALLOC[c]) - f.loc[c, 'attended'] for c in ['C01', 'C06', 'C07']),
}
print('\nIncrements (base):', {k: round(v) for k, v in inc.items()})
dep_break = 1 - f.loc['C02', 'show_rate'] / 0.78
print('deposit breakeven registration drop at 78% show:', round(dep_break, 3), ' at 72% show:', round(1 - .5 / .72, 3))
# power: per-arm n to detect 50% vs 72% show
p1, p2 = .5, .72
n = (1.96 + .84) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p2 - p1) ** 2
print('n per arm for show-rate test:', math.ceil(n))
print('gateway cost per Rs99 deposit (2% + 18% GST):', round(99 * .02 * 1.18, 2))
print('unique cap', UNIQUE_CAP)
json.dump(dict(out=out, increments=inc, alloc=ALLOC, ops=OPS, assumptions=ASSUMPTIONS, cap=UNIQUE_CAP),
          open('analysis/model_out.json', 'w'), indent=1, default=float)
