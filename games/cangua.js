'use strict';
const { die, fail } = require('./common');
const NAMES = ['Long', 'Lân', 'Quy', 'Phụng'];
const LAP = 56, SIDE = 14, GATE = 55;     // 4 khu x (13 ô + 1 ô cửa chuồng)
const startOf = seat => seat * SIDE + 1;  // ô XUẤT PHÁT
// horse: { z:'yard' } | { z:'track', p:0..55 } (55 = ô VÀO) | { z:'home', k:1..6 }
const cell = (seat, p) => (startOf(seat) + p) % LAP;
const isExtra = d => d[0] === d[1] || (d[0] + d[1] === 7 && (d[0] === 1 || d[0] === 6));
const ROLL_MS = 10000, AWAY_MS = 90000;

function occupant(t, c) {
  for (let s = 0; s < 4; s++) {
    const hs = t.s.horses[s];
    if (!hs) continue;
    const i = hs.findIndex(h => h.z === 'track' && cell(s, h.p) === c);
    if (i >= 0) return { seat: s, i, h: hs[i] };
  }
  return null;
}
const homeHas = (hs, from, to) => hs.some(h => h.z === 'home' && h.k >= from && h.k <= to);
const done = hs => hs.every(h => h.z === 'home' && h.k >= 3);

function moves(t, seat, d) {
  const out = [], hs = t.s.horses[seat], total = d[0] + d[1], dbl = d[0] === d[1];
  let exitAdded = false;
  hs.forEach((h, i) => {
    if (h.z === 'yard') {
      if (!isExtra(d) || exitAdded) return;
      const o = occupant(t, startOf(seat));
      if (o && o.seat === seat) return;
      exitAdded = true;
      out.push({ i, kind: 'exit' });
    } else if (h.z === 'track') {
      const np = h.p + total;
      for (let q = h.p + 1; q < Math.min(np, LAP); q++) if (occupant(t, cell(seat, q))) return;
      if (np <= GATE) {
        const o = occupant(t, cell(seat, np));
        if (o && o.seat === seat) return;
        out.push({ i, kind: 'move', np });
      } else {
        const k = np - GATE;
        if (k > 6 || homeHas(hs, 1, k)) return;
        out.push({ i, kind: 'enter', k });
      }
    } else {
      if (h.k >= 6 || homeHas(hs, h.k + 1, h.k + 1)) return;
      if (total === h.k + 1) out.push({ i, kind: 'step', k: h.k + 1 });
      else if (dbl) out.push({ i, kind: 'raise', k: h.k + 1 });
    }
  });
  return out;
}

const alive = (t, s) => t.s.horses[s] && !t.s.out.includes(s) && !t.s.rank.includes(s);
function nextSeat(t, from) {
  for (let i = 1; i <= 4; i++) { const s = (from + i) % 4; if (alive(t, s)) return s; }
  return from;
}
function setTurn(t, s) { t.s.turn = s; t.s.moves = null; t.s.since = Date.now(); }

function checkEnd(t, ctx) {
  const left = [0, 1, 2, 3].filter(s => alive(t, s));
  if (left.length > 1) return false;
  const order = [...t.s.rank, ...left, ...[...t.s.out].reverse()];
  const lines = order.map((s, i) => `Hạng ${i + 1}: ${ctx.name(t.seats[s])} (${NAMES[s]})`);
  ctx.finish([t.seats[order[0]]], 'Về đích!', lines.join('\n'), null, order.map(s => ({ name: ctx.name(t.seats[s]), seat: s })));
  return true;
}

// sự kiện để giao diện diễn hoạt từng bước
function emit(t, e) { t.s.ev.push({ n: ++t.s.seq, ...e }); if (t.s.ev.length > 16) t.s.ev.shift(); }

function roll(t, ctx) {
  const s = t.s.turn, d = [die(), die()];
  t.s.dice = d; t.s.rollId++;
  emit(t, { k: 'roll', seat: s, d });
  const list = moves(t, s, d);
  ctx.log(`${NAMES[s]} tung ${d[0]} + ${d[1]}${list.length ? '' : ' – không đi được'}`);
  if (!list.length) setTurn(t, nextSeat(t, s));
  else { t.s.moves = list; t.s.since = Date.now(); }
}

function apply(t, ctx, mv) {
  const s = t.s.turn, hs = t.s.horses[s], h = hs[mv.i], stake = t.config.stake, me = t.seats[s];
  const collect = why => {
    if (!stake) return;
    for (let o = 0; o < 4; o++) if (o !== s && t.s.horses[o] && !t.s.out.includes(o)) ctx.pay(t.seats[o], me, stake);
    ctx.log(`${NAMES[s]} nhận thỏi vàng: ${why}`);
  };
  const kick = c => {
    const o = occupant(t, c);
    if (!o || o.seat === s) return;
    const foot = t.config.footDouble && o.h.p >= GATE - 1;
    t.s.horses[o.seat][o.i] = { z: 'yard' };
    emit(t, { k: 'kick', seat: o.seat, i: o.i, from: { ...o.h } });
    ctx.log(`${NAMES[s]} đá ngựa ${NAMES[o.seat]}!`);
    if (t.config.payKick) ctx.pay(t.seats[o.seat], me, stake * (foot ? 2 : 1));
  };
  const from = { ...h };
  const to = mv.kind === 'exit' ? { z: 'track', p: 0 } : mv.kind === 'move' ? { z: 'track', p: mv.np } : { z: 'home', k: mv.k };
  emit(t, { k: 'move', seat: s, i: mv.i, from, to });
  if (mv.kind === 'exit') {
    kick(startOf(s));
    hs[mv.i] = { z: 'track', p: 0 };
    if (t.config.payExit) collect('xuất chuồng');
  } else if (mv.kind === 'move') {
    kick(cell(s, mv.np));
    h.p = mv.np;
  } else {
    hs[mv.i] = { z: 'home', k: mv.k };
    if (mv.kind === 'enter' && t.config.payEnter) collect('vào chuồng');
    if (mv.k === 6 && t.config.paySix) collect('lên ô 6');
  }
  if (done(hs)) { t.s.rank.push(s); emit(t, { k: 'rank', seat: s, place: t.s.rank.length }); ctx.log(`${NAMES[s]} đã về đích, hạng ${t.s.rank.length}`); }
  if (checkEnd(t, ctx)) return;
  if (isExtra(t.s.dice) && alive(t, s)) setTurn(t, s); else setTurn(t, nextSeat(t, s));
}

function pickFirst(t, ctx) {
  const occ = [0, 1, 2, 3].filter(s => t.seats[s]);
  for (;;) {
    const d = [die(), die()], n = d[0] + d[1];
    let s;
    if (occ.length === 2) s = occ[n % 2 === 0 ? 0 : 1];
    else if (occ.length === 3) s = occ[[1, 4, 7, 10].includes(n) ? 0 : [2, 5, 8, 11].includes(n) ? 1 : 2];
    else if (n >= 5) s = (n - 5) % 4;
    else continue;
    ctx.log(`Tung chọn người đi trước: ${d[0]} + ${d[1]} = ${n} → ${NAMES[s]}`);
    return s;
  }
}

module.exports = {
  min: 2, max: 4, namedSeats: true,
  config: { stake: 1000, payExit: true, payEnter: true, paySix: true, payKick: true, footDouble: true },
  start(t, ctx) {
    t.s = { horses: t.seats.length ? [0, 1, 2, 3].map(s => t.seats[s] ? Array.from({ length: 4 }, () => ({ z: 'yard' })) : null) : [], rank: [], out: [], dice: null, rollId: 0, ev: [], seq: 0 };
    setTurn(t, pickFirst(t, ctx));
  },
  act(t, pid, m, ctx) {
    const seat = t.seats.indexOf(pid);
    if (seat < 0) fail('Bạn đang xem, không ở trong ván');
    if (m.a === 'surrender') {
      if (!alive(t, seat)) return;
      t.s.out.push(seat);
      t.s.horses[seat] = t.s.horses[seat].map(() => ({ z: 'yard' }));
      ctx.log(`${NAMES[seat]} xin thua`);
      if (!checkEnd(t, ctx) && t.s.turn === seat) setTurn(t, nextSeat(t, seat));
      return;
    }
    if (seat !== t.s.turn) fail('Chưa đến lượt bạn');
    if (m.a === 'roll') { if (!t.s.moves) roll(t, ctx); }
    else if (m.a === 'move') {
      const mv = t.s.moves?.[m.n];
      if (mv) apply(t, ctx, mv);
    }
  },
  next: t => t.s.moves ? null : t.s.since + ROLL_MS,
  resume(t, now) { t.s.since = now; },
  tick(t, now, ctx) {
    if (!t.s.moves && now - t.s.since >= ROLL_MS) { roll(t, ctx); return true; }
    return false;
  },
  skip(t, ctx) {
    if (!t.s.moves) fail('Máy sẽ tự tung sau 10 giây');
    if (ctx.online(t.seats[t.s.turn]) || Date.now() - t.s.since < AWAY_MS) fail('Chỉ bỏ lượt khi người đó vắng và đã quá 90 giây');
    setTurn(t, nextSeat(t, t.s.turn));
  },
  view(t) {
    const s = t.s;
    return s.horses ? { horses: s.horses, turn: s.turn, dice: s.dice, rollId: s.rollId, moves: s.moves, ev: s.ev, rank: s.rank, out: s.out, deadline: s.moves ? null : s.since + ROLL_MS } : {};
  },
  reset(t) { t.s = {}; },
  _test: { moves, isExtra },
};
