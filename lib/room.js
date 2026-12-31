'use strict';
// Lõi phòng chơi, dùng chung cho Cloudflare (worker/index.js) và Node (server.js).
// Nơi chạy cung cấp io = { online(pid), send(pid, obj), drop(pid) }.
const { rnd, START_COINS, STEP } = require('../games/common');
const GAMES = {
  loto: require('../games/loto'), cangua: require('../games/cangua'), tienlen: require('../games/tienlen'),
  xidach: require('../games/xidach'), baucua: require('../games/baucua'), mau: require('../games/mau'),
  oanquan: require('../games/oanquan'),
};
const MAX_PLAYERS = 20;
const CARD_GAMES = ['tienlen', 'xidach', 'mau'];
const EMOTES = ['😂', '👏', '🎉', '😱', '😭', '😡', '🧧', '❤️'];
const HOST_AWAY_MS = 60000;
const EXPIRE_MS = 14 * 86400e3; // phòng không ai vào 14 ngày thì xoá

function newTable(id) {
  const g = GAMES[id];
  const t = { id, seats: [], ready: new Set(), phase: 'lobby', result: null, deltas: {}, config: { ...g.config }, s: {}, log: [] };
  if (g.init) g.init(t);
  return t;
}
function createRoom(code) {
  const room = { code, v: 2, away: new Map(), host: null, players: new Map(), tables: {}, chat: [], lixiAt: 0, active: Date.now() };
  for (const id in GAMES) room.tables[id] = newTable(id);
  return room;
}
const newCode = () => String(100000 + rnd(900000));

// phòng lưu từ bản cũ (vốn 100.000 lá) được bù lên mức vốn mới
function upgrade(room) {
  if (room.v === 2) return;
  for (const p of room.players.values()) p.coins += START_COINS - 100000;
  room.away = new Map();
  room.v = 2;
}

const inPlay = (room, pid) => Object.values(room.tables).some(t => t.phase === 'playing' && t.seats.includes(pid));

// Xoá người khỏi phòng nhưng nhớ số vàng theo tên, vào lại đúng tên thì nhận lại
function remove(room, pid, io) {
  const p = room.players.get(pid);
  const bc = room.tables.baucua;
  const bet = bc.s.bets?.[pid];
  if (bet) { p.coins += bet.reduce((a, b) => a + b, 0); delete bc.deltas[pid]; delete bc.s.undo?.[pid]; }
  for (const t of Object.values(room.tables)) { stand(t, pid); GAMES[t.id].onStand?.(t, pid); }
  room.away.set(p.name.toLowerCase(), { coins: p.coins, stats: p.stats });
  room.players.delete(pid);
  if (room.host === pid) {
    const ids = [...room.players.keys()].filter(id => !room.players.get(id).left);
    room.host = ids.find(io.online) || ids[0] || null;
  }
}
// ai đã bấm rời phòng giữa ván thì được xoá khi ván của họ kết thúc
function sweep(room, io) {
  for (const [pid, p] of [...room.players]) if (p.left && !inPlay(room, pid)) remove(room, pid, io);
}

function context(room, t, io) {
  const P = id => room.players.get(id);
  const move = (from, to, amt) => {
    if (!amt) return;
    for (const [id, v] of [[from, -amt], [to, amt]]) {
      if (id && P(id)) { P(id).coins += v; t.deltas[id] = (t.deltas[id] || 0) + v; }
    }
  };
  return {
    pay: move,                                  // from/to = null => ngân hàng
    coins: id => P(id)?.coins ?? 0,
    name: id => P(id)?.name ?? '?',
    online: id => io.online(id),
    host: room.host,
    anyWatching: () => [...room.players.keys()].some(io.online),
    log: msg => { t.log.push(msg); if (t.log.length > 40) t.log.shift(); },
    finish(winners, title, detail, losers, podium) {
      t.phase = 'ended';
      t.ready.clear();
      if (CARD_GAMES.includes(t.id)) for (const i of winners) if (P(i)) P(i).stats.cardWins++;
      t.result = { id: globalThis.crypto.randomUUID(), winners, losers: losers || t.seats.filter(i => i && !winners.includes(i)), title, detail: detail || '', names: winners.map(i => this.name(i)), podium: podium || null };
      t.deltas = {};
    },
  };
}

function sit(t, pid, seat) {
  const g = GAMES[t.id];
  if (t.phase === 'playing') throw new Error('Ván đang diễn ra, chờ ván sau nhé');
  if (g.namedSeats) {
    if (!Number.isInteger(seat) || seat < 0 || seat >= g.max) throw new Error('Hãy chọn một ghế');
    if (t.seats[seat] && t.seats[seat] !== pid) throw new Error('Ghế đã có người');
    const old = t.seats.indexOf(pid);
    if (old >= 0) t.seats[old] = null;
    t.seats[seat] = pid;
  } else if (!t.seats.includes(pid)) {
    if (t.seats.length >= g.max) throw new Error('Bàn đã đủ người');
    t.seats.push(pid);
  }
}
function stand(t, pid) {
  const i = t.seats.indexOf(pid);
  if (i < 0) return;
  if (GAMES[t.id].namedSeats) t.seats[i] = null; else t.seats.splice(i, 1);
  t.ready.delete(pid);
}
const seated = t => t.seats.filter(Boolean);

function cancel(room, t) {
  for (const id in t.deltas) if (room.players.has(id)) room.players.get(id).coins -= t.deltas[id];
  t.deltas = {};
  t.phase = 'lobby';
  t.ready.clear();
  t.result = null;
  const g = GAMES[t.id];
  if (g.reset) g.reset(t);
}

function handle(room, pid, m, io) {
  const me = room.players.get(pid);
  const isHost = room.host === pid;
  const needHost = () => { if (!isHost) throw new Error('Chỉ chủ phòng làm được việc này'); };

  if (m.type === 'watch') { me.watch = GAMES[m.game] && Object.hasOwn(GAMES, m.game) ? m.game : null; return; }
  if (m.type === 'chat') {
    const text = String(m.text || '').trim().slice(0, 120);
    if (text) say(room, me.name, text);
    return;
  }
  if (m.type === 'emote') {
    if (!EMOTES.includes(m.e) || Date.now() - (me.emoteAt || 0) < 800) return;
    me.emoteAt = Date.now();
    for (const id of room.players.keys()) io.send(id, { type: 'emote', e: m.e, name: me.name });
    return;
  }
  if (m.type === 'lixi') {
    needHost();
    if (Date.now() - (room.lixiAt || 0) < 60000) throw new Error('Mỗi phút chỉ phát lì xì một lần');
    room.lixiAt = Date.now();
    const all = [];
    for (const [id, p] of room.players) {
      const amt = (1 + rnd(20)) * STEP;
      p.coins += amt; p.stats.lixi += amt;
      all.push({ id, name: p.name, amt });
    }
    all.sort((a, b) => b.amt - a.amt);
    for (const x of all) io.send(x.id, { type: 'lixi', amt: x.amt, all });
    say(room, '🧧 Lì xì', all.map(x => `${x.name} +${x.amt.toLocaleString('vi-VN')}`).join(' · '));
    return;
  }
  if (m.type === 'resetCoins') {
    needHost();
    if (Object.values(room.tables).some(t => t.phase === 'playing')) throw new Error('Đang có ván, chờ xong hoặc huỷ ván rồi mới đặt lại');
    // xoá luôn tiền đang đặt để không thể "hoàn tác" lấy thêm
    const bc = room.tables.baucua;
    bc.s.bets = {}; bc.s.undo = {};
    for (const t of Object.values(room.tables)) t.deltas = {};
    for (const p of room.players.values()) { p.coins = START_COINS; p.stats = { cardWins: 0, lixi: 0 }; }
    room.away.clear();
    return;
  }
  if (m.type === 'kick') {
    needHost();
    if (!room.players.has(m.id)) return;
    if (io.online(m.id)) throw new Error('Chỉ xoá được người đang vắng');
    if (inPlay(room, m.id)) throw new Error('Người này đang trong ván, chờ ván xong nhé');
    remove(room, m.id, io);
    return;
  }

  if (typeof m.game !== 'string' || !Object.hasOwn(GAMES, m.game)) throw new Error('Trò chơi không tồn tại');
  const g = GAMES[m.game];
  const t = room.tables[m.game];
  const ctx = context(room, t, io);

  switch (m.type) {
    case 'sit': sit(t, pid, m.seat); break;
    case 'stand':
      if (t.phase === 'playing') throw new Error('Đang trong ván, chưa rời ghế được');
      stand(t, pid); if (g.onStand) g.onStand(t, pid); break;
    case 'ready':
      if (t.phase === 'playing') return;
      if (!t.seats.includes(pid)) throw new Error('Bạn chưa vào bàn');
      t.ready.has(pid) ? t.ready.delete(pid) : t.ready.add(pid);
      break;
    case 'config':
      needHost();
      if (t.phase === 'playing' && !g.liveConfig?.includes(m.key)) throw new Error('Không đổi được khi đang chơi');
      if (!Object.hasOwn(t.config, m.key)) return;
      if (m.key === 'stake') {
        const v = Math.round(Number(m.value) / STEP) * STEP;
        t.config.stake = Number.isFinite(v) ? Math.min(100000, Math.max(0, v)) : STEP;
      } else if (typeof t.config[m.key] === 'boolean') t.config[m.key] = !!m.value;
      else if (typeof t.config[m.key] === 'number') t.config[m.key] = Math.min(20, Math.max(2, Number(m.value) || 5));
      else t.config[m.key] = String(m.value).slice(0, 40);
      break;
    case 'start':
      needHost();
      start(t, pid, ctx);
      break;
    case 'again': { // "Chơi ván nữa": mọi người trong bàn bấm đủ thì tự bắt đầu
      if (t.phase !== 'ended' || !t.seats.includes(pid)) return;
      t.ready.add(pid);
      const list = seated(t);
      if (list.length >= g.min && list.every(id => t.ready.has(id))) start(t, pid, ctx);
      break;
    }
    case 'cancel':
      needHost();
      if (t.phase !== 'playing') return;
      cancel(room, t); break;
    case 'skip':
      needHost();
      if (t.phase !== 'playing' || !g.skip) return;
      g.skip(t, ctx); break;
    case 'act':
      if (t.phase !== 'playing' && !g.anyPhase?.includes(m.a)) throw new Error('Ván chưa bắt đầu');
      g.act(t, pid, m, ctx); break;
  }
}

function snapshot(room, pid, io) {
  const me = room.players.get(pid);
  const players = [...room.players].map(([id, p]) => ({ id, name: p.name, coins: p.coins, online: io.online(id), cardWins: p.stats.cardWins, lixi: p.stats.lixi }));
  const summary = {};
  for (const id in room.tables) {
    const t = room.tables[id];
    summary[id] = { phase: t.phase, n: seated(t).length, max: GAMES[id].max, mine: t.seats.includes(pid) };
  }
  let table = null;
  if (me.watch) {
    const t = room.tables[me.watch];
    const g = GAMES[me.watch];
    table = {
      id: t.id, seats: t.seats.slice(), ready: [...t.ready], phase: t.phase, result: t.result, config: t.config, log: t.log.slice(-8),
      min: g.min, max: g.max, v: g.view(t, pid),
    };
  }
  return { type: 'state', now: Date.now(), me: pid, room: { code: room.code, host: room.host, players, chat: room.chat.slice(-15) }, summary, table };
}

function start(t, pid, ctx) {
  const g = GAMES[t.id];
  if (t.phase === 'playing') return;
  const list = seated(t);
  if (list.length < g.min) throw new Error(`Cần ít nhất ${g.min} người vào bàn`);
  const waiting = list.filter(id => id !== pid && !t.ready.has(id));
  if (waiting.length) throw new Error('Còn chờ sẵn sàng: ' + waiting.map(ctx.name).join(', '));
  t.phase = 'playing'; t.result = null; t.deltas = {}; t.log = [];
  try { g.start(t, ctx); } catch (e) { t.phase = 'lobby'; throw e; }
}

function say(room, name, text) { room.chat.push({ name, text }); if (room.chat.length > 30) room.chat.shift(); }

function broadcast(room, io) {
  for (const id of room.players.keys()) if (io.online(id)) io.send(id, snapshot(room, id, io));
}

// Trả về pid (hoặc { gone } nếu không vào được). Gọi attach xong mới gọi welcome.
function join(room, m, io) {
  upgrade(room);
  const found = m.token && [...room.players].find(([, p]) => p.token === m.token);
  const empty = ![...room.players.keys()].some(io.online);
  let pid;
  if (found) {
    pid = found[0];
    if (io.online(pid)) io.drop(pid);
    found[1].since = null;
    found[1].left = false;
  } else {
    if (m.type === 'resume') return { gone: 'Phiên chơi đã hết hạn' };
    const name = String(m.name || '').trim().slice(0, 16);
    if (!name) throw new Error('Hãy nhập tên hiển thị');
    const key = name.toLowerCase(), token = globalThis.crypto.randomUUID();
    const same = [...room.players].find(([, p]) => p.name.toLowerCase() === key);
    if (same) {
      // chỉ người đã bấm "Rời phòng" mới được lấy lại tên ngay
      if (!same[1].left) throw new Error('Tên này đã có người dùng. Nếu là bạn, nhờ chủ phòng bấm ✕ cạnh tên rồi vào lại');
      pid = same[0];
      Object.assign(same[1], { token, left: false, since: null });
    } else {
      if (room.players.size >= MAX_PLAYERS) throw new Error(`Phòng đã đủ ${MAX_PLAYERS} người`);
      const old = room.away.get(key);
      room.away.delete(key);
      pid = globalThis.crypto.randomUUID().slice(0, 8);
      room.players.set(pid, { name, token, coins: old?.coins ?? START_COINS, stats: old?.stats ?? { cardWins: 0, lixi: 0 } });
    }
  }
  // cả phòng vừa vắng: tính lại đồng hồ để không bị xử hết giờ ngay
  if (empty) for (const t of Object.values(room.tables)) if (t.phase === 'playing') GAMES[t.id].resume?.(t, Date.now());
  if (!room.host) room.host = pid;
  room.active = Date.now();
  return { pid };
}
function welcome(room, pid, io) {
  io.send(pid, { type: 'joined', code: room.code, token: room.players.get(pid).token, tickets: GAMES.loto.tickets(room.tables.loto) });
  broadcast(room, io);
}

// Xử lý một tin nhắn của người đã vào phòng. Trả về { left, save }.
function message(room, pid, m, io) {
  upgrade(room);
  room.active = Date.now();
  if (m.type === 'leave') {
    io.send(pid, { type: 'gone', msg: '' });
    room.players.get(pid).left = true;
    if (room.host === pid) room.host = [...room.players.keys()].find(id => id !== pid && io.online(id)) || room.host;
    sweep(room, io);
    return { left: true, save: true };
  }
  try {
    handle(room, pid, m, io);
  } catch (e) {
    io.send(pid, { type: 'error', msg: e.message });
    io.send(pid, snapshot(room, pid, io));
    return { save: false };
  }
  sweep(room, io);
  if (m.type === 'watch') io.send(pid, snapshot(room, pid, io));
  else if (m.type !== 'emote') broadcast(room, io);
  return { save: m.type !== 'emote' };
}

function disconnect(room, pid, io) {
  const p = room.players.get(pid);
  if (p) p.since = Date.now();
  room.active = Date.now();
  broadcast(room, io);
}

// Việc theo giờ: đổi chủ phòng vắng mặt, tự gọi số / hết lượt.
function tick(room, now, io) {
  upgrade(room);
  const online = [...room.players.keys()].filter(io.online);
  if (!online.length) return false;
  let changed = false;
  const h = room.players.get(room.host);
  if (!h || (!io.online(room.host) && now - (h.since ||= now) >= HOST_AWAY_MS)) { room.host = online[0]; changed = true; }
  for (const t of Object.values(room.tables)) {
    const g = GAMES[t.id];
    if (t.phase !== 'playing' || !g.tick) continue;
    try { if (g.tick(t, now, context(room, t, io))) changed = true; } catch (e) { console.error(e); }
  }
  if (changed) { sweep(room, io); room.active = now; broadcast(room, io); }
  return changed;
}

// Thời điểm sớm nhất cần thức dậy (ms)
function nextWake(room, io) {
  if (![...room.players.keys()].some(io.online)) return room.active + EXPIRE_MS;
  const times = [];
  const h = room.players.get(room.host);
  if (h && !io.online(room.host)) times.push((h.since || Date.now()) + HOST_AWAY_MS);
  for (const t of Object.values(room.tables)) {
    const at = t.phase === 'playing' ? GAMES[t.id].next?.(t) : null;
    if (at != null) times.push(at);
  }
  return times.length ? Math.min(...times) : null;
}
const expired = (room, now, io) => ![...room.players.keys()].some(io.online) && now - room.active >= EXPIRE_MS;

module.exports = { createRoom, newCode, join, welcome, message, disconnect, tick, nextWake, expired };
