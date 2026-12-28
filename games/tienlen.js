'use strict';
const { shuffle, fail } = require('./common');
const { classify, beats } = require('../public/tlrules');
const R = c => c >> 2;
const sortH = h => h.sort((a, b) => a - b);
const TURN_MS = 20000;

// hệ số phạt (nhân với mức cược)
const PEN = { heoDen: 1, heoDo: 2, doiThong3: 3, tuQuy: 4, doiThong4: 6, cong: 3 };
const mult = t => ({ off: 0, std: 1, x2: 2 })[t.config.penalty] ?? 1;
const heoValue = c => (c & 3) < 2 ? PEN.heoDen : PEN.heoDo;
function bombValue(cards, combo) {
  if (R(combo.top) === 12) return cards.reduce((s, c) => s + heoValue(c), 0);
  if (combo.type === 'quad') return PEN.tuQuy;
  return combo.len >= 4 ? PEN.doiThong4 : PEN.doiThong3;
}
// bài "thối" còn trên tay
function rotten(hand) {
  const cnt = Array(13).fill(0); hand.forEach(c => cnt[R(c)]++);
  let value = 0; const names = [];
  const heo = hand.filter(c => R(c) === 12);
  if (heo.length) { value += heo.reduce((s, c) => s + heoValue(c), 0); names.push(`${heo.length} heo`); }
  let run = 0;
  for (let r = 0; r <= 12; r++) {
    if (r < 12 && cnt[r] === 4) { value += PEN.tuQuy; names.push('tứ quý'); }
    if (r < 12 && (cnt[r] === 2 || cnt[r] === 3)) run++;
    else {
      if (run >= 3) { value += run >= 4 ? PEN.doiThong4 : PEN.doiThong3; names.push(`${run} đôi thông`); }
      run = 0;
    }
  }
  return { value, names };
}
function instant(h) {
  const cnt = Array(13).fill(0);
  h.forEach(c => cnt[R(c)]++);
  if (cnt.slice(0, 12).every(x => x)) return 'Sảnh rồng';
  if (cnt[12] === 4) return 'Tứ quý heo';
  if (cnt.reduce((s, x) => s + Math.floor(x / 2), 0) >= 6) return '6 đôi';
  let run = 0;
  for (let r = 0; r < 12; r++) { run = cnt[r] >= 2 ? run + 1 : 0; if (run >= 5) return '5 đôi thông'; }
  return null;
}
const active = (t, p) => t.s.hands[p].length > 0 && !t.s.frozen.includes(p);
function nextFrom(t, pid, filter) {
  const i = t.seats.indexOf(pid);
  for (let k = 1; k <= t.seats.length; k++) { const p = t.seats[(i + k) % t.seats.length]; if (filter(p)) return p; }
  return null;
}
const arm = t => { t.s.since = Date.now(); t.s.deadline = t.s.since + TURN_MS; };
function advance(t, from) {
  const s = t.s;
  const next = nextFrom(t, from, p => active(t, p) && !s.passed.includes(p));
  if (!s.last || (next && next !== s.last.by)) s.turn = next;
  else {
    s.turn = active(t, s.last.by) ? s.last.by : nextFrom(t, s.last.by, p => active(t, p));
    s.last = null; s.passed = []; s.chain = 0;
  }
  arm(t);
}
function finish(t, ctx, order, white) {
  const s = t.s, stake = t.config.stake, k = stake * mult(t), n = order.length, win = order[0];
  const money = v => v.toLocaleString('vi-VN');
  const notes = [];
  if (white) order.slice(1).forEach(p => ctx.pay(p, win, stake * 3));
  else {
    if (t.config.endAtFirst) order.slice(1).forEach(p => ctx.pay(p, win, stake));
    else {
      ctx.pay(order[n - 1], win, stake * (n === 2 ? 1 : 2));
      if (n === 4) ctx.pay(order[2], order[1], stake);
    }
    for (const p of order.slice(1)) {
      if (s.frozen.includes(p)) { ctx.pay(p, win, k * PEN.cong); notes.push(`🥶 ${ctx.name(p)} bị cóng${k ? ': -' + money(k * PEN.cong) : ''}`); }
      const r = rotten(s.hands[p]);
      if (r.value) { ctx.pay(p, win, k * r.value); notes.push(`💩 ${ctx.name(p)} thối ${r.names.join(', ')}${k ? ': -' + money(k * r.value) : ''}`); }
    }
  }
  s.prevWinner = win;
  ctx.finish([win], white ? `Tới trắng: ${white}` : 'Tới nhất!', [...order.map((p, i) => `Hạng ${i + 1}: ${ctx.name(p)}`), ...notes].join('\n'), null, order.map(p => ({ name: ctx.name(p) })));
}
function play(t, pid, cards, ctx) {
  const s = t.s, hand = s.hands[pid];
  if (!Array.isArray(cards) || new Set(cards).size !== cards.length || !cards.every(c => hand.includes(c))) fail('Bài không hợp lệ');
  const combo = classify(cards);
  if (!combo) fail('Không phải bộ bài hợp lệ');
  if (s.mustInclude != null && !cards.includes(s.mustInclude)) fail('Lượt đầu phải đánh kèm lá nhỏ nhất (3♠ nếu có)');
  let chop = false;
  if (s.last) {
    const how = beats(combo, s.last.combo);
    if (!how) fail('Không chặn được bài trên bàn');
    chop = how === 2;
  }
  if (chop) {
    // chặt chồng: người bị chặt sau cùng đền cả chuỗi
    s.chain += bombValue(s.last.cards, s.last.combo);
    const amt = t.config.stake * mult(t) * s.chain;
    ctx.pay(s.last.by, pid, amt);
    ctx.log(`✂️ ${ctx.name(pid)} chặt ${ctx.name(s.last.by)}${amt ? ` (+${amt.toLocaleString('vi-VN')})` : ''}!`);
  } else s.chain = 0;
  s.mustInclude = null;
  s.hands[pid] = hand.filter(c => !cards.includes(c));
  s.passed = s.passed.filter(p => p !== pid);
  s.last = { by: pid, cards: sortH(cards.slice()), combo, n: ++s.seq, chop };
  if (!s.hands[pid].length) {
    s.order.push(pid);
    ctx.log(`${ctx.name(pid)} hết bài – hạng ${s.order.length}`);
    if (s.order.length === 1) s.frozen = t.seats.filter(p => s.hands[p].length === 13);
    const left = t.seats.filter(p => active(t, p));
    if (t.config.endAtFirst || left.length <= 1) {
      left.sort((a, b) => s.hands[a].length - s.hands[b].length);
      return finish(t, ctx, [...s.order, ...left, ...s.frozen]);
    }
  }
  advance(t, pid);
}
function pass(t, pid) {
  if (!t.s.last) fail('Bạn đang cầm cái, phải đánh bài');
  t.s.passed.push(pid);
  advance(t, pid);
}

module.exports = {
  min: 2, max: 4,
  config: { stake: 1000, penalty: 'std', freeChop: false, endAtFirst: false, white: true },
  init(t) { t.s = {}; },
  start(t, ctx) {
    const deck = shuffle([...Array(52).keys()]), hands = {};
    t.seats.forEach(p => { hands[p] = sortH(deck.splice(0, 13)); });
    const prev = t.seats.includes(t.s.prevWinner) ? t.s.prevWinner : null;
    let turn = prev, must = null;
    if (!turn) { must = Math.min(...t.seats.flatMap(p => hands[p])); turn = t.seats.find(p => hands[p].includes(must)); }
    t.s = { hands, turn, mustInclude: must, last: null, passed: [], order: [], frozen: [], chain: 0, prevWinner: prev, seq: 0 };
    arm(t);
    const w = t.config.white && t.seats.find(p => instant(hands[p]));
    if (w) finish(t, ctx, [w, ...t.seats.filter(p => p !== w)], instant(hands[w]));
  },
  act(t, pid, m, ctx) {
    const s = t.s;
    if (s.turn !== pid) {
      // tuỳ chọn: đôi thông được chặt heo dù đã bỏ lượt
      const c = m.a === 'play' && Array.isArray(m.cards) ? classify(m.cards) : null;
      const ok = t.config.freeChop && c?.type === 'pairs' && s.last && s.last.by !== pid && s.passed.includes(pid) && beats(c, s.last.combo) === 2;
      if (!ok) fail('Chưa đến lượt bạn');
    }
    if (m.a === 'play') play(t, pid, m.cards, ctx);
    else if (m.a === 'pass') pass(t, pid);
  },
  // hết 20 giây: coi như bỏ lượt (đang cầm cái thì cái chuyển sang người kế)
  next: t => t.s.deadline,
  resume(t) { arm(t); },
  tick(t, now, ctx) {
    const s = t.s, p = s.turn;
    if (now < s.deadline) return false;
    ctx.log(`${ctx.name(p)} hết giờ – bỏ lượt`);
    if (s.last) pass(t, p);
    else { s.mustInclude = null; s.passed = []; s.turn = nextFrom(t, p, x => active(t, x)); arm(t); }
    return true;
  },
  view(t, pid) {
    const s = t.s;
    if (!s.hands) return {};
    return {
      hand: s.hands[pid] || null, counts: Object.fromEntries(Object.entries(s.hands).map(([k, v]) => [k, v.length])),
      turn: s.turn, passed: s.passed, order: s.order, frozen: s.frozen, deadline: s.deadline, total: TURN_MS,
      last: s.last && { by: s.last.by, cards: s.last.cards, n: s.last.n, chop: s.last.chop },
      mustInclude: s.turn === pid ? s.mustInclude : null,
    };
  },
  reset(t) { t.s = { prevWinner: t.s.prevWinner }; },
  _test: { classify, beats, rotten, instant },
};
