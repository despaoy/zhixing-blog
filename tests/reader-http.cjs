// The measured site and the independent known-image reference use separate
// loopback servers, with this same stream, MIME and HTTP header behavior.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
function staticServer(root) {
  return http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/^\/$/, '/index.html'));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp' };
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
}
module.exports={staticServer};
