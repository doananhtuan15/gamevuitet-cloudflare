'use strict';
// Phòng: xoá người vắng, rời giữa ván, đặt lại vàng
const assert = require('assert');
const core = require('../lib/room');
const on = new Set(); let err;
const io = { online: p => on.has(p), send: (p, o) => { if (o.type === 'error') err = o.msg; }, drop() {} };
const join = (r, name) => { const p = core.join(r, { type: 'join', name }, io).pid; on.add(p); return p; };
const msg = (r, p, m) => { err = null; core.message(r, p, m, io); return err; };
const off = (r, p) => { on.delete(p); core.disconnect(r, p, io); };
const room = () => { on.clear(); const r = core.createRoom('111111'); return [r, join(r, 'Chu'), join(r, 'An')]; };
const coins = (r, p) => r.players.get(p).coins;
let [r, h, a] = room();
assert.strictEqual(coins(r, a), 1000000);
// người vắng giữ ghế: chủ phòng xoá được, vào lại nhận đúng số vàng (kể cả âm)
for (const p of [h, a]) msg(r, p, { type: 'sit', game: 'tienlen' });
r.players.get(a).coins = -5000;
assert.ok(msg(r, h, { type: 'kick', id: a }));                    // đang trực tuyến thì không xoá
off(r, a);
assert.throws(() => join(r, 'An'), /nhờ chủ phòng/);
assert.strictEqual(msg(r, h, { type: 'kick', id: a }), null);
assert.deepStrictEqual(r.tables.tienlen.seats, [h]);
assert.strictEqual(coins(r, join(r, 'an')), -5000);
// rời giữa ván: xoá sau khi ván kết thúc
[r, h, a] = room();
for (const p of [h, a]) msg(r, p, { type: 'sit', game: 'mau' });
msg(r, a, { type: 'ready', game: 'mau' }); msg(r, h, { type: 'start', game: 'mau' });
msg(r, a, { type: 'leave' }); off(r, a);
assert.ok(r.players.has(a));
msg(r, h, { type: 'cancel', game: 'mau' });
assert.ok(!r.players.has(a));
assert.deepStrictEqual(r.tables.mau.seats, [h]);
// rời khi đang đặt bầu cua: được hoàn tiền đặt
[r, h, a] = room();
msg(r, a, { type: 'act', game: 'baucua', a: 'bet', face: 0, amt: 5000 });
msg(r, a, { type: 'leave' }); off(r, a);
assert.strictEqual(coins(r, join(r, 'An')), 1000000);
// đặt lại vàng không tạo thêm tiền
[r, h, a] = room();
msg(r, a, { type: 'act', game: 'baucua', a: 'bet', face: 0, amt: 20000 });
msg(r, h, { type: 'resetCoins' }); msg(r, a, { type: 'act', game: 'baucua', a: 'undo' });
assert.strictEqual(coins(r, a), 1000000);
// phòng lưu từ bản cũ được bù vốn một lần
[r, h, a] = room(); delete r.v; delete r.away; r.players.get(a).coins = 90000;
msg(r, h, { type: 'watch', game: 'loto' }); msg(r, h, { type: 'watch', game: 'loto' });
assert.strictEqual(coins(r, a), 990000);
console.log('Phòng: đạt tất cả kiểm tra');
