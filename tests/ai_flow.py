import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8766/index.html'); await pg.wait_for_timeout(1500)
        print('backend:', await pg.evaluate('GC.APP.backend'))
        async def ask(q):
            await pg.fill('.chat-foot textarea', q); await pg.keyboard.press('Enter')
            await pg.wait_for_function('!GC.APP.busy', timeout=15000); await pg.wait_for_timeout(200)
            return await pg.evaluate("(()=>{const m=GC.APP.chat.filter(x=>x.role!=='user').slice(-1)[0]; return {text:m.text, tools:(m.tools||[]).map(t=>t.name+(t.error?'!':''))}})()")
        print(await ask('Which campaign is worst on cost per attendee?'))
        # change data: add ₹50k spend to Creator Partners, re-ask -> answer must change
        await pg.evaluate("""(()=>{const ov=GC.APP.ov; ov.dailyAdded.push({activity_id:'TEST1',campaign_id:'C03',activity_date:'2025-04-01',impressions:0,clicks:0,reported_reach:0,landing_page_sessions:0,registration_starts:0,marketing_spend_inr:50000,platform:'test'});})()""")
        await pg.click('nav.side button:has-text("Data")'); await pg.click('nav.side button:has-text("Overview")')
        await pg.evaluate("localStorage.setItem('campusfest-growth-center-v3', JSON.stringify(GC.APP.ov))"); await pg.reload(); await pg.wait_for_timeout(1500)
        print(await ask('Which campaign is worst on cost per attendee now?'))
        print(await ask('Which colleges did attendees come from?'))
        print(await ask('bad campaign id test'))
        r = await ask('Make that a task for Arjun')
        print(r)
        await pg.screenshot(path='./shot_chat_pending.png')
        await pg.click('.pending button:has-text("Confirm")'); await pg.wait_for_timeout(300)
        print('task created:', await pg.evaluate("GC.APP.ov.tasks[0].title + ' | ' + GC.APP.ov.tasks[0].created_by"))
        await pg.screenshot(path='./shot_chat_done.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
