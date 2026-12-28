'use strict';
const { rnd, fail, STEP } = require('./common');
// 0 nai, 1 bầu, 2 gà, 3 cá, 4 cua, 5 tôm. Nhà cái là "ngân hàng" của hệ thống.
function reset(t) { t.s = { bets: {}, dice: t.s?.dice || null, rollId: t.s?.rollId || 0 }; }
function roll(t, ctx) {
  const s = t.s;
  if (!Object.keys(s.bets).length) fail('Chưa ai đặt cửa');
  s.dice = [rnd(6), rnd(6), rnd(6)]; s.rollId++;
  const winners = [], losers = [], lines = [];
  for (const [p, b] of Object.entries(s.bets)) {
    let back = 0, put = 0;
    b.forEach((amt, face) => {
      put += amt;
      const hit = s.dice.filter(d => d === face).length;
      if (hit) back += amt * (1 + hit);
    });
    ctx.pay(null, p, back);
    const net = back - put;
    if (net > 0) winners.push(p); else if (net < 0) losers.push(p);
    lines.push(`${ctx.name(p)}: ${net > 0 ? '+' : ''}${net.toLocaleString('vi-VN')}`);
  }
  const names = ['Nai', 'Bầu', 'Gà', 'Cá', 'Cua', 'Tôm'];
  s.last = s.bets; s.bets = {};
  ctx.finish(winners, s.dice.map(d => names[d]).join(' · '), lines.join('\n'), losers);
  t.phase = 'lobby';
}
module.exports = {
  min: 1, max: 20,
  config: { stake: 1000 },
  anyPhase: ['bet', 'clear', 'roll'],
  init(t) { reset(t); },
  reset(t) { reset(t); },
  start() { fail('Bầu cua: đặt cửa rồi bấm "Lắc"'); },
  act(t, pid, m, ctx) {
    const s = t.s;
    if (m.a === 'bet') {
      if (!Number.isInteger(m.face) || m.face < 0 || m.face > 5) return;
      const amt = Math.floor(Number(m.amt) / STEP) * STEP;
      if (!(amt >= STEP && amt <= 100000)) return;
      if (ctx.coins(pid) < amt) fail('Không đủ Lá vàng');
      ctx.pay(pid, null, amt);
      (s.bets[pid] ||= [0, 0, 0, 0, 0, 0])[m.face] += amt;
      if (!t.seats.includes(pid)) t.seats.push(pid);
      t.result = null;
    } else if (m.a === 'clear') {
      const b = s.bets[pid];
      if (!b) return;
      ctx.pay(null, pid, b.reduce((x, y) => x + y, 0));
      delete s.bets[pid];
    } else if (m.a === 'roll') {
      if (pid !== ctx.host) fail('Chỉ chủ phòng được lắc');
      roll(t, ctx);
    }
  },
  onStand(t, pid) { delete t.s.bets[pid]; },
  view(t) { return { bets: t.s.bets, dice: t.s.dice, rollId: t.s.rollId }; },
};
