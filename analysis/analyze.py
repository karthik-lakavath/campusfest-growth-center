"""Clean-metric analysis of the CampusFest 2025 attendee dataset.
Rules follow the dataset's own readme: dedupe exact stable IDs, external people only,
latest eligible status version, admitted+verified for attendance, no future leakage."""
import sys, json
import pandas as pd

A = sys.argv[1]
r = lambda s: pd.read_excel(A, sheet_name=s)
raw = {s: r(s) for s in ['Targets', 'Campaigns', 'Daily Marketing', 'People',
                          'Interest and Engagement', 'Registrations', 'Registration History', 'Check-ins']}
key = {'Daily Marketing': 'activity_id', 'People': 'person_id', 'Interest and Engagement': 'interaction_id',
       'Registrations': 'registration_id', 'Registration History': 'history_id', 'Check-ins': 'event_id'}
T = {}
for s, d in raw.items():
    if s in key:
        before = len(d)
        full = d.drop_duplicates()
        byid = d.drop_duplicates(key[s])
        print(f"{s}: rows {before}, exact-dup removed {before-len(full)}, id-dup removed {before-len(byid)}")
        T[s] = byid
    else:
        T[s] = d

dm, p, li, reg, rh, ck = (T[k] for k in ['Daily Marketing', 'People', 'Interest and Engagement',
                                         'Registrations', 'Registration History', 'Check-ins'])
print('\nperson types', p.person_type.value_counts().to_dict())
print('first touch', p.first_touch_source.value_counts().to_dict())
print('first touch x type\n', pd.crosstab(p.first_touch_source, p.person_type))
ext = set(p[p.person_type == 'external'].person_id)
reg = reg.merge(p[['person_id', 'person_type']], on='person_id', how='left')
print('\nreg by type', reg.person_type.value_counts().to_dict(), 'regs/person max', reg.groupby('person_id').size().max())
ck = ck.merge(p[['person_id', 'person_type', 'first_touch_source']], on='person_id', how='left')
print('checkins result x verif\n', pd.crosstab(ck.result, ck.verification))
print('checkin type', ck.person_type.value_counts().to_dict())
print('checkin no reg id', ck.registration_id.isna().sum(), 'no campaign', ck.campaign_id.isna().sum())
good = ck[(ck.result == 'admitted') & (ck.verification == 'verified') & (ck.person_id.isin(ext))]
print('admitted verified external rows', len(good), 'unique people', good.person_id.nunique())
print('  of which no registration', good[good.registration_id.isna()].person_id.nunique())
print('  by day', good.groupby(good.occurred_at.dt.date).person_id.nunique().to_dict())
print('  source', good.source.value_counts().to_dict())
print('neg spend rows', (dm.marketing_spend_inr < 0).sum(), dm[dm.marketing_spend_inr < 0].marketing_spend_inr.sum())

# latest status as of end
rh = rh.sort_values(['effective_at', 'history_id'])
last = rh.groupby('registration_id').tail(1)[['registration_id', 'status']]
reg = reg.merge(last, on='registration_id', how='left')
regx = reg[reg.person_id.isin(ext)]
att_people = set(good.person_id)
regx['attended'] = regx.person_id.isin(att_people)
print('\nexternal regs', len(regx), regx.status.value_counts().to_dict())
print('attendance by final status', regx.groupby('status').attended.agg(['sum', 'count', 'mean']).round(3).to_dict('index'))

# campaign funnel (registration campaign attribution)
c = T['Campaigns'][['campaign_id', 'campaign_name', 'channel', 'owner_name']]
agg = dm.groupby('campaign_id').agg(impr=('impressions', 'sum'), clicks=('clicks', 'sum'),
                                    sessions=('landing_page_sessions', 'sum'), starts=('registration_starts', 'sum'),
                                    spend=('marketing_spend_inr', 'sum'))
idp = p[p.person_id.isin(ext)].groupby('first_campaign_id').person_id.nunique().rename('identified')
rg = regx.groupby('campaign_id').person_id.nunique().rename('registered')
cf = regx[regx.status == 'confirmed'].groupby('campaign_id').person_id.nunique().rename('confirmed_final')
at = regx[regx.attended].groupby('campaign_id').person_id.nunique().rename('attended')
# attended via checkin campaign attribution
at2 = good.groupby('campaign_id').person_id.nunique().rename('attended_ck_attr')
opt = li[li.event_type == 'opted_out'].groupby('campaign_id').person_id.nunique().rename('opt_outs')
f = c.set_index('campaign_id').join([agg, idp, rg, cf, at, at2, opt])
f['reg_per_session'] = f.registered / f.sessions
f['show_rate'] = f.attended / f.registered
f['cost_per_reg'] = f.spend / f.registered
f['cost_per_attendee'] = f.spend / f.attended
f['ctr'] = f.clicks / f.impr
pd.set_option('display.width', 250)
print('\n', f.round(3).to_string())
tot = f[['impr', 'clicks', 'sessions', 'starts', 'spend', 'identified', 'registered', 'attended']].sum()
print('\nTOTAL', tot.to_dict(), 'show', round(tot.attended / tot.registered, 3), 'cpa', round(tot.spend / tot.attended, 1))
print('total unique ext attendees incl walk-ins', len(att_people))
print('identified external people total', len(ext), 'with first_seen <= end')

# show rate by registration lead time
ev = pd.Timestamp('2025-04-12 10:00')
regx['lead_days'] = (ev - regx.registered_at).dt.days
regx['lead_bucket'] = pd.cut(regx.lead_days, [-1, 3, 7, 14, 28, 60, 200], labels=['0-3', '4-7', '8-14', '15-28', '29-60', '60+'])
print('\nshow by lead time', regx.groupby('lead_bucket', observed=True).attended.agg(['mean', 'count']).round(3).to_dict('index'))
# show by campaign x lead
print(pd.crosstab(regx.campaign_name, regx.lead_bucket, values=regx.attended, aggfunc='mean').round(2))

# engagement depth vs attendance
ev_types = li[li.person_id.isin(ext)].pivot_table(index='person_id', columns='event_type', values='interaction_id', aggfunc='count').fillna(0)
regx = regx.merge(ev_types, left_on='person_id', right_index=True, how='left').fillna({c: 0 for c in ev_types.columns})
for col in ['brochure_download', 'event_question_submitted', 'nurture_email_clicked', 'nurture_email_opened']:
    print(col, regx.groupby(regx[col] > 0).attended.agg(['mean', 'count']).round(3).to_dict('index'))

# spend over time and pacing
dm['wk'] = dm.activity_date.dt.to_period('W')
print('\nspend by week', dm.groupby('wk').marketing_spend_inr.sum().to_dict())
print('targets\n', T['Targets'].to_string())
# status flips (cancel then reconfirm)
flips = rh.groupby('registration_id').status.apply(list)
print('reg with cancel->confirm', flips.apply(lambda s: 'cancelled' in s and s[-1] == 'confirmed').sum())
f.to_csv('analysis/campaign_funnel.csv')
