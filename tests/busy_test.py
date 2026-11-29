# Simulates Gemini "high demand" (503) errors for the browser-key path and checks retry + model fallback + Retry button.
import asyncio, json
from playwright.async_api import async_playwright
calls = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        mode = {'all_busy': False}
        async def handle(route):
            url = route.request.url; model = url.split('/models/')[1].split(':')[0]
            body = json.loads(route.request.post_data); calls.append(model)
            busy = {'error': {'code': 503, 'message': 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.', 'status': 'UNAVAILABLE'}}
            if mode['all_busy'] or model == 'gemini-flash-latest':
                return await route.fulfill(status=503, content_type='application/json', body=json.dumps(busy))
            last = body['contents'][-1]['parts'][0]
            if 'text' in last:
                out = {'candidates': [{'content': {'role': 'model', 'parts': [{'functionCall': {'name': 'get_overview', 'args': {}}, 'thoughtSignature': 'abc'}]}}]}
            else:
                v = last['functionResponse']['response']['result']['totals']['verified_external_visitors']
                out = {'candidates': [{'content': {'role': 'model', 'parts': [{'text': f'**{v}** verified visitors (answered by {model}).'}]}}]}
            await route.fulfill(status=200, content_type='application/json', body=json.dumps(out))
        await pg.route('https://generativelanguage.googleapis.com/**', handle)
        await pg.goto('http://127.0.0.1:8765/index.html'); await pg.wait_for_timeout(1000)
        await pg.evaluate("GC.APP.ov.settings={aiBackend:'gemini-key',geminiKey:'test-key',geminiModel:'gemini-flash-latest'}; localStorage.setItem('campusfest-growth-center-v3', JSON.stringify(GC.APP.ov))")
        await pg.reload(); await pg.wait_for_timeout(1000)
        print('backend', await pg.evaluate('GC.APP.backend'))
        async def ask(q):
            await pg.fill('.chat-foot textarea', q); await pg.keyboard.press('Enter')
            await pg.wait_for_function('!GC.APP.busy', timeout=30000); await pg.wait_for_timeout(200)
            return await pg.evaluate("GC.APP.chat.slice(-1)[0].text")
        print('1) first model busy ->', await ask('How many attended?'), '| calls', calls); calls.clear()
        print('   sticky model next turn ->', await ask('And again?'), '| calls', calls); calls.clear()
        mode['all_busy'] = True
        r = await ask('Third question'); print('2) all busy ->', r, '| calls', calls)
        print('   retry button shown:', await pg.locator('.msg.err button:has-text("Retry")').count())
        print('   conversation turns kept clean:', await pg.evaluate("GC.APP.conv.gemini.length"))
        mode['all_busy'] = False; calls.clear()
        await pg.click('.msg.err button:has-text("Retry")'); await pg.wait_for_function('!GC.APP.busy', timeout=30000); await pg.wait_for_timeout(200)
        print('3) after Retry ->', await pg.evaluate("GC.APP.chat.slice(-1)[0].text"), '| errors left on screen:', await pg.locator('.msg.err').count())
        print('page errors', errs)
        await b.close()
asyncio.run(main())
