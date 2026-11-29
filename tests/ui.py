import sys, json, asyncio
from playwright.async_api import async_playwright
URL = sys.argv[1]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1500, 'height': 950})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='./shot_overview.png', full_page=False)
        for tab in ['Campaigns', 'Diagnose', 'Decide', 'Execute', 'Data & settings']:
            await pg.click(f'nav.side button:has-text("{tab}")'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f'./shot_{tab.split()[0].lower()}.png', full_page=False)
        # persistence: edit campaign budget, reload, check
        await pg.click('nav.side button:has-text("Campaigns")'); await pg.wait_for_timeout(200)
        await pg.click('tr.click:has-text("Paid Social")'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='./shot_campaign_detail.png', full_page=True)
        inp = pg.locator('label.f:has-text("Planned budget") input'); await inp.fill('45000')
        await pg.click('button:has-text("Save")'); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1000)
        val = await pg.evaluate("GC.APP.M.campaigns.find(c=>c.campaign_id==='C02').planned_budget")
        print('persisted budget', val)
        # preset T-7
        await pg.click('button.chip:has-text("T-7")'); await pg.wait_for_timeout(300)
        await pg.click('nav.side button:has-text("Overview")'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='./shot_t7.png')
        print('backend', await pg.evaluate("GC.APP.backend"))
        print('errors', errs[:10])
        await b.close()
asyncio.run(main())
