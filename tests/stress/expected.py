import sys, json, pandas as pd
A, C = sys.argv[1], sys.argv[2]
P = pd.read_excel(A, sheet_name='People'); R = pd.read_excel(A, sheet_name='Registrations')
D = pd.read_csv(f'{C}/campaign_daily.csv'); K = pd.read_csv(f'{C}/checkins.csv'); H = pd.read_csv(f'{C}/registration_history.csv'); T = pd.read_csv(f'{C}/targets.csv')
ts = lambda s: pd.to_datetime(s.str.slice(0, 19))
K['t'] = ts(K.occurred_at); H['t'] = ts(H.effective_at); T['t'] = ts(T.effective_at)
D = D.drop_duplicates('activity_id'); K = K.drop_duplicates('event_id'); H = H.drop_duplicates('history_id')
ext = set(P[P.person_type == 'external'].person_id)
def snap(day):
    end = pd.Timestamp(day + ' 23:59:59')
    d = D[D.activity_date <= day]
    reg = R[(R.registered_at <= end) & R.person_id.isin(ext)]
    h = H[H.t <= end].sort_values(['t', 'history_id']).groupby('registration_id').tail(1).set_index('registration_id').status
    st = reg.registration_id.map(h).fillna('none').value_counts().to_dict()
    k = K[(K.t <= end) & K.person_id.isin(ext) & (K.result == 'admitted') & (K.verification == 'verified')]
    att = set(k.person_id)
    regc = reg.set_index('person_id').campaign_id
    per = {}
    for cid, g in d.groupby('campaign_id'):
        per[cid] = {'spend': int(g.marketing_spend_inr.sum()), 'registered': int((reg.campaign_id == cid).sum()), 'attended': int(sum(1 for p in att if regc.get(p) == cid))}
    t = T[T.t <= end].sort_values('t').tail(1).iloc[0] if (T.t <= end).any() else T.sort_values('t').iloc[0]
    return {'date': day, 'spend': int(d.marketing_spend_inr.sum()), 'registered': len(reg), 'status': st, 'visitors': len(att),
            'walkins': sum(1 for p in att if p not in set(R.person_id)), 'target_version': t.target_version, 'visitors_goal': int(t.unique_external_visitors_goal), 'budget': int(t.marketing_budget_inr),
            'cpva': round(d.marketing_spend_inr.sum() / max(1, len(att)), 1), 'campaigns': per}
out = {d: snap(d) for d in ['2025-04-05', '2025-04-20']}
json.dump(out, open('tests/stress/expected.json', 'w'), indent=1, default=int)
for d, s in out.items(): print(d, {k: v for k, v in s.items() if k != 'campaigns'}); print('  ', s['campaigns'])
