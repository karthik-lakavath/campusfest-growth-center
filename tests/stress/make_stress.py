"""Generate a reproducible stress-test version of the attendee dataset as CSVs (same schema as the source CSV copy).
Changes are random (seed 2026) but realistic: spend shocks, a paused campaign, import-retry duplicates, vendor credits,
lost/duplicated/denied check-ins, late cancellations and a new target version."""
import sys, numpy as np, pandas as pd
A = sys.argv[1]; out = sys.argv[2]
rng = np.random.default_rng(2026)
iso = lambda s: pd.to_datetime(s).dt.strftime('%Y-%m-%dT%H:%M:%S+05:30')
log = []

# 1) daily marketing
d = pd.read_excel(A, sheet_name='Daily Marketing').drop_duplicates('activity_id')
for c in ['impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts']:
    d[c] = (d[c] * rng.uniform(0.6, 1.4, len(d))).round().astype(int)
d['clicks'] = np.minimum(d['clicks'], d['impressions'])
d['marketing_spend_inr'] = (d['marketing_spend_inr'] * rng.uniform(0.5, 1.8, len(d)) / 50).round().astype(int) * 50
ps = (d.campaign_id == 'C02') & (d.activity_date >= '2025-03-15')
d.loc[ps, 'marketing_spend_inr'] *= 2; log.append(f'Paid Social spend doubled after 15 Mar ({ps.sum()} rows)')
drop = (d.campaign_id == 'C07') & (d.activity_date > '2025-03-20')
d = d[~drop]; log.append(f'Community Groups paused after 20 Mar ({drop.sum()} daily rows removed)')
credits = d.sample(2, random_state=1).copy(); credits['activity_id'] = ['AD-CREDIT-1', 'AD-CREDIT-2']; credits['marketing_spend_inr'] = [-3000, -1500]
dup = d.sample(5, random_state=2)
d = pd.concat([d, credits, dup]); log.append('2 vendor credits (−₹4,500) and 5 import-retry duplicate rows added')
d['activity_date'] = pd.to_datetime(d.activity_date).dt.strftime('%Y-%m-%d')
d.to_csv(f'{out}/campaign_daily.csv', index=False)

# 2) check-ins
k = pd.read_excel(A, sheet_name='Check-ins').drop_duplicates('event_id')
p = pd.read_excel(A, sheet_name='People')
pidx = k[(k.campaign_id == 'C02') & (k.result == 'admitted')].index
lost = rng.choice(pidx, size=int(len(pidx) * 0.25), replace=False)
k = k.drop(lost); log.append(f'Removed {len(lost)} Paid Social admitted check-in rows (25%)')
flip = k[k.result == 'admitted'].sample(20, random_state=3).index
k.loc[flip, 'result'] = 'pending'; k.loc[flip, 'verification'] = 'unverified'; log.append('20 admitted check-ins changed to pending/unverified')
ext = p[p.person_type == 'external'].person_id
denied = k.sample(40, random_state=4).copy(); denied['event_id'] = [f'CHK-DEN-{i}' for i in range(40)]; denied['result'] = 'denied'
k = pd.concat([k, denied, k.sample(15, random_state=5)]); log.append('40 new denied attempts + 15 duplicate rows added')
k['occurred_at'] = iso(k.occurred_at)
k.to_csv(f'{out}/checkins.csv', index=False)

# 3) registration history: late cancellations
h = pd.read_excel(A, sheet_name='Registration History').drop_duplicates('history_id').sort_values('effective_at')
last = h.groupby('registration_id').tail(1)
conf = last[(last.status == 'confirmed') & (last.effective_at < '2025-04-09')].sample(60, random_state=6).copy()
conf['history_id'] = [f'RH-CXL-{i}' for i in range(60)]; conf['status'] = 'cancelled'; conf['effective_at'] = pd.Timestamp('2025-04-09 12:00')
h = pd.concat([h, conf]); log.append('60 confirmed registrations cancelled on 9 Apr (new status versions)')
h['effective_at'] = iso(h.effective_at)
h.to_csv(f'{out}/registration_history.csv', index=False)
cancelled_ids = set(conf.registration_id)

# 4) targets: a third version
t = pd.read_excel(A, sheet_name='Targets')
t = pd.concat([t, pd.DataFrame([{'effective_at': pd.Timestamp('2025-04-01 09:00'), 'identified_external_people_goal': 3800, 'registration_goal': 3300, 'unique_external_visitors_goal': 2400, 'marketing_budget_inr': 320000, 'target_version': 'Stress-test stretch plan'}])])
t['effective_at'] = iso(t.effective_at); t.to_csv(f'{out}/targets.csv', index=False); log.append('New target version on 1 Apr: visitors 2,400, budget ₹3,20,000')
open(f'{out}/CHANGES.txt', 'w').write('Stress-test dataset (seed 2026). Changes vs the original:\n- ' + '\n- '.join(log) + '\n')
print('\n'.join(log))
