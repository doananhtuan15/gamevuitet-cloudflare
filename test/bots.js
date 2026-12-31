'use strict';
// Chạy máy chủ trước, rồi: node test/bots.js  (bot chơi trọn mỗi trò qua WebSocket)
const WebSocket = require('ws');
const assert = require('assert');
const URL = process.env.URL || 'ws://localhost:3000';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HTTP = URL.replace(/^ws/, 'http');
async function bot(first) {
  if (first.type === 'create') {
    const { code } = await (await fetch(HTTP + '/api/rooms', { method: 'POST' })).json();
    first = { ...first, type: 'join', code };
  }
  return new Promise(res => {
    const ws = new WebSocket(`${URL}/ws?code=${first.code}`), b = { ws, errors: [] };
    b.send = o => ws.send(JSON.stringify(o));
    ws.on('open', () => b.send(first));
    ws.on('message', d => {
      const m = JSON.parse(d);
      if (m.type === 'joined') Object.assign(b, { code: m.code, token: m.token, tickets: m.tickets });
      if (m.type === 'state') { b.st = m; res(b); }
      if (m.type === 'error') b.errors.push(m.msg);
    });
  });
}
const rand = a => a[Math.floor(Math.random() * a.length)];
(async () => {
  const bots = [await bot({ type: 'create', name: 'Chủ' })];
  for (let i = 1; i < 4; i++) bots.push(await bot({ type: 'join', name: 'Bot' + i, code: bots[0].code }));
  const [host] = bots;
  const tick = () => sleep(Number(process.env.CHO) || 30);
  const total = () => host.st.room.players.reduce((s, p) => s + p.coins, 0);
  const byId = id => bots.find(b => b.st.me === id);

  async function setup(game, list) {
    for (const b of bots) b.send({ type: 'watch', game });
    await tick();
    list.forEach((b, i) => { if (game !== 'loto') b.send({ type: 'sit', game, seat: i }); });
    await tick();
    for (const b of list) b.send({ type: 'ready', game });
    await sleep(30);
    host.errors.length = 0;
    host.send({ type: 'start', game });
    await sleep(30);
    assert.deepStrictEqual(host.errors, [], game);
  }
  const playing = () => host.st.table.phase === 'playing';
  const done = game => { assert.strictEqual(host.st.table.phase, 'ended', game + ' chưa kết thúc'); console.log('OK', game.padEnd(8), '→', host.st.table.result.title, '| thắng:', host.st.table.result.names.join(', ') || '(hòa)'); };

  // Lô tô
  for (const b of bots) b.send({ type: 'watch', game: 'loto' });
  host.send({ type: 'config', game: 'loto', key: 'mode', value: 'host' });
  bots.forEach((b, i) => { b.send({ type: 'act', game: 'loto', a: 'pick', id: i * 2 }); b.send({ type: 'act', game: 'loto', a: 'pick', id: i * 2 + 1 }); });
  await sleep(30);
  bots[1].errors.length = 0;
  bots[1].send({ type: 'act', game: 'loto', a: 'pick', id: 0 }); await tick();
  assert.ok(bots[1].errors[0], 'không được lấy vé người khác');
  await setup('loto', bots);
  while (playing()) { host.send({ type: 'act', game: 'loto', a: 'call' }); await tick(); }
  done('loto');

  // Tiến lên: bot đánh bộ nhỏ nhất chặn được
  await setup('tienlen', bots);
  const { classify, beats } = require('../games/tienlen')._test;
  for (let n = 0; playing() && n < 600; n++) {
    const b = byId(host.st.table.v.turn), v = b.st.table.v, h = v.hand, last = v.last && classify(v.last.cards);
    const cands = [];
    for (let i = 0; i < h.length; i++) for (let len = 1; len <= 8 && i + len <= h.length; len++) cands.push(h.slice(i, i + len));
    b.errors.length = 0;
    const must = v.counts && !v.last ? h[0] : null;
    const c = cands.find(x => classify(x) && (last ? beats(classify(x), last) : x.includes(must)));
    b.send({ type: 'act', game: 'tienlen', ...(c ? { a: 'play', cards: c } : { a: 'pass' }) });
    await tick();
  }
  done('tienlen');

  await setup('xidach', bots);
  for (let n = 0; playing() && n < 100; n++) {
    const b = byId(host.st.table.v.turn);
    b.errors.length = 0;
    b.send({ type: 'act', game: 'xidach', a: 'stay' }); await tick();
    if (b.errors.length) { b.send({ type: 'act', game: 'xidach', a: 'hit' }); await tick(); }
  }
  done('xidach');

  await setup('mau', bots);
  for (let n = 0; playing() && n < 3000; n++) {
    const b = byId(host.st.table.v.turn), v = b.st.table.v;
    if (v.playable.length) b.send({ type: 'act', game: 'mau', a: 'play', id: rand(v.playable), color: rand([0, 1, 2, 3]) });
    else b.send({ type: 'act', game: 'mau', a: v.drawn ? 'pass' : 'draw' });
    await tick();
  }
  done('mau');

  await setup('oanquan', bots.slice(0, 2));
  for (let n = 0; playing() && n < 1500; n++) {
    const v = host.st.table.v, b = byId(host.st.table.seats[v.turn]);
    const cells = (v.turn ? [7, 8, 9, 10, 11] : [1, 2, 3, 4, 5]).filter(i => v.dan[i]);
    b.send({ type: 'act', game: 'oanquan', a: 'sow', cell: rand(cells), dir: rand([1, -1]) });
    await tick();
  }
  done('oanquan');

  await setup('cangua', bots);
  for (let n = 0; playing() && n < 8000; n++) {
    const v = host.st.table.v, b = byId(host.st.table.seats[v.turn]);
    b.send({ type: 'act', game: 'cangua', ...(v.moves ? { a: 'move', n: Math.floor(Math.random() * v.moves.length) } : { a: 'roll' }) });
    await sleep(3);
  }
  done('cangua');

  for (const b of bots) b.send({ type: 'watch', game: 'baucua' });
  await tick();
  bots.forEach((b, i) => b.send({ type: 'act', game: 'baucua', a: 'bet', face: i, amt: 5000 }));
  await sleep(30);
  const before = total();
  bots[1].send({ type: 'act', game: 'baucua', a: 'double' }); await sleep(30);
  bots[1].send({ type: 'act', game: 'baucua', a: 'undo' }); await sleep(30);
  assert.strictEqual(total(), before, 'x2 rồi hoàn tác phải như cũ');
  host.send({ type: 'act', game: 'baucua', a: 'roll' }); await sleep(30);
  assert.deepStrictEqual(bots[1].st.table.v.dice, [-1, -1, -1], 'chưa mở bát không được lộ xúc xắc');
  bots[1].errors.length = 0;
  bots[1].send({ type: 'act', game: 'baucua', a: 'bet', face: 0, amt: 1000 });
  bots[1].send({ type: 'act', game: 'baucua', a: 'open' }); await sleep(40);
  assert.strictEqual(bots[1].errors.length, 2, 'đang lắc: không đặt thêm, người thường không mở');
  host.send({ type: 'act', game: 'baucua', a: 'peek', p: .6 }); await sleep(40);
  assert.strictEqual(bots[1].st.table.v.dice.filter(d => d >= 0).length, 2, 'nặn 60% lộ 2 viên');
  host.send({ type: 'act', game: 'baucua', a: 'open' }); await sleep(40);
  assert.ok(host.st.table.result); console.log('OK baucua   →', host.st.table.result.title);

  // không lộ bài người khác, và nối lại đúng chỗ
  await setup('tienlen', bots);
  assert.strictEqual(bots[1].st.table.v.hand?.length ?? 13, 13);
  assert.ok(!('hands' in bots[1].st.table.v));
  bots[1].ws.close(); await sleep(50);
  const back = await bot({ type: 'resume', code: host.code, token: bots[1].token });
  assert.strictEqual(back.st.me, bots[1].st.me); console.log('OK nối lại phiên, không lộ bài');
  console.log('Tổng thỏi vàng:', total());
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
