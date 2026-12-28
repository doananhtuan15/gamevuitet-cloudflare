'use strict';
const { shuffle, fail } = require('./common');
// lá = rank*4 + suit; rank 0 = A ... 9 = 10, 10..12 = J Q K
function score(h) {
  let low = 0, aces = 0;
  for (const c of h) { const r = c >> 2; if (r === 0) aces++; low += Math.min(r + 1, 10); }
  let best = low;
  if (aces && h.length <= 3) {
    const bonus = h.length === 2 ? [10, 9] : [9];
    for (const b of bonus) if (low + b <= 21) { best = Math.max(best, low + b); }
  }
  return best;
}
// 4: xì bàng, 3: xì dách, 2: ngũ linh, 1: thường, 0: quắc
function rank(h) {
  const r = h.map(c => c >> 2);
  if (h.length === 2 && r[0] === 0 && r[1] === 0) return 4;
  if (h.length === 2 && r.includes(0) && r.some(x => x >= 9)) return 3;
  const s = score(h);
  if (h.length === 5 && s <= 21) return 2;
  return s <= 21 ? 1 : 0;
}
const text = h => ['Quắc', score(h) + ' điểm', 'Ngũ linh', 'Xì dách', 'Xì bàng'][rank(h)] + (rank(h) === 2 ? ` ${score(h)}` : '');

function compare(a, d) {
  const x = rank(a), y = rank(d);
  if (x !== y) return Math.sign(x - y);
  if (x === 1) return Math.sign(score(a) - score(d));
  if (x === 2) return Math.sign(score(d) - score(a));
  return 0;
}
function settle(t, ctx) {
  const s = t.s, dh = s.hands[s.dealer], winners = [], losers = [], lines = [`Nhà cái ${ctx.name(s.dealer)}: ${text(dh)}`];
  for (const p of s.order) {
    const r = compare(s.hands[p], dh);
    const mult = r > 0 && rank(s.hands[p]) === 4 || r < 0 && rank(dh) === 4 ? 2 : 1;
    const amt = t.config.stake * mult;
    if (r > 0) { ctx.pay(s.dealer, p, amt); winners.push(p); }
    else if (r < 0) { ctx.pay(p, s.dealer, amt); losers.push(p); }
    lines.push(`${ctx.name(p)}: ${text(s.hands[p])} → ${r > 0 ? 'thắng' : r < 0 ? 'thua' : 'hòa'}`);
  }
  if (losers.length > winners.length) winners.push(s.dealer); else if (winners.length > losers.length) losers.push(s.dealer);
  s.reveal = true;
  ctx.finish(winners, 'Lật bài!', lines.join('\n'), losers);
}
const TURN_MS = 30000;
function next(t, ctx) {
  const s = t.s;
  s.i++; s.since = Date.now();
  // người có xì dách / xì bàng không cần rút
  while (s.i < s.order.length && rank(s.hands[s.order[s.i]]) >= 3) s.i++;
  if (s.i === s.order.length && rank(s.hands[s.dealer]) >= 3) settle(t, ctx);
  if (s.i > s.order.length) settle(t, ctx);
}
const turnOf = s => s.i < s.order.length ? s.order[s.i] : s.dealer;
function hit(t, ctx) {
  const s = t.s, p = turnOf(s), h = s.hands[p];
  if (h.length >= 5 || score(h) >= 21) fail('Không rút thêm được');
  h.push(s.deck.pop()); s.since = Date.now();
}
function stay(t, ctx) {
  const s = t.s, p = turnOf(s), h = s.hands[p], need = p === s.dealer ? 15 : 16;
  if (score(h) < need && h.length < 5) fail(`Chưa đủ tuổi: cần ít nhất ${need} điểm, hãy rút thêm`);
  next(t, ctx);
}

module.exports = {
  min: 2, max: 10,
  config: { stake: 1000, dealer: '' },
  init(t) { t.s = {}; },
  start(t, ctx) {
    const dealer = t.seats.includes(t.config.dealer) ? t.config.dealer : t.seats[0];
    const i = t.seats.indexOf(dealer);
    const order = [...t.seats.slice(i + 1), ...t.seats.slice(0, i)];
    const deck = shuffle([...Array(52).keys()]), hands = {};
    t.seats.forEach(p => { hands[p] = [deck.pop(), deck.pop()]; });
    t.s = { deck, hands, dealer, order, i: -1, reveal: false, since: Date.now() };
    if (rank(hands[dealer]) >= 3) return settle(t, ctx);
    next(t, ctx);
  },
  act(t, pid, m, ctx) {
    if (turnOf(t.s) !== pid) fail('Chưa đến lượt bạn');
    if (m.a === 'hit') hit(t, ctx); else if (m.a === 'stay') stay(t, ctx);
  },
  // quá 30 giây: máy rút hộ cho đủ điểm rồi dằn
  next: t => t.s.reveal ? null : t.s.since + TURN_MS,
  resume(t, now) { t.s.since = now; },
  tick(t, now, ctx) {
    const s = t.s;
    if (s.reveal || now - s.since < TURN_MS) return false;
    const p = turnOf(s), h = s.hands[p];
    if (score(h) < (p === s.dealer ? 15 : 16) && h.length < 5) hit(t, ctx); else next(t, ctx);
    return true;
  },
  view(t, pid) {
    const s = t.s;
    if (!s.hands) return {};
    const hands = {};
    for (const p in s.hands) hands[p] = (s.reveal || p === pid) ? s.hands[p] : s.hands[p].map(() => -1);
    const mine = s.hands[pid];
    return { hands, dealer: s.dealer, order: s.order, i: s.i, turn: s.reveal ? null : turnOf(s), deadline: s.since + TURN_MS, total: TURN_MS, myText: mine ? text(mine) : '' };
  },
  reset(t) { t.s = {}; },
  _test: { score, rank, compare },
};
