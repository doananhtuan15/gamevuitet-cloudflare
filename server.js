'use strict';
// Máy chủ Node để chơi trong mạng nhà (trên Internet dùng Cloudflare: worker/index.js).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const core = require('./lib/room');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.json': 'application/json', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (p === '/health') { res.end('ok'); return; }
  if (p === '/api/rooms' && req.method === 'POST') {
    if (rooms.size >= 500) { res.writeHead(503); return res.end(); }
    let code;
    do code = core.newCode(); while (rooms.has(code));
    const room = core.createRoom(code);
    rooms.set(code, { room, socks: new Map() });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ code }));
  }
  if (p === '/') p = '/index.html';
  const file = path.join(PUB, path.normalize(p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Không tìm thấy'); }
    res.writeHead(200, { 'Content-Type': (MIME[path.extname(file)] || 'application/octet-stream') + (/\.(html|js|css|json|svg)$/.test(file) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const rooms = new Map(); // code -> { room, socks: pid -> ws }
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function io(entry) {
  return {
    online: pid => entry.socks.has(pid),
    send: (pid, o) => send(entry.socks.get(pid), o),
    drop: pid => {
      const ws = entry.socks.get(pid);
      entry.socks.delete(pid);
      send(ws, { type: 'gone', replaced: true, msg: 'Bạn đã mở phòng ở nơi khác' });
      ws?.close();
    },
  };
}

const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', (ws, req) => {
  const RATE = Number(process.env.RATE) || 40;
  const entry = rooms.get(new URL(req.url, 'http://x').searchParams.get('code'));
  let pid = null, budget = RATE;
  const refill = setInterval(() => { budget = RATE; }, 2000);
  const mine = () => pid && entry.socks.get(pid) === ws;
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    if (String(raw) === 'ping') return ws.send('pong');
    if (--budget < 0) return;
    try {
      const m = JSON.parse(raw);
      if (!m || typeof m !== 'object') return;
      if (m.type === 'join' || m.type === 'resume') {
        if (pid) return;
        if (!entry) return send(ws, { type: 'gone', msg: 'Không tìm thấy phòng này' });
        const res = core.join(entry.room, m, io(entry));
        if (res.gone) return send(ws, { type: 'gone', msg: res.gone });
        pid = res.pid;
        entry.socks.set(pid, ws);
        return core.welcome(entry.room, pid, io(entry));
      }
      if (!mine()) return;
      if (core.message(entry.room, pid, m, io(entry)).left) {
        entry.socks.delete(pid);
        core.disconnect(entry.room, pid, io(entry));
        pid = null;
      }
    } catch (e) {
      if (!(e instanceof SyntaxError)) send(ws, { type: 'error', msg: e.message });
    }
  });
  ws.on('close', () => {
    clearInterval(refill);
    if (mine()) { entry.socks.delete(pid); core.disconnect(entry.room, pid, io(entry)); }
  });
  ws.on('error', () => {});
});

setInterval(() => {
  const now = Date.now();
  for (const [code, entry] of rooms) {
    if (core.expired(entry.room, now, io(entry))) rooms.delete(code);
    else core.tick(entry.room, now, io(entry));
  }
}, 500);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 25000);

server.listen(PORT, () => {
  console.log(`Sảnh Tết đang chạy: http://localhost:${PORT}`);
  for (const list of Object.values(require('os').networkInterfaces()))
    for (const i of list) if (i.family === 'IPv4' && !i.internal) console.log(`  Điện thoại cùng Wi-Fi mở: http://${i.address}:${PORT}`);
});
