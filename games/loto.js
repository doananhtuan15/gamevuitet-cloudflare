'use strict';
const { rnd, shuffle, fail } = require('./common');
const range = c => c === 0 ? [1, 9] : c === 8 ? [80, 90] : [c * 10, c * 10 + 9];

// Một cặp vé chia nhau đủ 90 số; mỗi vé 9 hàng x 9 cột, mỗi hàng đúng 5 số.
function makePair() {
  const counts = [[4, 5, 5, 5, 5, 5, 5, 5, 6], [5, 5, 5, 5, 5, 5, 5, 5, 5]];
  const nums = [];
  for (let c = 0; c < 9; c++) { const [a, b] = range(c), l = []; for (let n = a; n <= b; n++) l.push(n); nums.push(shuffle(l)); }
  return counts.map((cnt, k) => {
    const rows = Array.from({ length: 9 }, () => Array(9).fill(0));
    const left = Array(9).fill(5);
    const order = shuffle([...Array(9).keys()]).sort((a, b) => cnt[b] - cnt[a]);
    const where = [];
    for (const c of order) {
      where[c] = shuffle([...Array(9).keys()]).sort((a, b) => left[b] - left[a]).slice(0, cnt[c]).sort((a, b) => a - b);
      for (const r of where[c]) left[r]--;
    }
    for (let c = 0; c < 9; c++) {
      const mine = k === 0 ? nums[c].slice(0, cnt[c]) : nums[c].slice(counts[0][c]);
      for (let block = 0; block < 3; block++) {
        const rs = where[c].filter(r => Math.floor(r / 3) === block);
        mine.splice(0, rs.length).sort((a, b) => a - b).forEach((n, i) => { rows[rs[i]][c] = n; });
      }
    }
    return rows;
  });
}

function reset(t) { t.s.called = []; t.s.bag = []; t.s.next = 0; }
const call = (t, ctx) => {
  const n = t.s.bag.pop();
  if (!n) return;
  t.s.called.push(n);
  check(t, ctx);
  if (t.phase === 'playing' && !t.s.bag.length) ctx.finish([], 'Hết số', 'Không ai kinh');
};
function check(t, ctx) {
  const got = new Set(t.s.called), winners = [], detail = [];
  for (const pid of t.seats) {
    for (const id of t.s.picks[pid] || []) {
      const row = t.s.tickets[id].find(r => r.every(n => !n || got.has(n)));
      if (row) {
        if (!winners.includes(pid)) winners.push(pid);
        detail.push(`${ctx.name(pid)} – vé ${label(id)}: ${row.filter(Boolean).join(', ')}`);
      }
    }
  }
  if (!winners.length) return;
  const share = Math.floor(t.s.pot / winners.length);
  winners.forEach(w => ctx.pay(null, w, share));
  t.s.winRows = detail;
  ctx.finish(winners, 'KINH RỒI!', detail.join('\n') + (share ? `\nMỗi người thắng nhận ${share.toLocaleString('vi-VN')} thỏi vàng` : ''));
}
const label = id => `${Math.floor(id / 2) + 1}${id % 2 ? 'B' : 'A'}`;

module.exports = {
  min: 1, max: 20,
  config: { stake: 1000, mode: 'auto', caller: '', seconds: 5 },
  liveConfig: ['mode', 'caller', 'seconds'],
  anyPhase: ['pick'],
  init(t) { t.s = { tickets: Array.from({ length: 40 }, makePair).flat(), picks: {}, called: [], bag: [], pot: 0 }; },
  tickets: t => t.s.tickets,
  reset,
  onStand(t, pid) { delete t.s.picks[pid]; },
  act(t, pid, m, ctx) {
    if (m.a === 'pick') {
      if (t.phase === 'playing') fail('Ván đang gọi số, chọn vé ở ván sau nhé');
      const id = m.id;
      if (!Number.isInteger(id) || id < 0 || id >= 80) return;
      const mine = t.s.picks[pid] || [];
      if (mine.includes(id)) mine.splice(mine.indexOf(id), 1);
      else {
        if (Object.entries(t.s.picks).some(([o, l]) => o !== pid && l.includes(id))) fail('Vé này đã có người chọn');
        if (mine.length >= 2) fail('Mỗi người tối đa 2 vé. Bấm lại vé đang giữ để bỏ.');
        mine.push(id);
      }
      t.ready.delete(pid);
      if (mine.length) { t.s.picks[pid] = mine; if (!t.seats.includes(pid)) t.seats.push(pid); }
      else { delete t.s.picks[pid]; const i = t.seats.indexOf(pid); if (i >= 0) t.seats.splice(i, 1); }
      t.s.called = [];
    } else if (m.a === 'call') {
      const caller = t.config.mode === 'delegate' && t.config.caller ? t.config.caller : ctx.host;
      if (t.config.mode === 'auto') fail('Máy đang tự gọi số');
      if (pid !== caller && pid !== ctx.host) fail('Bạn không phải người gọi số');
      call(t, ctx);
    }
  },
  start(t, ctx) {
    if (t.seats.some(p => !t.s.picks[p]?.length)) fail('Có người chưa chọn vé');
    const cost = p => t.config.stake * t.s.picks[p].length;
    const poor = t.seats.find(p => ctx.coins(p) < cost(p));
    if (poor) fail(`${ctx.name(poor)} không đủ thỏi vàng`);
    t.s.pot = 0;
    for (const p of t.seats) { ctx.pay(p, null, cost(p)); t.s.pot += cost(p); }
    t.s.called = [];
    t.s.bag = shuffle(Array.from({ length: 90 }, (_, i) => i + 1));
    t.s.next = Date.now() + 3000;
  },
  tick(t, now, ctx) {
    if (t.config.mode !== 'auto' || now < t.s.next) return false;
    t.s.next = now + t.config.seconds * 1000;
    call(t, ctx);
    return true;
  },
  next: t => t.config.mode === 'auto' ? t.s.next : null,
  resume(t, now) { t.s.next = now + 3000; },
  view(t) { return { picks: t.s.picks, called: t.s.called, pot: t.s.pot }; },
};
