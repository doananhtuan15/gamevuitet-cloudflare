'use strict';
const { rnd, fail, STEP } = require('./common');
// 0 nai, 1 bầu, 2 gà, 3 cá, 4 cua, 5 tôm. Nhà cái là "ngân hàng" của hệ thống.
const NAMES = ['Nai', 'Bầu', 'Gà', 'Cá', 'Cua', 'Tôm'];
const AUTO_MS = 10000;                       // 2 giây lắc + 8 giây nặn, rồi tự mở
const sum = a => a.reduce((x, y) => x + y, 0);
const shownAt = p => p >= .9 ? 3 : p >= .55 ? 2 : p >= .25 ? 1 : 0;

function reset(t) {
  const o = t.s || {};
  t.s = { stage: 'bet', bets: {}, undo: {}, dice: o.dice || null, rollId: o.rollId || 0, history: o.history || [], peek: 0, openAt: 0, net: {} };
}
// phòng được lưu từ bản cũ: bổ sung các trường mới, giữ nguyên cửa đang đặt
function upgrade(t) { if (!t.s.stage) Object.assign(t.s, { stage: 'bet', undo: {}, history: [], peek: 0, openAt: 0, net: {} }); }
function open(t, ctx) {
  const s = t.s, winners = [], losers = [], lines = [];
  s.net = {};
  for (const [p, b] of Object.entries(s.bets)) {
    let back = 0;
    b.forEach((amt, face) => {
      const hit = s.next.filter(d => d === face).length;
      if (hit) back += amt * (1 + hit);
    });
    ctx.pay(null, p, back);
    const net = back - sum(b);
    s.net[p] = net;
    if (net > 0) winners.push(p); else if (net < 0) losers.push(p);
    lines.push(`${ctx.name(p)}: ${net > 0 ? '+' : ''}${net.toLocaleString('vi-VN')}`);
  }
  s.dice = s.next; s.next = null; s.stage = 'bet'; s.peek = 0;
  s.history = [...s.history, s.dice].slice(-10);
  s.bets = {}; s.undo = {};
  ctx.finish(winners, s.dice.map(d => NAMES[d]).join(' · '), lines.join('\n'), losers);
  t.phase = 'lobby';
}
// cộng thêm một lượt đặt (mảng 6 số), nhớ lại để hoàn tác
function put(t, pid, add, ctx) {
  const total = sum(add);
  if (ctx.coins(pid) < total) fail('Không đủ thỏi vàng');
  ctx.pay(pid, null, total);
  const b = (t.s.bets[pid] ||= [0, 0, 0, 0, 0, 0]);
  add.forEach((v, i) => { b[i] += v; });
  (t.s.undo[pid] ||= []).push(add);
  if (t.s.undo[pid].length > 30) t.s.undo[pid].shift();
  if (!t.seats.includes(pid)) t.seats.push(pid);
  t.result = null;
}

module.exports = {
  min: 1, max: 20,
  config: { stake: 1000 },
  anyPhase: ['bet', 'undo', 'double', 'clear', 'roll'],
  init(t) { reset(t); },
  reset(t) { reset(t); },
  start() { fail('Bầu cua: đặt cửa rồi bấm "Lắc"'); },
  act(t, pid, m, ctx) {
    upgrade(t);
    const s = t.s;
    if (m.a === 'peek' || m.a === 'open') {
      if (pid !== ctx.host) fail('Chỉ chủ phòng được mở bát');
      if (s.stage !== 'shake') return;
      if (m.a === 'peek') s.peek = Math.max(s.peek, Math.min(1, Number(m.p) || 0));   // bát chỉ mở thêm, không đóng lại
      if (m.a === 'open' || s.peek >= .9) open(t, ctx);
      return;
    }
    if (s.stage !== 'bet') fail('Đang lắc, chờ mở bát đã nhé');
    if (m.a === 'bet') {
      if (!Number.isInteger(m.face) || m.face < 0 || m.face > 5) return;
      const amt = Math.floor(Number(m.amt) / STEP) * STEP;
      if (!(amt >= STEP && Number.isFinite(amt))) return;
      const add = [0, 0, 0, 0, 0, 0]; add[m.face] = amt;
      put(t, pid, add, ctx);
    } else if (m.a === 'double') {
      if (!s.bets[pid]) fail('Đặt cửa trước rồi mới nhân đôi');
      put(t, pid, s.bets[pid].slice(), ctx);
    } else if (m.a === 'undo') {
      const last = s.undo[pid]?.pop();
      if (!last) return;
      ctx.pay(null, pid, sum(last));
      last.forEach((v, i) => { s.bets[pid][i] -= v; });
      if (!sum(s.bets[pid])) delete s.bets[pid];
    } else if (m.a === 'clear') {
      if (!s.bets[pid]) return;
      ctx.pay(null, pid, sum(s.bets[pid]));
      delete s.bets[pid]; delete s.undo[pid];
    } else if (m.a === 'roll') {
      if (pid !== ctx.host) fail('Chỉ chủ phòng được lắc');
      if (!Object.keys(s.bets).length) fail('Chưa ai đặt cửa');
      s.next = [rnd(6), rnd(6), rnd(6)];
      s.stage = 'shake'; s.peek = 0; s.rollId++; s.openAt = Date.now() + AUTO_MS;
      t.phase = 'playing'; t.result = null;
    }
  },
  next: t => t.s.openAt,
  resume(t, now) { t.s.openAt = now + AUTO_MS; },
  tick(t, now, ctx) {
    if (t.s.stage !== 'shake' || now < t.s.openAt) return false;
    open(t, ctx);
    return true;
  },
  onStand(t, pid) { delete t.s.bets[pid]; },
  view(t) {
    upgrade(t);
    const s = t.s, shaking = s.stage === 'shake', n = shownAt(s.peek);
    // khi chưa mở hẳn chỉ gửi những viên đã lộ; -1 = còn nằm dưới bát
    return {
      stage: s.stage, bets: s.bets, rollId: s.rollId, history: s.history, peek: s.peek, openAt: s.openAt,
      dice: shaking ? s.next.map((d, i) => i < n ? d : -1) : s.dice, net: shaking ? {} : s.net,
      canUndo: Object.keys(s.undo).filter(p => s.undo[p].length && s.bets[p]),
    };
  },
};
