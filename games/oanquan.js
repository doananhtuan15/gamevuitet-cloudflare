'use strict';
const { rnd, fail } = require('./common');
// ô 0 và 6 là ô quan; bên 0: ô 1..5, bên 1: ô 7..11
const SIDES = [[1, 2, 3, 4, 5], [7, 8, 9, 10, 11]];
const isQuan = i => i === 0 || i === 6;
const empty = (s, i) => !s.dan[i] && !s.quan[i];
const next = (i, d) => (i + d + 12) % 12;

function sow(s, side, from, d) {
  let hand = s.dan[from], i = from, guard = 0;
  const path = [from];
  s.dan[from] = 0;
  while (guard++ < 500) {
    while (hand) { i = next(i, d); s.dan[i]++; hand--; path.push(i); }
    let j = next(i, d);
    if (!empty(s, j)) {
      if (isQuan(j)) return path;
      hand = s.dan[j]; s.dan[j] = 0; i = j; path.push(j); continue;
    }
    // ô kế trống: ăn ô sau nó, ăn dây
    while (empty(s, j)) {
      const k = next(j, d);
      if (empty(s, k)) break;
      s.score[side] += s.dan[k] + s.quan[k] * 10;
      s.dan[k] = 0; s.quan[k] = 0;
      path.push(k);
      j = next(k, d);
    }
    return path;
  }
  return path;
}
function finishIfDone(t, ctx) {
  const s = t.s;
  if (!empty(s, 0) || !empty(s, 6)) return false;
  SIDES.forEach((cells, side) => cells.forEach(i => { s.score[side] += s.dan[i]; s.dan[i] = 0; }));
  end(t, ctx, 'Hết quan, tàn dân – thu quân!');
  return true;
}
function end(t, ctx, title) {
  const s = t.s, [a, b] = s.score;
  const lines = `${ctx.name(t.seats[0])}: ${a} điểm\n${ctx.name(t.seats[1])}: ${b} điểm`;
  if (a === b) return ctx.finish([], 'Hòa nhau!', lines, []);
  const w = a > b ? 0 : 1;
  ctx.pay(t.seats[1 - w], t.seats[w], t.config.stake);
  ctx.finish([t.seats[w]], title, lines);
}
function reseed(t, ctx) {
  const s = t.s, side = s.turn;
  if (SIDES[side].some(i => s.dan[i])) return;
  if (s.score[side] < 5) ctx.log(`${ctx.name(t.seats[side])} vay quân để rải`);
  s.score[side] -= 5;                     // điểm âm = nợ đối thủ
  if (s.score[side] < 0) { s.score[1 - side] += s.score[side]; s.score[side] = 0; }
  SIDES[side].forEach(i => { s.dan[i] = 1; });
  ctx.log(`${ctx.name(t.seats[side])} rải lại 5 quân`);
}
function move(t, ctx, cell, dir) {
  const s = t.s;
  if (!SIDES[s.turn].includes(cell) || !s.dan[cell] || (dir !== 1 && dir !== -1)) fail('Chọn một ô dân có quân bên phía bạn');
  s.path = sow(s, s.turn, cell, dir); s.moveId++;
  if (finishIfDone(t, ctx)) return;
  s.turn = 1 - s.turn; s.since = Date.now();
  reseed(t, ctx);
}
module.exports = {
  min: 2, max: 2,
  config: { stake: 1000 },
  init(t) { t.s = {}; },
  start(t) {
    const dan = Array(12).fill(5), quan = Array(12).fill(0);
    dan[0] = dan[6] = 0; quan[0] = quan[6] = 1;
    t.s = { dan, quan, score: [0, 0], turn: rnd(2), path: [], moveId: 0, since: Date.now() };
  },
  act(t, pid, m, ctx) {
    if (t.seats[t.s.turn] !== pid) fail('Chưa đến lượt bạn');
    if (m.a === 'sow') move(t, ctx, m.cell, m.dir);
  },
  skip(t, ctx) {
    const s = t.s;
    if (ctx.online(t.seats[s.turn]) || Date.now() - s.since < 30000) fail('Chỉ đi hộ khi người đó mất kết nối trên 30 giây');
    move(t, ctx, SIDES[s.turn].find(i => s.dan[i]), 1);
  },
  view(t) { const s = t.s; return s.dan ? { dan: s.dan, quan: s.quan, score: s.score, turn: s.turn, path: s.path, moveId: s.moveId } : {}; },
  reset(t) { t.s = {}; },
  _test: { sow },
};
