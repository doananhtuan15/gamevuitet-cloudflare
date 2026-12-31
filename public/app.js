'use strict';
const $ = s => document.querySelector(s);
const store = {
  get: k => { try { return localStorage.getItem('tet_' + k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem('tet_' + k) : localStorage.setItem('tet_' + k, v); } catch {} },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Number(n).toLocaleString('vi-VN');
const START = 1000000;
const VANG = '<img class="vang" src="img/thoi.svg" alt="thỏi vàng">';
const App = { st: null, game: null, tickets: [], session: null, skew: 0, sel: new Set(), local: {}, seen: new Set(), html: {} };
let ws, retry, beat, lastRx = 0;

function connect(first) {
  clearTimeout(retry); clearInterval(beat);
  if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); }
  const code = first?.code || App.session.code;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?code=${code}`);
  lastRx = Date.now();
  ws.onopen = () => send(App.session ? { type: 'resume', ...App.session } : first);
  ws.onmessage = e => {
    lastRx = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'joined') {
      App.session = { code: m.code, token: m.token };
      store.set('session', JSON.stringify(App.session));
      App.tickets = m.tickets;
      $('#home').hidden = true; $('#room').hidden = false; $('#top').hidden = false; $('#react').hidden = false; FX.loadVoice();
      send({ type: 'watch', game: App.game });
    } else if (m.type === 'state') { App.st = m; App.skew = m.now - Date.now(); render(); }
    else if (m.type === 'error') toast(m.msg);
    else if (m.type === 'gone') leaveLocal(m.msg, m.replaced);
    else if (m.type === 'emote') FX.float(m.e, m.name);
    else if (m.type === 'lixi') showLixi(m);
  };
  ws.onclose = () => {
    clearInterval(beat);
    if (App.session) { toast('Mất kết nối, đang nối lại…'); retry = setTimeout(() => connect(), 1500); }
    else toast('Không kết nối được máy chủ, thử lại nhé');
  };
  beat = setInterval(() => {
    if (Date.now() - lastRx > 55000) return App.session && connect();   // đường truyền chết ngầm
    if (ws.readyState === 1) ws.send('ping');
  }, 25000);
}
// mở lại màn hình điện thoại: kiểm tra đường truyền ngay
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !App.session) return;
  if (!ws || ws.readyState > 1) return connect();
  if (ws.readyState !== 1) return;
  const at = Date.now();
  ws.send('ping');
  setTimeout(() => { if (App.session && lastRx < at) connect(); }, 3000);
});
function send(o) { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); else toast('Chưa kết nối được máy chủ'); }
const act = (a, extra) => send({ type: 'act', game: App.game, a, ...extra });
function leaveLocal(msg, keep) {
  document.body.classList.remove('neon');
  App.session = null; App.game = null; App.st = null; App.coins = null;
  if (!keep) store.set('session', null);
  clearTimeout(retry); clearInterval(beat);
  if (ws) { ws.onclose = null; ws.close(); }
  $('#home').hidden = false; $('#room').hidden = true; $('#top').hidden = true; $('#react').hidden = true; $('#modal').hidden = true;
  if (msg) toast(msg);
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800); }
function setHTML(id, html) { if (App.html[id] !== html) { App.html[id] = html; $(id).innerHTML = html; } }

const P = id => App.st.room.players.find(p => p.id === id);
const nm = id => esc(P(id)?.name ?? '—');
const isHost = () => App.st.room.host === App.st.me;
const kickBtn = p => p && !p.online && isHost() ? ` <button class="kick" data-ui="kick" data-id="${p.id}" aria-label="Xoá ${esc(p.name)} khỏi phòng">✕</button>` : '';

function open(game) {
  App.game = game; App.sel.clear(); App.local = {}; App.html = {};
  $('#play').innerHTML = $('#controls').innerHTML = '';
  if (App.st) { App.st.table = null; render(); }
  document.body.classList.toggle('neon', game === 'baucua');
  send({ type: 'watch', game });
  scrollTo(0, 0);
}

function render() {
  const st = App.st;
  if (!st) return;
  const me = P(st.me);
  if (App.coins != null && me.coins !== App.coins) coinFloat(me.coins - App.coins);
  App.coins = me.coins;
  setHTML('#meinfo', `<b>${esc(me.name)}</b>${isHost() ? ' 👑' : ''}<br>${VANG} ${money(me.coins)}<br>Phòng ${st.room.code}`);
  $('#back').hidden = !App.game;
  $('#lobby').hidden = !!App.game;
  $('#table').hidden = !App.game;
  const last = st.room.chat.at(-1);
  setHTML('#chatlist', st.room.chat.map(c => `<div><b>${esc(c.name)}:</b> ${esc(c.text)}</div>`).join(''));
  $('#chatnew').textContent = last && !$('.chat').open ? `· ${last.name}: ${last.text.slice(0, 30)}` : '';
  document.body.classList.toggle('neon', App.game === 'baucua');
  if (!App.game) return renderLobby();
  const t = st.table;
  if (!t || t.id !== App.game) return;
  $('#table').className = `g-${t.id} ${t.phase === 'playing' ? 'playing' : ''}`;
  if (t.phase === 'playing' && !$('#modalagain').hidden) $('#modal').hidden = true;
  setHTML('#controls', controls(t));
  const busy = GameUI[t.id].render(t);
  setHTML('#logbox', t.log.map(esc).slice(-4).join('<br>'));
  // chờ diễn hoạt xong mới hiện bảng kết quả
  if (busy) busy.then(() => { if (App.game === t.id) showResult(t); });
  else showResult(t);
}

function badges(players) {
  const out = {};
  const top = (key, min, icon, label) => {
    const max = Math.max(...players.map(p => p[key]));
    if (max > min) players.filter(p => p[key] === max).forEach(p => (out[p.id] ||= []).push([icon, label]));
  };
  top('coins', START, '💰', 'Đại gia đầu xuân');
  top('cardWins', 0, '🃏', 'Thần bài');
  top('lixi', 0, '🧧', 'Lộc phát');
  return out;
}
const delta = n => n ? `<em class="${n > 0 ? 'up' : 'down'}">${n > 0 ? '▲ +' : '▼ −'}${money(Math.abs(n))}</em>` : '';
function coinFloat(n) {
  const d = document.createElement('div');
  d.className = 'coinfloat ' + (n > 0 ? 'up' : 'down');
  d.innerHTML = (n > 0 ? '+' : '−') + money(Math.abs(n)) + ' ' + VANG;
  document.body.append(d);
  setTimeout(() => d.remove(), 1800);
}

function renderLobby() {
  const st = App.st;
  const top = [...st.room.players].sort((a, b) => b.coins - a.coins).slice(0, 8);
  const bd = badges(st.room.players);
  setHTML('#lobby', `<div class="card">
    <div class="roomhead"><div class="roomcode">Mã phòng<b>${st.room.code}</b></div>
      <div class="tools"><button data-ui="copy"><i>🔗</i>Link mời</button><button data-ui="qr"><i>📱</i>Mã QR</button>${isHost() ? '<button class="primary" data-ui="lixi"><i>🧧</i>Lì xì</button><button data-ui="coins"><i>♻️</i>Đặt lại vàng</button>' : ''}<button data-ui="leave"><i>🚪</i>Rời phòng</button></div></div>
    <div class="people">${st.room.players.map(p => `<span class="chip ${p.online ? '' : 'off'}">${p.id === st.room.host ? '👑 ' : ''}${esc(p.name)}${(bd[p.id] || []).map(x => x[0]).join('')}${kickBtn(p)}</span>`).join('')}</div>
    <div class="muted">${st.room.players.filter(p => p.online).length}/${st.room.players.length} người đang trực tuyến</div>
  </div>
  <div class="games">${Object.entries(GameUI).map(([id, g]) => {
    const s = st.summary[id], playing = s.phase === 'playing' && id !== 'baucua';
    const status = playing ? `🟢 Đang chơi · ${s.n} người` : s.n ? `⏳ Đang chờ · ${s.n}/${s.max}` : 'Bàn trống';
    const action = s.mine ? 'Về bàn' : playing ? 'Xem ván' : g.noStart ? 'Đặt cửa' : g.ownSeat ? 'Chọn vé' : g.seatNames ? 'Chọn ghế' : s.n >= s.max ? 'Xem bàn' : 'Vào bàn';
    return `<div class="game t-${id} ${playing ? 'live' : ''}" data-open="${id}"><img src="img/t_${id}.png" alt=""><b>${g.name}</b><small>${status}${s.mine ? ' · có bạn' : ''}</small><button ${action === 'Vào bàn' ? `data-join="${id}"` : ''}>${action} ›</button></div>`;
  }).join('')}</div>
  <div class="card board-rank"><h3>🏆 Bảng vàng đầu xuân</h3>${top.map((p, i) => `<div class="rankrow"><span>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${esc(p.name)} ${(bd[p.id] || []).map(([ic, l]) => `<u>${ic} ${l}</u>`).join('')}</span><span class="amt"><b>${VANG} ${money(p.coins)}</b>${delta(p.coins - START)}</span></div>`).join('')}</div>`);
}

function controls(t) {
  const st = App.st, ui = GameUI[t.id], me = st.me, mine = t.seats.includes(me), playing = t.phase === 'playing', host = isHost();
  let h = `<div class="card"><div class="ttl"><h3><img src="img/t_${t.id}.png" alt=""> ${ui.name}</h3><button data-ui="help">❓ Cách chơi</button></div>`;
  if (!playing) h += `<ul class="quick">${QUICK[t.id].map(x => `<li>${x}</li>`).join('')}</ul>`;
  h += `<div class="people">${t.seats.map((id, i) => id ? `<span class="chip ${t.ready.includes(id) ? 'ok' : ''} ${P(id)?.online ? '' : 'off'}">${ui.seatNames ? ui.seatNames[i] + ': ' : ''}${nm(id)}${!playing && t.ready.includes(id) ? ' ✓' : ''}${playing ? '' : kickBtn(P(id))}</span>` : '').join('') || '<span class="muted">Chưa ai vào bàn</span>'}</div><div class="row" style="margin-top:10px">`;
  if (!playing && !ui.noStart) {
    if (ui.seatNames) h += ui.seatNames.map((n, i) => t.seats[i] ? '' : `<button data-sit="${i}">Ngồi ghế ${n}</button>`).join('');
    else if (!mine && !ui.ownSeat) h += `<button class="primary" data-ui="sit">Vào bàn</button>`;
    if (mine) {
      h += `<button class="${t.ready.includes(me) ? '' : 'primary'}" data-ui="ready">${t.ready.includes(me) ? 'Bỏ sẵn sàng' : '✓ Sẵn sàng'}</button>`;
      if (!ui.ownSeat) h += `<button data-ui="stand">Rời bàn</button>`;
    }
    h += host ? `<button class="primary" data-ui="start">▶ Bắt đầu</button>` : '<span class="muted">Chủ phòng sẽ bấm bắt đầu</span>';
  }
  if (playing && host) h += `${ui.noSkip ? '' : '<button data-ui="skip">Bỏ lượt người vắng</button>'}<button data-ui="cancel">Huỷ ván</button>`;
  h += '</div>';
  if (host) {
    h += `<div class="row" style="margin-top:8px"><label>Mức cược <select data-cfg="stake" ${playing ? 'disabled' : ''}>${[0, 1000, 2000, 5000, 10000, 20000].map(v => `<option value="${v}" ${t.config.stake === v ? 'selected' : ''}>${money(v)}</option>`).join('')}</select></label>${ui.config ? ui.config(t) : ''}</div>`;
  } else h += `<div class="muted" style="margin-top:6px">Mức cược: ${money(t.config.stake)} thỏi vàng</div>`;
  return h + '</div>';
}

function openModal({ icon = '', title, who = '', body = '', text = '', again = null }) {
  $('#modalicon').textContent = icon;
  $('#modaltitle').textContent = title;
  $('#modalwho').textContent = who;
  App.html['#podium'] = null;
  setHTML('#podium', body);
  $('#modaltext').textContent = text;
  $('#modalagain').hidden = !again;
  $('#modalagain').dataset.game = again || '';
  $('#modal').hidden = false;
}
const HIGHLIGHT = [[/Tới trắng/, 'TỚI TRẮNG!'], [/Xì bàng/, 'XÌ BÀNG!'], [/Xì dách/, 'XÌ DÁCH!'], [/Ngũ linh/, 'NGŨ LINH!']];
function showResult(t) {
  const r = t.result;
  if (!r || App.seen.has(r.id)) return;
  App.seen.add(r.id);
  if (t.id === 'baucua') return;   // bàn neon tự diễn kết quả, không che bằng bảng
  const me = App.st.me, won = r.winners.includes(me), lost = r.losers.includes(me);
  openModal({
    icon: won ? '🎉' : lost ? '😢' : '🧧',
    title: won ? 'Chúc mừng, bạn thắng!' : lost ? 'Bạn thua ván này rồi' : r.title,
    who: (r.names.length ? '🏆 Người thắng: ' + r.names.join(', ') : 'Không ai thắng') + (won || lost ? ` · ${r.title}` : ''),
    body: r.podium ? `<div class="podium">${r.podium.map((p, i) => `<div class="step s${i + 1}">${p.seat != null ? `<img src="img/p${p.seat}.png" alt="">` : `<span class="avatar">${esc(p.name[0].toUpperCase())}</span>`}<small>${esc(p.name)}</small><b>${['🥇 Nhất', '🥈 Nhì', '🥉 Ba', 'Tư'][i]}</b></div>`).join('')}</div>` : '',
    text: r.detail,
    again: t.id !== 'baucua' && t.seats.includes(me) ? t.id : null,
  });
  const hot = HIGHLIGHT.find(([re]) => re.test(r.title + r.detail));
  if (hot) FX.banner(hot[1]);
  if (won) { FX.sfx('win'); FX.confetti(); FX.fireworks(); } else if (lost) FX.sfx('lose');
  if (t.id === 'loto' && r.winners.length) FX.say('kinh');
}
function showLixi(m) {
  FX.sfx('coin'); FX.confetti(['🧧', '🪙', '✨']);
  openModal({ icon: '🧧', title: `Bạn nhận ${money(m.amt)} thỏi vàng!`, who: 'Lì xì đầu năm cho cả phòng',
    body: `<div class="lixilist">${m.all.map((x, i) => `<div class="rankrow"><span>${i ? '' : '🌟 '}${esc(x.name)}</span><b>+${money(x.amt)}</b></div>`).join('')}</div>` });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-join],[data-open],[data-sit],[data-ui],[data-act]');
  if (!b || b.disabled) return;
  const d = b.dataset, game = App.game;
  if (d.join) { open(d.join); return send({ type: 'sit', game: d.join }); }
  if (d.open) return open(d.open);
  if (d.sit) return send({ type: 'sit', game, seat: Number(d.sit) });
  if (d.act) return act(d.act, d.args ? JSON.parse(d.args) : {});
  if (d.ui === 'help') return showHelp();
  if (d.ui === 'kick') { if (confirm(`Xoá ${P(d.id)?.name} khỏi phòng? Vào lại đúng tên sẽ nhận lại số vàng.`)) send({ type: 'kick', id: d.id }); return; }
  if (d.ui === 'qr') return showQR();
  if (d.ui === 'lixi') return send({ type: 'lixi' });
  if (d.ui === 'copy') {
    const url = `${location.origin}/?phong=${App.st.room.code}`;
    navigator.clipboard?.writeText(url).then(() => toast('Đã sao chép link'), () => prompt('Link mời:', url)) ?? prompt('Link mời:', url);
  } else if (d.ui === 'leave') { send({ type: 'leave' }); }
  else if (d.ui === 'coins') { if (confirm('Đặt lại thỏi vàng của mọi người về 1.000.000?')) send({ type: 'resetCoins' }); }
  else if (['sit', 'ready', 'stand', 'start', 'skip'].includes(d.ui)) send({ type: d.ui, game });
  else if (d.ui === 'cancel') { if (confirm('Huỷ ván và hoàn lại thỏi vàng?')) send({ type: 'cancel', game }); }
  else GameUI[game]?.ui?.(d.ui, d, b);
});
document.addEventListener('change', e => {
  const c = e.target.closest('[data-cfg]');
  if (c) send({ type: 'config', game: App.game, key: c.dataset.cfg, value: c.type === 'checkbox' ? c.checked : c.value });
});
function showHelp() {
  const t = App.st.table;
  if (t) openModal({ title: 'Cách chơi ' + GameUI[t.id].name, body: `<div class="help">${HELP[t.id](t.config)}</div>` });
}
function showQR() {
  const url = `${location.origin}/?phong=${App.st.room.code}`;
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  openModal({ icon: '📱', title: 'Quét để vào phòng', who: 'Mã phòng ' + App.st.room.code, body: `<div class="qr">${q.createSvgTag({ cellSize: 6, margin: 12, scalable: true })}</div>`, text: url });
}
const EMOTES = ['😂', '👏', '🎉', '😱', '😭', '😡', '🧧', '❤️'];
$('#emotes').innerHTML = EMOTES.map(e => `<button data-emote="${e}">${e}</button>`).join('');
$('#reactbtn').onclick = () => { $('#emotes').hidden = !$('#emotes').hidden; };
$('#emotes').onclick = e => { const b = e.target.closest('[data-emote]'); if (b) { send({ type: 'emote', e: b.dataset.emote }); $('#emotes').hidden = true; } };
const musicLabel = () => { $('#music').classList.toggle('off', store.get('music') === 'off'); };
$('#music').onclick = () => { store.set('music', store.get('music') === 'off' ? 'on' : 'off'); musicLabel(); FX.music(); };
musicLabel();
const muteLabel = () => { $('#mute').textContent = store.get('sound') === 'off' ? '🔇' : '🔊'; };
$('#mute').onclick = () => { store.set('sound', store.get('sound') === 'off' ? 'on' : 'off'); muteLabel(); };
muteLabel();
$('#back').onclick = () => open(null);
$('#modalok').onclick = () => { $('#modal').hidden = true; };
$('#modalagain').onclick = e => {
  send({ type: 'again', game: e.currentTarget.dataset.game });
  $('#modal').hidden = true;
  toast('Đã sẵn sàng ván mới – chờ mọi người trong bàn');
};
const GREETS = ['Chúc mừng năm mới! 🌸', 'Vạn sự như ý 🧧', 'Hay quá! 👏', 'Nhanh lên nào 😄'];
$('#greets').innerHTML = GREETS.map(g => `<button type="button">${g}</button>`).join('');
$('#greets').onclick = e => { const b = e.target.closest('button'); if (b) send({ type: 'chat', text: b.textContent }); };
const liteLabel = () => {
  const lite = store.get('lite') === 'on';
  document.body.classList.toggle('lite', lite);
  $('#lite').classList.toggle('off', lite);
  $('#lite').setAttribute('aria-pressed', lite);
};
$('#lite').onclick = () => { store.set('lite', store.get('lite') === 'on' ? 'off' : 'on'); liteLabel(); toast(store.get('lite') === 'on' ? 'Đã giảm hiệu ứng cho máy nhẹ hơn' : 'Đã bật đầy đủ hiệu ứng'); };
liteLabel();
$('#chatform').onsubmit = e => { e.preventDefault(); send({ type: 'chat', text: $('#chattext').value }); $('#chattext').value = ''; };
let entering = false;
async function enter(type) {
  const name = $('#name').value.trim();
  let code = $('#code').value.trim();
  if (!name) return toast('Hãy đặt tên trước nhé');
  if (type === 'join' && !/^\d{6}$/.test(code)) return toast('Mã phòng gồm 6 chữ số');
  if (entering) return;
  entering = true;
  try {
    if (type === 'create') code = (await (await fetch('api/rooms', { method: 'POST' })).json()).code;
    store.set('name', name);
    App.game = null; App.html = {}; App.session = null;
    connect({ type: 'join', name, code });
  } catch { toast('Chưa tạo được phòng, thử lại nhé'); }
  entering = false;
}
$('#create').onclick = () => enter('create');
$('#joinform').onsubmit = e => { e.preventDefault(); enter('join'); };
let lastTick = 0;
setInterval(() => {
  for (const el of document.querySelectorAll('[data-deadline]')) {
    const left = Math.max(0, Number(el.dataset.deadline) - Date.now() - App.skew), sec = Math.ceil(left / 1000);
    if (el.dataset.total) el.style.setProperty('--p', left / Number(el.dataset.total));
    const txt = el.querySelector('span') || el;
    txt.textContent = sec;
    el.classList.toggle('urgent', sec <= 5);
    if (el.dataset.mine && sec <= 5 && sec > 0 && lastTick !== sec) { lastTick = sec; FX.sfx('tick'); }
  }
}, 200);

$('#name').value = store.get('name') || '';
const invited = new URLSearchParams(location.search).get('phong');
if (invited) $('#code').value = invited;
try {
  const s = JSON.parse(store.get('session'));
  if (s && (!invited || invited === s.code)) { App.session = s; connect(); }
} catch {}
