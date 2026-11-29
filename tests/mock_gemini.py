# Mock of the /api/chat proxy speaking Gemini's generateContent format, to test the client tool loop.
import json, sys
from http.server import SimpleHTTPRequestHandler, HTTPServer
class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/api/chat'):
            return self._json({'ok': True, 'configured': True, 'model': 'mock'})
        return super().do_GET()
    def _json(self, o, code=200):
        b = json.dumps(o).encode(); self.send_response(code); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['content-length'])))
        p = body['payload']; c = p['contents']; last = c[-1]['parts'][0]
        assert p['tools'][0]['functionDeclarations'], 'tools missing'
        assert 'systemInstruction' in p
        fc = lambda name, args: {'candidates': [{'content': {'role': 'model', 'parts': [{'functionCall': {'name': name, 'args': args}, 'thoughtSignature': 'sig123'}]}}]}
        txt = lambda t: {'candidates': [{'content': {'role': 'model', 'parts': [{'text': t}]}}]}
        if 'text' in last:
            q = last['text'].lower()
            if 'college' in q and 'which' in q: return self._json(fc('get_data_dictionary', {}))
            if 'task' in q: return self._json(fc('propose_task', {'title': 'Cap Paid Social prospecting', 'campaign_id': 'C02', 'owner': 'Arjun Verma', 'due_date': '2025-04-27', 'priority': 'high', 'rationale': 'CPVA 273.5 vs target 136.4'}))
            if 'bad' in q: return self._json(fc('get_campaign_metrics', {'campaign_id': 'C99'}))
            return self._json(fc('get_campaign_metrics', {}))
        fr = last.get('functionResponse')
        if fr:
            # check thought signature round-tripped
            sig_ok = any('thoughtSignature' in pp for cc in c for pp in cc['parts'])
            r = fr['response']['result']
            if fr['name'] == 'get_campaign_metrics':
                if 'error' in r: return self._json(txt('Tool error surfaced: ' + r['error']))
                worst = max(r['campaigns'], key=lambda x: x['cost_per_verified_attendee'] or 0)
                if not any(cc['parts'][0].get('functionCall', {}).get('name') == 'calculate' for cc in c if cc['role']=='model'):
                    return self._json(fc('calculate', {'expression': f"{worst['spend']}/{worst['attended']}"}))
            if fr['name'] == 'calculate':
                prev = [cc for cc in c if cc['parts'][0].get('functionResponse', {}).get('name') == 'get_campaign_metrics'][-1]['parts'][0]['functionResponse']['response']['result']
                worst = max(prev['campaigns'], key=lambda x: x['cost_per_verified_attendee'] or 0)
                return self._json(txt(f"**{worst['campaign_name']}** has the highest cost per verified attendee: ₹{r['result']} (as of {prev['as_of']}).\n\n**Evidence**\n- spend ₹{worst['spend']} ÷ {worst['attended']} visitors\n- show rate {worst['show_rate']}\n\n(signature round-trip: {sig_ok})"))
            if fr['name'] == 'get_data_dictionary':
                return self._json(txt('The data cannot answer that: colleges are not recorded. Not available: ' + r['not_available'][1]))
            if fr['name'] == 'propose_task':
                return self._json(txt(f"I've proposed the task ({r['pending_action_id']}). Please confirm it in the card."))
        return self._json(txt('ok'))
HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
