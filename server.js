const http = require('http');
const port = process.env.PORT || 3100;
http.createServer((req, res) => {
  if (req.url === '/salud') { res.writeHead(200, {'content-type':'application/json'}); return res.end('{"ok":true}'); }
  res.writeHead(200, {'content-type':'text/html; charset=utf-8'});
  res.end('<!doctype html><meta name=viewport content="width=device-width"><title>ManglarHack</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#0f2e24;color:#e6f4ec"><div style="text-align:center"><h1>🌿 ManglarHack 2026</h1><p>Entorno en construcción</p></div>');
}).listen(port, '127.0.0.1', () => console.log('manglar escuchando en', port));
