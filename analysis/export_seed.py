import sys, json, pandas as pd
A = sys.argv[1]; out = sys.argv[2]
def ts(v):
    if pd.isna(v): return None
    if isinstance(v, pd.Timestamp): return v.strftime('%Y-%m-%dT%H:%M:%S')
    return v
spec = {
 'targets': ('Targets', None),
 'campaigns': ('Campaigns', None),
 'daily': ('Daily Marketing', ['activity_id','campaign_id','activity_date','impressions','clicks','reported_reach','landing_page_sessions','registration_starts','marketing_spend_inr','platform']),
 'people': ('People', ['person_id','person_name','person_type','first_seen_at','first_touch_source','first_campaign_id']),
 'interactions': ('Interest and Engagement', ['interaction_id','person_id','campaign_id','occurred_at','event_type']),
 'registrations': ('Registrations', ['registration_id','person_id','campaign_id','registered_at']),
 'reg_history': ('Registration History', ['history_id','registration_id','person_id','campaign_id','effective_at','status']),
 'checkins': ('Check-ins', ['event_id','person_id','registration_id','campaign_id','occurred_at','result','verification','source']),
}
seed = {'event': {k: ts(v) for k, v in pd.read_excel(A, sheet_name='Event').iloc[0].to_dict().items()}}
for k, (sheet, cols) in spec.items():
    d = pd.read_excel(A, sheet_name=sheet)
    if cols: d = d[cols]
    if k == 'daily': d['activity_date'] = d.activity_date.dt.strftime('%Y-%m-%d')
    rows = [[ts(v) if not (isinstance(v, float) and pd.isna(v)) else None for v in r] for r in d.itertuples(index=False)]
    rows = [[int(v) if hasattr(v, 'item') and isinstance(v.item(), int) else v for v in r] for r in rows]
    seed[k] = {'cols': list(d.columns), 'rows': rows}
s = json.dumps(seed, separators=(',', ':'), default=lambda o: o.item() if hasattr(o, 'item') else str(o))
open(out, 'w').write('window.SEED_DATA=' + s.replace('<', '\\u003c') + ';\n')
print(len(s) / 1e6, 'MB', {k: len(v['rows']) for k, v in seed.items() if k != 'event'})
