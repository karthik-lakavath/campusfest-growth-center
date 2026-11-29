// Inlines everything into one self-contained index.html (works on Vercel, any static host, or as a Claude artifact).
const fs = require('fs');
const r = (p) => fs.readFileSync(__dirname + '/src/' + p, 'utf8');
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CampusFest Growth Center</title>
<style>${r('app.css')}</style></head>
<body><div id="app"><p style="padding:24px;font-family:sans-serif">Loading the Growth Center…</p></div>
<script>${safe(r('seed.js'))}</script>
<script>${safe(r('engine.js'))}</script>
<script>${safe(r('ai.js'))}</script>
<script>${safe(r('app.js'))}</script>
</body></html>`;
fs.mkdirSync(__dirname + '/dist', { recursive: true }); fs.writeFileSync(__dirname + '/dist/growth-center-standalone.html', html);
console.log('dist/growth-center-standalone.html', (html.length / 1e6).toFixed(2), 'MB');
