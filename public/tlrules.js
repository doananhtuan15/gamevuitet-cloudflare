'use strict';
/* Luật Tiến lên miền Nam – dùng chung cho máy chủ và trình duyệt. lá = rank*4 + chất; rank 0..12 = 3..A,2 ; chất 0..3 = ♠♣♦♥ */
(function () {
  const R = c => c >> 2;
  function classify(cards) {
    const c = cards.slice().sort((a, b) => a - b), n = c.length, r = c.map(R), top = c[n - 1];
    if (!n) return null;
    if (r.every(x => x === r[0]) && n <= 4) return { type: ['', 'single', 'pair', 'triple', 'quad'][n], len: n, top };
    if (n >= 3 && r[n - 1] < 12 && r.every((x, i) => !i || x === r[i - 1] + 1)) return { type: 'straight', len: n, top };
    if (n >= 6 && n % 2 === 0 && r[n - 1] < 12 && r.every((x, i) => i % 2 ? x === r[i - 1] : !i || x === r[i - 2] + 1)) return { type: 'pairs', len: n / 2, top };
    return null;
  }
  // 0: không chặn được, 1: chặn thường, 2: chặt
  function beats(a, b) {
    if (a.type === b.type && a.len === b.len && a.top > b.top) return (a.type === 'quad' || a.type === 'pairs') ? 2 : 1;
    const two = R(b.top) === 12, p3 = x => x.type === 'pairs' && x.len === 3, p4 = x => x.type === 'pairs' && x.len >= 4;
    if (two && b.type === 'single' && (p3(a) || a.type === 'quad' || p4(a))) return 2;
    if (two && b.type === 'pair' && (a.type === 'quad' || p4(a))) return 2;
    if (p3(b) && (a.type === 'quad' || p4(a))) return 2;
    if (b.type === 'quad' && p4(a)) return 2;
    return 0;
  }
  const combos = (arr, k) => k === 0 ? [[]] : arr.flatMap((x, i) => combos(arr.slice(i + 1), k - 1).map(t => [x, ...t]));
  const byRank = hand => { const g = Array.from({ length: 13 }, () => []); for (const c of hand.slice().sort((a, b) => a - b)) g[R(c)].push(c); return g; };
  // mọi nước đánh được (dùng cho nút Gợi ý)
  function findPlays(hand, last) {
    const g = byRank(hand), out = [];
    for (const set of g) for (let k = 1; k <= set.length; k++) out.push(...combos(set, k));
    for (const need of [1, 2]) for (let s = 0; s < 12; s++) {
      for (let e = s; e < 12 && g[e].length >= need; e++) {
        if (e - s + 1 < 3) continue;
        const base = g.slice(s, e).flatMap(x => x.slice(0, need));
        for (const top of combos(g[e], need)) out.push([...base, ...top]);
      }
    }
    const list = out.map(cards => ({ cards, c: classify(cards) })).filter(x => x.c && (!last || beats(x.c, last)));
    const bomb = x => last ? beats(x.c, last) === 2 : x.c.type === 'quad' || x.c.type === 'pairs';
    list.sort(last
      ? (a, b) => bomb(a) - bomb(b) || a.c.top - b.c.top
      : (a, b) => Math.min(...a.cards) - Math.min(...b.cards) || b.cards.length - a.cards.length || a.c.top - b.c.top);
    return list.map(x => x.cards);
  }
  // các kiểu xếp bài
  function arrange(hand, mode) {
    const h = hand.slice().sort((a, b) => a - b);
    if (mode === 'suit') return h.sort((a, b) => (a & 3) - (b & 3) || a - b);
    if (mode === 'group') { const g = byRank(h); return [1, 2, 3, 4].flatMap(k => g.filter(x => x.length === k).flat()); }
    if (mode === 'straight') {
      let left = h; const runs = [];
      for (;;) {
        const g = byRank(left); let best = [], cur = [];
        for (let r = 0; r < 12; r++) { cur = g[r].length ? [...cur, g[r][0]] : []; if (cur.length > best.length) best = cur.slice(); }
        if (best.length < 3) break;
        runs.push(best); left = left.filter(c => !best.includes(c));
      }
      const g = byRank(left);
      return [...[1, 2, 3, 4].flatMap(k => g.filter(x => x.length === k).flat()), ...runs.flat()];
    }
    return h;
  }
  function describe(cards) {
    const x = classify(cards);
    if (!x) return null;
    const N = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'], v = N[R(x.top)];
    return { single: 'Lá ' + v, pair: 'Đôi ' + v, triple: 'Sám ' + v, quad: 'Tứ quý ' + v, straight: `Sảnh ${x.len} lá tới ${v}`, pairs: `${x.len} đôi thông tới ${v}` }[x.type];
  }
  const api = { classify, beats, findPlays, arrange, describe };
  if (typeof module !== 'undefined') module.exports = api; else window.TL_RULES = api;
})();
