'use strict';
// 20 người trong một phòng, lô tô máy tự gọi (kiểm tra hẹn giờ), rồi nối lại.
// Chạy: URL=ws://127.0.0.1:8787 node test/tai.js [giai-đoạn: 1 | 2]
const WebSocket = require('ws');
const assert = require('assert');
const fs = require('fs');
const URL = process.env.URL || 'ws://localhost:3000';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bot = (code, first) => new Promise(res => {
  const ws = new WebSocket(`${URL}/ws?code=${code}`), b = { ws, errors: [], states: 0 };
  b.send = o => ws.send(JSON.stringify(o));
  ws.on('open', () => b.send(first));
  ws.on('message', d => {
    if (String(d) === 'pong') { b.pong = true; return; }
    const m = JSON.parse(d);
    if (m.type === 'joined') b.token = m.token;
    if (m.type === 'state') { b.st = m; b.states++; res(b); }
    if (m.type === 'error') b.errors.push(m.msg);
    if (m.type === 'gone') { b.gone = m.msg; res(b); }
  });
});
(async () => {
  const file = '/tmp/tai.json';
  if (process.argv[2] === '2') { // sau khi khởi động lại máy chủ
    const s = JSON.parse(fs.readFileSync(file));
    const b = await bot(s.code, { type: 'resume', token: s.token });
    b.send({ type: 'watch', game: 'loto' }); await sleep(300);
    assert.strictEqual(b.st.room.players.length, 20);
    assert.strictEqual(b.st.room.players.reduce((a, p) => a + p.coins, 0), s.total);
    assert.strictEqual(b.st.table.phase, 'playing');
    const n = b.st.table.v.called.length;
    assert.ok(n >= s.called);
    await sleep(9000);
    assert.ok(b.st.table.v.called.length > n || b.st.table.phase === 'ended', 'hẹn giờ không chạy lại');
    console.log('OK khởi động lại: còn 20 người, Lá vàng, ván đang chơi;', n, '->', b.st.table.v.called.length, 'số');
    process.exit(0);
  }
  const { code } = await (await fetch(URL.replace(/^ws/, 'http') + '/api/rooms', { method: 'POST' })).json();
  const bots = [];
  for (let i = 0; i < 20; i++) bots.push(await bot(code, { type: 'join', name: 'Người ' + i }));
  const extra = await Promise.race([bot(code, { type: 'join', name: 'Người 21' }), sleep(800)]);
  assert.ok(!extra, 'người thứ 21 phải bị từ chối');
  const [host] = bots;
  bots.forEach((b, i) => { b.send({ type: 'watch', game: 'loto' }); b.send({ type: 'act', game: 'loto', a: 'pick', id: i * 2 }); b.send({ type: 'act', game: 'loto', a: 'pick', id: i * 2 + 1 }); });
  await sleep(1500);
  bots.slice(1).forEach(b => b.send({ type: 'ready', game: 'loto' }));
  await sleep(800);
  host.send({ type: 'config', game: 'loto', key: 'seconds', value: 3 });
  let t0 = Date.now();
  host.send({ type: 'start', game: 'loto' });
  while (host.st.table.phase !== 'playing') await sleep(5);
  console.log('20 người: phản hồi lệnh bắt đầu sau', Date.now() - t0, 'ms');
  await sleep(10000);
  const called = host.st.table.v.called.length;
  assert.ok(called >= 2, 'máy phải tự gọi số, mới ' + called);
  assert.ok(bots.every(b => b.st.table.v.called.length === called), 'mọi máy thấy cùng số');
  host.send('x'); host.ws.send('ping'); await sleep(200);
  assert.ok(host.pong);
  console.log('OK 20 người, tự gọi', called, 'số, mọi máy đồng bộ');
  fs.writeFileSync(file, JSON.stringify({ code, token: host.token, total: host.st.room.players.reduce((a, p) => a + p.coins, 0), called }));
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
