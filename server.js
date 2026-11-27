const http = require('http');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 3100;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATOS_DIR = path.join(__dirname, 'datos', 'procesados');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

function sendFileSafe(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(baseDir, safePath);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    return res.end('Prohibido');
  }
  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('No encontrado');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/salud') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end('{"ok":true}');
  }

  if (urlPath.startsWith('/datos/procesados/')) {
    const rel = urlPath.replace('/datos/procesados/', '');
    return sendFileSafe(res, DATOS_DIR, rel);
  }

  const target = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  return sendFileSafe(res, PUBLIC_DIR, target);
}).listen(port, '127.0.0.1', () => console.log('manglar escuchando en', port));
