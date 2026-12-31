'use strict';
// Web Crypto: chạy được cả trên Node lẫn Cloudflare Workers
const buf = new Uint32Array(1);
const rnd = n => { // số ngẫu nhiên đều trong [0, n)
  const max = Math.floor(0x100000000 / n) * n;
  do globalThis.crypto.getRandomValues(buf); while (buf[0] >= max);
  return buf[0] % n;
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const die = () => 1 + rnd(6);
const fail = m => { throw new Error(m); };
module.exports = { rnd, shuffle, die, fail, START_COINS: 1000000, STEP: 1000 };
