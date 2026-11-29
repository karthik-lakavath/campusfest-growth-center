import asyncio, json
from playwright.async_api import async_playwright
EXP = json.load(open('tests/stress/expected.json'))
FILES = [('daily', 'campaign_daily.csv'), ('checkins', 'checkins.csv'), ('reg_history', 'registration_history.csv'), ('targets', 'targets.csv')]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8766/index.html'); await pg.wait_for_timeout(1200)
        await pg.click('nav.side button:has-text("Data")')
        for table, f in FILES:
            await pg.select_option('main select.in >> nth=-1', table)
            await pg.set_input_files('main input[type=file][accept=".csv,text/csv"]', f'tests/stress/csv/{f}')
            await pg.click('button:has-text("Replace table from CSV")'); await pg.wait_for_timeout(1500)
            await pg.click('nav.side button:has-text("Data")')
        print('replaced:', await pg.evaluate("Object.keys(GC.APP.ov.tableReplacements)"))
        fails = 0
        for day, e in EXP.items():
            s = await pg.evaluate(f"(()=>{{const s=GC.snap('{day}'); return {{spend:s.totals.spend, registered:s.totals.registered_external_people, status:s.totals.status, visitors:s.totals.verified_external_visitors, walkins:s.totals.walkin_visitors, version:s.targets.version, goal:s.targets.visitors_goal, budget:s.targets.budget, camps:Object.fromEntries(s.campaigns.map(c=>[c.campaign_id,{{spend:c.spend,registered:c.registered,attended:c.attended}}]))}}}})()")
            st = {k: v for k, v in s['status'].items() if v}
            checks = [('spend', s['spend'], e['spend']), ('registered', s['registered'], e['registered']), ('status', st, e['status']), ('visitors', s['visitors'], e['visitors']),
                      ('walkins', s['walkins'], e['walkins']), ('target version', s['version'], e['target_version']), ('visitor goal', s['goal'], e['visitors_goal']), ('budget', s['budget'], e['budget']), ('per-campaign', s['camps'], e['campaigns'])]
            for n, got, want in checks:
                ok = got == want; fails += not ok
                print(('PASS' if ok else 'FAIL'), day, n, '' if ok else f'got {got} want {want}')
        # persistence across reload
        await pg.reload(); await pg.wait_for_timeout(1500)
        v = await pg.evaluate("GC.snap('2025-04-20').totals.verified_external_visitors"); print('after reload visitors', v, 'PASS' if v == EXP['2025-04-20']['visitors'] else 'FAIL')
        # what the AI analyst's tools return on the changed data
        await pg.evaluate("GC.APP.asOf='2025-04-20'")
        ov = await pg.evaluate("GC.tool('get_overview',{})")
        print('AI get_overview: visitors', ov['totals']['verified_external_visitors'], '| spend', ov['totals']['spend'], '| budget left', ov['vs_target']['budget_remaining'], '| target', ov['targets']['version'], '| CPVA', ov['totals']['cost_per_verified_attendee'])
        cm = await pg.evaluate("GC.tool('get_campaign_metrics',{campaign_id:'C02'})")
        c = cm['campaigns'][0]; print('AI Paid Social: spend', c['spend'], 'visitors', c['attended'], 'show', c['show_rate'], 'CPVA', c['cost_per_verified_attendee'])
        rec = await pg.evaluate("GC.tool('get_recommendations',{})"); print('AI verdicts:', {i['campaign_name']: i['verdict'] for i in rec['items']})
        ap = await pg.evaluate("GC.tool('get_overview',{as_of:'2025-04-05'})"); print('AI on 5 Apr: target', ap['targets']['version'], 'confirmed', ap['totals']['status']['confirmed'], 'visitors', ap['totals']['verified_external_visitors'])
        dq = ov['data_quality']; print('AI data quality: dupes removed', dq['duplicates_removed'], 'denied', dq['checkins']['denied'], 'pending/unverified', dq['checkins']['pending_or_unverified'], 'credits', dq['vendor_credits_inr'])
        q = await pg.evaluate("GC.tool('query_data',{table:'checkins',filters:[{field:'result',op:'eq',value:'denied'}],group_by:['campaign_name'],metrics:[{op:'count'}],sort:{field:'count',dir:'desc'},limit:3})"); print('AI query denied by campaign:', q['rows'])
        bad = await pg.evaluate("GC.tool('query_data',{table:'people',group_by:['college']})"); print('AI asks for college:', bad.get('error', '')[:110])
        sim = await pg.evaluate("GC.tool('simulate_budget_reallocation',{moves:[{from:'C02',to:'C05',amount:40000}]})"); print('AI simulate ₹40k Paid Social→Referrals:', sim['total_delta'], 'attendees')
        calc = await pg.evaluate("GC.tool('calculate',{expression:'320500-320000'})"); print('AI calculate overspend:', calc['result'])
        for tab in ['Overview', 'Campaigns', 'Decide']:
            await pg.click(f'nav.side button:has-text("{tab}")'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f'tests/stress/stress_{tab.lower()}.png')
        print('page errors', errs, '| failures', fails)
        await b.close()
asyncio.run(main())
