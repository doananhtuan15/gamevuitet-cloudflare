'use strict';
const { shuffle, fail } = require('./common');
const TURN_MS = 30000;
// Bài Màu (luật kiểu UNO). lá: {id,c:0..3|4,v:'0'..'9'|'skip'|'rev'|'+2'|'wild'|'+4'}
function deck() {
  const d = []; let id = 0;
  for (let c = 0; c < 4; c++) for (const v of ['0', ...[...'123456789', 'skip', 'rev', '+2'].flatMap(x => [x, x])]) d.push({ id: id++, c, v });
  for (let i = 0; i < 4; i++) d.push({ id: id++, c: 4, v: 'wild' }, { id: id++, c: 4, v: '+4' });
  return shuffle(d);
}
function draw(t, pid, n) {
  const s = t.s; let got = null;
  for (let i = 0; i < n; i++) {
    if (!s.draw.length) { const top = s.pile.pop(); s.draw = shuffle(s.pile); s.pile = [top]; }
    got = s.draw.pop();
    if (!got) break;
    s.hands[pid].push(got);
  }
  s.said.delete(pid);
  return got;
}
const step = (t, from, k = 1) => t.seats[(((t.seats.indexOf(from) + k * t.s.dir) % t.seats.length) + t.seats.length) % t.seats.length];
function turnTo(t, p) { t.s.turn = p; t.s.drawn = null; t.s.since = Date.now(); }
const can = (t, pid, card) => {
  const s = t.s, top = s.pile[s.pile.length - 1];
  if (s.drawn != null && card.id !== s.drawn) return false;
  if (card.v === '+4') return !s.hands[pid].some(x => x.c === s.color);
  return card.c === 4 || card.c === s.color || card.v === top.v;
};
function play(t, pid, m, ctx) {
  const s = t.s, hand = s.hands[pid];
  const ids = Array.isArray(m.ids) ? m.ids : [m.id];
  if (!ids.length || new Set(ids).size !== ids.length) fail('Lá bài không hợp lệ');
  const cards = ids.map(id => hand.find(c => c.id === id));
  const first = cards[0];
  if (cards.some(c => !c) || !can(t, pid, first)) fail(first?.v === '+4' ? 'Chỉ đánh +4 khi không còn lá cùng màu' : 'Lá này không đánh được');
  // hạ cùng lúc: cùng số và cùng màu (hoặc chỉ cùng số nếu phòng bật)
  if (!cards.every(c => c.v === first.v && (t.config.anyColor || c.c === first.c))) fail('Chỉ hạ cùng lúc các lá giống nhau');
  const top = cards[cards.length - 1], n = cards.length, v = first.v;
  if (top.c === 4 && ![0, 1, 2, 3].includes(m.color)) fail('Hãy chọn màu');
  for (const c of cards) { hand.splice(hand.indexOf(c), 1); s.pile.push(c); }
  s.color = top.c === 4 ? m.color : top.c;
  s.lastCount = n;
  if (hand.length > 2) s.said.delete(pid);
  s.catchable = hand.length >= 1 && hand.length <= 2 && !s.said.has(pid) ? pid : null;
  if (!hand.length) {
    const points = c => c.c === 4 ? 50 : c.v.length > 1 ? 20 : Number(c.v);
    const lines = t.seats.filter(p => p !== pid).map(p => { ctx.pay(p, pid, t.config.stake); return `${ctx.name(p)}: còn ${s.hands[p].length} lá (${s.hands[p].reduce((a, c) => a + points(c), 0)} điểm)`; });
    return ctx.finish([pid], 'Hết bài!', lines.join('\n'));
  }
  let k = 1;
  const duo = t.seats.length === 2;
  if (v === 'rev') { if (n % 2) s.dir *= -1; if (duo) k = 2; }
  if (v === 'skip') k = duo ? 2 : n + 1;
  if (v === '+2' || v === '+4') {
    const victim = step(t, pid), total = Number(v.slice(1)) * n;
    draw(t, victim, total); ctx.log(`${ctx.name(victim)} phải rút ${total} lá`); k = 2;
  }
  turnTo(t, step(t, pid, k));
}
module.exports = {
  min: 2, max: 10,
  config: { stake: 1000, anyColor: false },
  init(t) { t.s = {}; },
  start(t) {
    const d = deck(), hands = {};
    t.seats.forEach(p => { hands[p] = d.splice(0, 7); });
    const first = d.findIndex(c => c.c < 4 && c.v.length === 1);
    const top = d.splice(first, 1)[0];
    t.s = { draw: d, pile: [top], color: top.c, hands, dir: 1, said: new Set(), catchable: null };
    turnTo(t, t.seats[0]);
  },
  act(t, pid, m, ctx) {
    const s = t.s;
    if (!s.hands[pid]) fail('Bạn đang xem, không ở trong ván');
    if (m.a === 'say') {
      if (s.hands[pid].length <= 2 || (s.turn === pid && s.hands[pid].length <= 4)) { s.said.add(pid); if (s.catchable === pid) s.catchable = null; ctx.log(`${ctx.name(pid)} hô "UNO!"`); }
      return;
    }
    if (m.a === 'catch') {
      const v = s.catchable;
      if (v && v !== pid) { draw(t, v, 2); s.catchable = null; ctx.log(`${ctx.name(pid)} bắt lỗi ${ctx.name(v)}: rút 2 lá`); }
      return;
    }
    if (s.turn !== pid) fail('Chưa đến lượt bạn');
    if (s.catchable && s.catchable !== pid) s.catchable = null;
    if (m.a === 'play') play(t, pid, m, ctx);
    else if (m.a === 'draw') {
      if (s.drawn != null) fail('Bạn đã rút rồi');
      const c = draw(t, pid, 1);
      if (c && can(t, pid, c)) { s.drawn = c.id; s.since = Date.now(); } else turnTo(t, step(t, pid));
    } else if (m.a === 'pass' && s.drawn != null) turnTo(t, step(t, pid));
  },
  // quá 30 giây: tự rút 1 lá / qua lượt
  next: t => t.s.since + TURN_MS,
  resume(t, now) { t.s.since = now; },
  tick(t, now, ctx) {
    const s = t.s;
    if (now - s.since < TURN_MS) return false;
    const p = s.turn;
    this.act(t, p, { a: s.drawn != null ? 'pass' : 'draw' }, ctx);
    return true;
  },
  view(t, pid) {
    const s = t.s;
    if (!s.hands) return {};
    const hand = s.hands[pid];
    return {
      hand: hand || null, playable: hand && s.turn === pid ? hand.filter(c => can(t, pid, c)).map(c => c.id) : [],
      counts: Object.fromEntries(Object.entries(s.hands).map(([k, v]) => [k, v.length])),
      top: s.pile[s.pile.length - 1], color: s.color, dir: s.dir, turn: s.turn, drawn: s.turn === pid && s.drawn != null,
      catchable: s.catchable, said: hand ? s.said.has(pid) : false, deadline: s.since + TURN_MS, total: TURN_MS, anyColor: t.config.anyColor, lastCount: s.lastCount || 1,
    };
  },
  reset(t) { t.s = {}; },
};
