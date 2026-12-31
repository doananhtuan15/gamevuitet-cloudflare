'use strict';
/* Giao diện từng trò. Dùng App, act, setHTML, nm, money... từ app.js */
const SUIT = ['♠', '♣', '♦', '♥'];
const avatar = id => `<span class="avatar" style="--h:${[...id].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360}">${esc((P(id)?.name || '?')[0].toUpperCase())}</span>`;
const playerLine = (id, extra, turn) => `<span class="chip ${turn ? 'turn' : ''}">${nm(id)} ${extra}</span>`;
const btn = (a, label, args, cls = '', off = false) => `<button class="${cls}" data-act="${a}" data-args='${JSON.stringify(args || {})}' ${off ? 'disabled' : ''}>${label}</button>`;
const card = (face, suit, attrs = '', cls = '') => `<button class="pc ${suit >= 2 ? 'red' : ''} ${cls}" ${attrs}><b>${face}<span>${SUIT[suit]}</span></b><i>${{ J: '💂', Q: '👸', K: '🤴' }[face] || SUIT[suit]}</i></button>`;
function skeleton(mark, html) { if (!document.getElementById(mark)) { App.html = {}; $('#play').innerHTML = `<div id="${mark}">${html}</div>`; return true; } return false; }
function turnBuzz(key, mine) { if (mine && App.local.turnKey !== key) { App.local.turnKey = key; FX.sfx('turn'); } if (!mine) App.local.turnKey = null; }
const select = (key, cur, opts) => `<select data-cfg="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const check = (key, cur, label) => `<label><input type="checkbox" data-cfg="${key}" ${cur ? 'checked' : ''}> ${label}</label>`;
const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/* ---------- LÔ TÔ ---------- */
const pairColor = i => `hsl(${Math.round(i * 137.5) % 360} ${i % 2 ? 70 : 55}% ${[72, 62, 81][i % 3]}%)`;
const ticketName = id => `${Math.floor(id / 2) + 1}${id % 2 ? 'B' : 'A'}`;
function ticketHTML(id, called) {
  const rows = App.tickets[id];
  let h = `<div class="ticket" style="--c:${pairColor(id >> 1)}"><h4>Vé ${ticketName(id)}`;
  const need = Math.min(...rows.map(r => r.filter(n => n && !called.has(n)).length));
  if (called.size) h += need === 1 ? ' · 🔥 đang chờ!' : need === 0 ? ' · KINH!' : '';
  h += '</h4>';
  for (let b = 0; b < 3; b++) h += '<div class="tg">' + rows.slice(b * 3, b * 3 + 3).flat().map(n => n ? `<b class="${called.has(n) ? 'hit' : ''}"><span>${n}</span></b>` : '<i></i>').join('') + '</div>';
  return h + '</div>';
}
function announce(v) {
  const n = v.called.length;
  if (App.local.called === n) return;
  const fresh = App.local.called != null && n === App.local.called + 1;
  App.local.called = n;
  if (fresh && store.get('voice') !== 'off') FX.say(String(v.called.at(-1)));
}
const loto = {
  icon: '🎱', name: 'Lô tô', ownSeat: true,
  config(t) {
    let h = ` <label>Gọi số ${select('mode', t.config.mode, [['auto', 'Máy tự gọi'], ['host', 'Chủ phòng bấm'], ['delegate', 'Giao người khác']])}</label>`;
    if (t.config.mode === 'auto') h += ` <label>mỗi ${select('seconds', t.config.seconds, [3, 5, 7, 10].map(s => [s, s + ' giây']))}</label>`;
    if (t.config.mode === 'delegate') h += ` <label>Người gọi ${select('caller', t.config.caller, [['', '— chọn —'], ...App.st.room.players.map(p => [p.id, esc(p.name)])])}</label>`;
    return h;
  },
  render(t) {
    const v = t.v, me = App.st.me, playing = t.phase === 'playing', mine = v.picks[me] || [];
    skeleton('lt', '<div class="loto"><div id="lt-top"></div><div id="lt-board"></div><div id="lt-mine"></div><div id="lt-pick"></div></div>');
    const local = App.local, n = v.called.length;
    if (local.seen == null || n < local.seen || n > local.seen + 1 || FX.still || document.hidden) { clearInterval(local.spin); local.busy = null; local.seen = n; }
    else if (n === local.seen + 1 && !local.busy) {
      local.busy = new Promise(done => {
        let k = 0;
        local.spin = setInterval(() => {
          const el = document.querySelector('#lt-top .current');
          if (++k < 10 && el && App.local === local) { el.textContent = 1 + Math.floor(Math.random() * 90); if (k % 2) FX.sfx('tick'); return; }
          clearInterval(local.spin); local.busy = null; local.seen = App.st.table?.v.called?.length ?? n; App.html['#lt-top'] = null;
          done();
          if (App.local === local) render();
        }, 75);
      });
    }
    const shown = v.called.slice(0, local.seen), called = new Set(shown);
    const fresh = App.local.called != null && shown.length > App.local.called;
    announce({ called: shown });
    const live = playing || v.called.length > 0;
    const caller = t.config.mode === 'delegate' && t.config.caller ? t.config.caller : App.st.room.host;
    setHTML('#lt-top', live ? `<div class="card lt-bar"><div class="current ${fresh ? 'pop' : ''}" data-n="${shown.length}">${local.busy ? '?' : shown.at(-1) ?? '…'}</div>
      <div class="lt-info"><div class="recent">${shown.slice(-6, -1).reverse().map(n => `<i>${n}</i>`).join('')}</div>
      <small>Đã gọi ${shown.length}/90 · Hũ ${VANG} ${money(v.pot)}</small>
      <div class="row">${playing && t.config.mode !== 'auto' && (me === caller || isHost()) ? btn('call', '📣 Gọi số', {}, 'primary') : ''}
      <button data-ui="voice">${store.get('voice') === 'off' ? '🔇 Đọc số: tắt' : '🔊 Đọc số: bật'}</button><button data-ui="repeat">↻ Đọc lại</button></div></div></div>` : '');
    setHTML('#lt-board', live ? `<details class="card" ${App.local.board ?? innerWidth > 700 ? 'open' : ''}><summary data-ui="board">Bảng 90 số</summary><div class="board">${Array.from({ length: 90 }, (_, i) => `<span class="${called.has(i + 1) ? 'hit' : ''}">${i + 1}</span>`).join('')}</div></details>` : '');
    setHTML('#lt-mine', mine.length ? `<div class="tickets n${mine.length}">${mine.map(id => ticketHTML(id, called)).join('')}</div>` : '');
    let pick = '';
    if (!playing) {
      const owner = {};
      for (const [p, ids] of Object.entries(v.picks)) ids.forEach(id => { owner[id] = p; });
      pick = `<div class="card"><h3>Chọn vé (tối đa 2 vé, cùng màu hay khác màu đều được)</h3><p class="muted">Vé A và B cùng màu gộp lại đủ 90 số. Bấm lần nữa để trả vé.</p><div class="pairs">${Array.from({ length: 40 }, (_, i) =>
        `<div class="pair" style="--c:${pairColor(i)}">${[2 * i, 2 * i + 1].map(id => btn('pick', owner[id] ? (owner[id] === me ? '✓ ' + ticketName(id) : nm(owner[id])) : ticketName(id), { id }, owner[id] === me ? 'mine' : '', owner[id] && owner[id] !== me)).join('')}</div>`).join('')}</div></div>`;
    }
    setHTML('#lt-pick', pick);
    return local.busy;
  },
  ui(name) {
    if (name === 'voice') { store.set('voice', store.get('voice') === 'off' ? 'on' : 'off'); render(); }
    if (name === 'repeat') {
      const n = App.st.table.v.called.at(-1);
      setTimeout(() => { if (n && !FX.say(String(n))) toast(store.get('sound') === 'off' ? 'Đang tắt âm thanh (nút 🔇 trên cùng)' : 'Đang tải giọng đọc, bấm lại nhé'); }, 150);
    }
    if (name === 'board') App.local.board = !(App.local.board ?? innerWidth > 700);
  },
};

/* ---------- CÁ NGỰA ---------- */
const SEATS = ['Long', 'Lân', 'Quy', 'Phụng'];
const HCOL = ['#d6455d', '#2f7fc4', '#d99a00', '#2e8b57'];
const U = 40;
const PATH = (() => {   // 56 ô, ngược chiều kim đồng hồ, bắt đầu ở ô VÀO của Long
  const p = [];
  const line = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) p.push([x + dx * i, y + dy * i]); };
  line(0, 7, 0, 1, 2); line(1, 8, 1, 0, 6); line(6, 9, 0, 1, 6); line(7, 14, 1, 0, 2);
  line(8, 13, 0, -1, 6); line(9, 8, 1, 0, 6); line(14, 7, 0, -1, 2); line(13, 6, -1, 0, 6);
  line(8, 5, 0, -1, 6); line(7, 0, -1, 0, 2); line(6, 1, 0, 1, 6); line(5, 6, -1, 0, 6);
  return p;
})();
const HOME = [k => [k, 7], k => [7, 14 - k], k => [14 - k, 7], k => [7, k]];
const YARD = [[0, 9], [9, 9], [9, 0], [0, 0]];
// đổi ô (lưới 15 x 15) sang điểm ảnh trên ảnh bàn cờ; các ô chéo gần tâm có toạ độ riêng
const ARM = [156, 206, 256, 305, 355];            // 5 ô ngoài của cánh trái
const ARM2 = [620, 670, 720, 769, 819, 867];      // cánh phải
const COL = [173, 219, 266, 312, 359];            // 5 ô ngoài của cánh trên
const COL2 = [620, 667, 716, 764, 815, 866];      // cánh dưới
function boardPx(x, y) {
  const corner = v => v === 6 ? 434 : 590;
  if ((x === 6 || x === 8) && (y === 6 || y === 8)) return [corner(x), y === 6 ? 435 : 590];
  if (x === 7) return [512, [...COL, 406, 455, 512, 570, ...COL2][y]];
  if (y === 7) return [[...ARM, 405, 455, 512, 570, ...ARM2][x], 512];
  if (y === 6 || y === 8) {                       // hàng ngang
    if (x === 5) return [407, y === 6 ? 460 : 567];
    if (x === 9) return [617, y === 6 ? 460 : 567];
    return [x < 5 ? ARM[x] : ARM2[x - 9], y === 6 ? 461 : 563];
  }
  if (y === 5) return [x === 6 ? 442 : 583, 407];  // cột dọc
  if (y === 9) return [x === 6 ? 442 : 583, 620];
  return [x === 6 ? 461 : 564, y < 5 ? COL[y] : COL2[y - 9]];
}
const YARD_AT = [[268, 748], [737, 748], [737, 290], [268, 290]];
function horseXY(s, i, h) {   // trả về toạ độ tâm (px trong SVG)
  if (h.z === 'yard') return [YARD_AT[s][0] + (i % 2 ? 62 : -62), YARD_AT[s][1] + (i >> 1 ? 58 : -46)];
  return boardPx(...(h.z === 'track' ? PATH[(s * 14 + 1 + h.p) % 56] : HOME[s](h.k)));
}
function boardSVG(t) {
  let s = `<svg class="horseboard" viewBox="89 117 846 804"><image href="img/bancongua.webp" x="89" y="117" width="846" height="804"/>`;
  YARD_AT.forEach(([x, y], k) => {
    if (!t.seats[k]) return;
    const name = SEATS[k] + ' · ' + esc((P(t.seats[k])?.name || '').slice(0, 10));
    s += `<g><rect x="${x - 92}" y="${y - 128}" width="184" height="34" rx="17" fill="${HCOL[k]}" stroke="#ffe9a8" stroke-width="3"/><text x="${x}" y="${y - 110}" text-anchor="middle" dominant-baseline="central" font-size="21" font-weight="800" fill="#fff">${name}</text></g>`;
  });
  s += '<g id="pieces">';
  for (let k = 0; k < 4; k++) if (t.seats[k]) for (let i = 0; i < 4; i++)
    s += `<g id="pc-${k}-${i}" transform="translate(${horseXY(k, i, { z: 'yard' }).join(' ')})" class="piece"><ellipse class="halo" cy="14" rx="34" ry="15" fill="none" stroke="#ffb300" stroke-width="6"/><ellipse cy="13" rx="31" ry="13" fill="${HCOL[k]}" stroke="#fff" stroke-width="3.5"/><image href="img/p${k}.png" x="-45" y="-70" width="90" height="90"/><circle cx="29" cy="14" r="12" fill="${HCOL[k]}" stroke="#fff" stroke-width="2.5"/><text x="29" y="14.5" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="800" fill="#fff">${i + 1}</text></g>`;
  return s + '</g></svg>';
}
const CUBE = () => `<div class="cube">${[1, 2, 3, 4, 5, 6].map(f => `<div class="face f${f}">${Array.from({ length: f }, () => '<i></i>').join('')}</div>`).join('')}</div>`;
const ROT = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
function setDice(d, spin) {
  if (!d) return;
  App.local.spins = (App.local.spins || 0) + (spin ? 1 : 0);
  document.querySelectorAll('#cn-dice .cube').forEach((c, i) => {
    const [x, y] = ROT[d[i]];
    c.style.transition = spin ? 'transform 1s cubic-bezier(.2,.8,.3,1.1)' : 'none';
    c.style.transform = `rotateX(${x + App.local.spins * 720 * (i ? -1 : 1)}deg) rotateY(${y + App.local.spins * 360}deg)`;
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const place = (key, [x, y], extra = '') => { const g = document.getElementById('pc-' + key); if (g) g.setAttribute('transform', `translate(${x} ${y}) ${extra}`); };
function tween(key, a, b, ms, lift, spin) {
  return new Promise(done => {
    if (document.hidden) { place(key, b); return done(); }
    if (FX.still) { lift = 0; spin = false; }
    const g = document.getElementById('pc-' + key);
    g?.parentNode.append(g);
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms), arc = Math.sin(Math.PI * k);
      place(key, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - arc * lift], `scale(${1 + arc * .25}) rotate(${spin ? k * 720 : 0})`);
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}
function boom([x, y], char) {
  const svg = document.querySelector('.horseboard');
  if (!svg) return;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  el.setAttribute('x', x); el.setAttribute('y', y); el.setAttribute('class', 'boom'); el.textContent = char;
  svg.append(el);
  setTimeout(() => el.remove(), 900);
}
function banner(html) {
  const b = document.getElementById('cn-banner');
  if (!b) return;
  b.innerHTML = html; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
async function animate(e, t) {
  if (!document.getElementById('cn')) return;
  if (e.k === 'roll') {
    FX.sfx('dice'); setDice(e.d, true); await wait(1100);
    banner(`${SEATS[e.seat]} tung ${e.d[0]} + ${e.d[1]} = <b>${e.d[0] + e.d[1]}</b>`);
    return;
  }
  if (e.k === 'rank') {
    FX.sfx('win'); FX.confetti();
    banner(`<img src="img/p${e.seat}.png" alt=""> ${['🥇', '🥈', '🥉', '🏅'][e.place - 1]} ${SEATS[e.seat]} – ${nm(t.seats[e.seat])} về ${['nhất', 'nhì', 'ba', 'tư'][e.place - 1]}!`);
    return wait(1500);
  }
  const key = `${e.seat}-${e.i}`;
  if (e.k === 'kick') {
    const a = horseXY(e.seat, e.i, e.from), b = horseXY(e.seat, e.i, { z: 'yard' });
    FX.sfx('kick'); boom(a, '💥'); banner(`💥 Ngựa ${SEATS[e.seat]} bị đá về chuồng!`);
    return tween(key, a, b, 900, 140, true);
  }
  const { from, to } = e;
  if (from.z === 'yard') {
    const b = horseXY(e.seat, e.i, to);
    FX.sfx('exit'); boom(b, '✨'); banner(`${SEATS[e.seat]} ra quân!`);
    await tween(key, horseXY(e.seat, e.i, from), b, 650, 110);
    boom(b, '🎆');
    return;
  }
  const steps = [];   // đi từng ô một
  if (from.z === 'track') {
    const end = to.z === 'track' ? to.p : 55;
    for (let p = from.p + 1; p <= end; p++) steps.push({ z: 'track', p });
    if (to.z === 'home') for (let k = 1; k <= to.k; k++) steps.push({ z: 'home', k });
  } else steps.push(to);
  let cur = horseXY(e.seat, e.i, from);
  for (const h of steps) {
    const next = horseXY(e.seat, e.i, h);
    await tween(key, cur, next, 190, 22);
    FX.sfx('hop'); cur = next;
  }
}
function cnUI() {   // nút bấm và trạng thái, cập nhật sau khi diễn hoạt xong
  const t = App.st?.table;
  if (!t || t.id !== 'cangua' || !document.getElementById('cn')) return;
  const v = t.v, playing = t.phase === 'playing', mySeat = t.seats.indexOf(App.st.me);
  if (!v.horses) return;
  const mine = v.turn === mySeat && playing;
  setDice(v.dice, false);
  v.horses.forEach((hs, k) => hs?.forEach((h, i) => {
    place(`${k}-${i}`, horseXY(k, i, h));
    const g = document.getElementById(`pc-${k}-${i}`);
    if (!g) return;
    const n = mine && k === mySeat ? v.moves?.findIndex(m => m.i === i || (m.kind === 'exit' && h.z === 'yard')) ?? -1 : -1;
    g.classList.toggle('pick', n >= 0);
    if (n >= 0) { g.dataset.act = 'move'; g.dataset.args = JSON.stringify({ n }); } else { delete g.dataset.act; delete g.dataset.args; }
  }));
  // quân ở phía dưới vẽ đè lên quân phía trên
  const layer = document.getElementById('pieces');
  if (layer) {
    const yOf = g => Number(g.getAttribute('transform').match(/translate\([\d.]+[ ,]+([\d.]+)/)?.[1] || 0);
    const sorted = [...layer.children].sort((a, b) => yOf(a) - yOf(b));
    if (sorted.some((g, i) => g !== layer.children[i])) layer.append(...sorted);
  }
  setHTML('#cn-head', playing ? `<div class="turnbar" style="--c:${HCOL[v.turn]}"><img src="img/p${v.turn}.png" alt=""><b>Lượt ${SEATS[v.turn]} – ${nm(t.seats[v.turn])}</b>${v.deadline ? `<span class="ring" data-deadline="${v.deadline}" data-total="10000"><span></span></span>` : ''}</div>`
    : `<div class="podium">${v.rank.map((s, i) => `<div class="step s${i + 1}"><img src="img/p${s}.png" alt=""><small>${nm(t.seats[s])}</small><b>${['🥇', '🥈', '🥉', 'Tư'][i]}</b></div>`).join('')}</div>`);
  let h = '';
  if (mine && !v.moves) h += btn('roll', '🎲 Tung xúc xắc', {}, 'primary big');
  if (mine && v.moves) h += v.moves.map((m, n) => {
    const hs = v.horses[v.turn][m.i];
    const label = m.kind === 'exit' ? 'Xuất chuồng' : m.kind === 'move' ? `Ngựa ${m.i + 1} đi ${v.dice[0] + v.dice[1]} ô` : m.kind === 'enter' ? `Ngựa ${m.i + 1} vào chuồng ô ${m.k}` : `Ngựa ${m.i + 1}: ô ${hs.k} → ${m.k}${m.kind === 'raise' ? ' (đôi)' : ''}`;
    return btn('move', label, { n }, 'primary');
  }).join('');
  if (playing && mySeat >= 0 && !v.out.includes(mySeat) && !v.rank.includes(mySeat)) h += '<button data-ui="surrender">Xin thua</button>';
  setHTML('#cn-actions', h);
  turnBuzz('cn' + v.turn + v.seq, mine && !v.moves);
}
const cangua = {
  icon: '🐎', name: 'Cá ngựa', seatNames: SEATS,
  config: t => t.phase === 'playing' ? '' : [['payExit', 'Ăn vàng khi xuất chuồng'], ['payEnter', 'Khi vào chuồng'], ['paySix', 'Khi lên ô 6'], ['payKick', 'Khi đá ngựa'], ['footDouble', 'Chân chuồng ×2']].map(([k, l]) => check(k, t.config[k], l)).join(' '),
  render(t) {
    const v = t.v, sig = t.seats.join() + (v.horses ? 'g' : 'w');
    if (App.local.sig !== sig) { $('#play').innerHTML = ''; App.local = { sig }; }
    const first = skeleton('cn', `<div class="card"><div id="cn-head"></div><div class="boardwrap">${boardSVG(t)}<div id="cn-banner"></div></div>
      <div id="cn-dice" ${v.horses ? '' : 'hidden'}>${CUBE()}${CUBE()}</div><div id="cn-actions" class="row center"></div></div>`);
    if (!v.horses) { setHTML('#cn-head', '<p class="muted">Chọn linh vật (ghế) rồi bấm Sẵn sàng. Cần 2–4 người.</p><div class="mascots">' + SEATS.map((n, i) => `<figure style="--c:${HCOL[i]}"><img src="img/p${i}.png" alt=""><figcaption>${n}</figcaption></figure>`).join('') + '</div>'); return; }
    const last = v.ev.at(-1)?.n || 0;
    App.local.latest = v;
    if (first) { App.local.seen = last; App.local.queue = Promise.resolve(); App.local.pending = 0; cnUI(); setDice(v.dice, false); return; }
    const fresh = v.ev.filter(e => e.n > App.local.seen);
    App.local.seen = last;
    if (!fresh.length) { if (!App.local.pending) cnUI(); return App.local.queue; }
    const local = App.local;
    setHTML('#cn-actions', '');
    local.pending++;
    local.queue = local.queue.then(async () => {
      if (App.local === local && local.pending < 4) for (const e of fresh) await animate(e, t);
    }).catch(console.error).then(() => { local.pending--; if (App.local === local && !local.pending) cnUI(); });
    return local.queue;
  },
  ui(name) { if (name === 'surrender' && confirm('Bạn chắc chắn xin thua?')) act('surrender'); },
};

/* ---------- TIẾN LÊN ---------- */
const TL = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
const tlCard = (c, attrs, cls) => card(TL[c >> 2], c & 3, attrs, cls);
const tienlen = {
  icon: '🃏', name: 'Tiến lên miền Nam', noSkip: true,
  config: t => t.phase === 'playing' ? '' : ` <label>Phạt chặt/thối ${select('penalty', t.config.penalty, [['std', 'Chuẩn'], ['x2', 'Gấp đôi'], ['off', 'Tắt']])}</label> ${check('freeChop', t.config.freeChop, 'Đôi thông chặt heo không cần vòng')} ${check('endAtFirst', t.config.endAtFirst, 'Kết thúc khi có người Nhất')} ${check('white', t.config.white, 'Tới trắng')}`,
  render(t) {
    const v = t.v, me = App.st.me, playing = t.phase === 'playing';
    skeleton('tl', `<div class="felt four"><div class="dir">↺ Ngược chiều kim đồng hồ</div><div id="tl-bottom" class="pos bottom"></div><div id="tl-right" class="pos right"></div><div id="tl-top" class="pos top"></div><div id="tl-left" class="pos left"></div><div id="tl-center"></div></div><div id="tl-hand"></div>`);
    // mình ngồi phía dưới, người đi kế tiếp ở bên phải
    const order = t.seats.slice(), at = Math.max(0, order.indexOf(me)), n = order.length;
    const slots = n <= 2 ? ['bottom', 'top'] : n === 3 ? ['bottom', 'right', 'left'] : ['bottom', 'right', 'top', 'left'];
    const where = {};
    order.forEach((id, i) => { where[id] = slots[(i - at + n) % n] || 'top'; });
    for (const slot of ['bottom', 'right', 'top', 'left']) {
      const id = order.find(p => where[p] === slot);
      let h = '';
      if (id) {
        const turn = playing && v.turn === id, count = v.counts?.[id];
        const rank = v.order?.indexOf(id);
        h = `<div class="who ${turn ? 'turn' : ''}">${turn ? `<span class="ring" data-deadline="${v.deadline}" data-total="${v.total}" ${id === me ? 'data-mine="1"' : ''}><span></span></span>` : avatar(id)}<b>${nm(id)}</b>
          ${count != null ? `<small>${rank >= 0 ? ['🥇 Nhất', '🥈 Nhì', '🥉 Ba'][rank] || 'Tư' : v.frozen.includes(id) ? '🥶 Cóng' : '🂠 ' + count + ' lá'}</small>` : '<small>đang chờ</small>'}
          ${playing && v.passed?.includes(id) ? '<em>Bỏ lượt</em>' : ''}</div>
          ${id !== me && count ? `<div class="backs">${'<i class="pc back"></i>'.repeat(count)}</div>` : ''}`;
      }
      setHTML('#tl-' + slot, h);
    }
    if (!v.counts) { setHTML('#tl-center', '<p>2–4 người, mỗi người 13 lá<br><small>Mỗi lượt 20 giây</small></p>'); setHTML('#tl-hand', ''); return; }
    const key = v.last ? v.last.n : 0;
    if (App.local.lastPlay !== key) {
      const fly = App.local.lastPlay != null && key;
      App.local.lastPlay = key;
      setHTML('#tl-center', v.last ? `<small>${nm(v.last.by)} đánh</small><div class="hand table-cards ${fly ? 'fly from-' + where[v.last.by] : ''}">${v.last.cards.map(c => tlCard(c)).join('')}</div>` : '<p>Vòng mới</p>');
      if (fly) { FX.sfx(v.last.chop ? 'kick' : 'card'); if (v.last.chop) { FX.confetti(['💥', '✂️']); FX.banner('✂️ CHẶT!'); } }
    }
    for (const c of App.sel) if (!v.hand?.includes(c)) App.sel.delete(c);
    const mine = playing && v.turn === me;
    turnBuzz('tl' + v.deadline, mine);
    if (!v.hand) { setHTML('#tl-hand', ''); return; }
    const deal = v.hand.length === 13 && App.local.dealt !== v.hand.join();
    if (deal) App.local.dealt = v.hand.join();
    const mode = store.get('sort') || 'rank';
    let hand = TL_RULES.arrange(v.hand, mode === 'manual' ? 'rank' : mode);
    if (mode === 'manual' && App.local.order) hand = [...App.local.order.filter(c => v.hand.includes(c)), ...hand.filter(c => !App.local.order.includes(c))];
    App.local.shown = hand;
    const picked = [...App.sel], label = picked.length ? TL_RULES.describe(picked) || 'Chưa thành bộ' : 'Chạm lá để chọn · kéo để đổi chỗ';
    const free = playing && t.config.freeChop && v.passed.includes(me) && v.last && /đôi thông/.test(TL_RULES.describe(picked) || '');
    setHTML('#tl-hand', `<div class="card ${mine ? 'myturn' : ''}">
      <div class="sorts">Xếp nhanh: ${[['rank', 'Theo số'], ['suit', 'Theo chất'], ['group', 'Gom đôi'], ['straight', 'Gom sảnh']].map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-ui="sort" data-v="${k}">${l}</button>`).join('')}<button class="${mode === 'manual' ? 'on' : ''}" data-ui="group">Gom lá chọn</button></div>
      <div class="hand fan ${deal ? 'deal' : ''}">${hand.map(c => tlCard(c, `data-ui="sel" data-c="${c}"`, App.sel.has(c) ? 'sel' : '')).join('')}</div>
      <p class="pickinfo">${label}</p>
      <div class="row center"><button class="primary big" data-ui="play" ${(mine || free) && TL_RULES.describe(picked) ? '' : 'disabled'}>Đánh bài</button>${btn('pass', 'Bỏ lượt', {}, 'big', !mine || !v.last)}<button data-ui="hint">💡 Gợi ý</button><button data-ui="clear">Bỏ chọn</button></div></div>`);
  },
  ui(name, d) {
    const v = App.st.table.v;
    const lastCombo = v.last ? TL_RULES.classify(v.last.cards) : null;
    const plays = () => TL_RULES.findPlays(v.hand, lastCombo).filter(x => v.mustInclude == null || x.includes(v.mustInclude));
    if (name === 'sel') {
      const c = Number(d.c);
      if (App.sel.has(c)) App.sel.delete(c);
      else {
        // chọn lẹ: đang phải chặn đôi/sám/sảnh thì chạm 1 lá là nhấc cả bộ
        const auto = !App.sel.size && lastCombo && lastCombo.len > 1 && v.turn === App.st.me && plays().find(x => x.length === v.last.cards.length && x.includes(c));
        (auto || [c]).forEach(x => App.sel.add(x));
      }
      FX.sfx('card');
    }
    if (name === 'clear') App.sel.clear();
    if (name === 'sort') { store.set('sort', d.v); App.local.order = null; FX.sfx('card'); }
    if (name === 'group') {
      if (!App.sel.size) return toast('Chọn vài lá rồi bấm để gom về bên trái');
      App.local.order = [...App.local.shown.filter(c => App.sel.has(c)), ...App.local.shown.filter(c => !App.sel.has(c))];
      store.set('sort', 'manual'); App.sel.clear();
    }
    if (name === 'hint') {
      const list = plays();
      if (!list.length) return toast('Không có bài chặn được – bỏ lượt nhé');
      App.local.hint = ((App.local.hint ?? -1) + 1) % list.length;
      App.sel = new Set(list[App.local.hint]);
    }
    if (name === 'play') { App.local.hint = null; return act('play', { cards: [...App.sel] }); }
    render();
  },
};
// kéo thả để tự xếp bài (chuột và cảm ứng)
(() => {
  let drag = null, dragged = 0;
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('#tl-hand .pc');
    if (el) drag = { el, x: e.clientX, moved: false };
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 10) drag.moved = true;
    if (drag.moved) { drag.el.style.translate = `${dx}px -18px`; drag.el.style.zIndex = 9; }
  });
  const drop = e => {
    if (!drag) return;
    const { el, moved } = drag; drag = null;
    el.style.translate = ''; el.style.zIndex = '';
    if (!moved || e.type === 'pointercancel' || !el.isConnected) return;
    dragged = Date.now();
    const card = Number(el.dataset.c);
    const rest = [...document.querySelectorAll('#tl-hand .pc')].filter(x => x !== el);
    let at = rest.findIndex(x => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
    if (at < 0) at = rest.length;
    const order = rest.map(x => Number(x.dataset.c));
    order.splice(at, 0, card);
    App.local.order = order; store.set('sort', 'manual'); render();
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('click', e => { if (Date.now() - dragged < 250 && e.target.closest('#tl-hand')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();

/* ---------- XÌ DÁCH ---------- */
const XD = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const xidach = {
  icon: '♠️', name: 'Xì dách', noSkip: true,
  config: t => t.phase === 'playing' ? '' : ` <label>Nhà cái ${select('dealer', t.config.dealer, [['', 'Người vào bàn đầu'], ...t.seats.map(id => [id, nm(id)])])}</label>`,
  render(t) {
    const v = t.v, me = App.st.me, playing = t.phase === 'playing';
    skeleton('xd', '<div class="round"><div id="xd-seats"></div><div id="xd-center"></div></div><div id="xd-mine"></div>');
    if (!v.hands) App.local.counts = {};
    const ids = t.seats.filter(Boolean).filter(id => !v.hands || v.hands[id]);
    const n = ids.length, at = Math.max(0, ids.indexOf(me));
    const queue = v.hands ? [...v.order, v.dealer] : [];
    const before = App.local.counts || {};
    // người đi sau nằm bên phải (ngược chiều kim đồng hồ), mình ngồi dưới cùng
    setHTML('#xd-seats', ids.map((id, k) => {
      const a = Math.PI / 2 - ((k - at + n) % n) / n * Math.PI * 2;
      const x = 50 + 37 * Math.cos(a), y = 50 + 39 * Math.sin(a);
      const no = queue.indexOf(id) + 1, done = playing && no && no - 1 < v.i, turn = playing && v.turn === id;
      return `<div class="rseat ${turn ? 'turn' : ''} ${done ? 'done' : ''}" style="left:${x}%;top:${y}%">
        <span class="badge">${id === v.dealer ? '🎩' : no || ''}</span>${avatar(id)}<b>${nm(id)}</b>
        ${v.hands ? `<div class="mini">${v.hands[id].map((c, i) => c < 0 ? `<span class="pc back ${i >= (before[id] || 0) ? 'dealt' : ''}"></span>` : card(XD[c >> 2], c & 3, '', i >= (before[id] || 0) ? 'dealt' : '')).join('')}</div>` : ''}
        <em>${turn ? 'Đang bóc' : done ? 'Đã dằn ✓' : id === v.dealer ? 'Nhà cái' : ''}</em></div>`;
    }).join(''));
    if (!v.hands) { setHTML('#xd-center', '<p>2–10 người<br><small>Con ≥16, cái ≥15 mới được dằn</small></p>'); setHTML('#xd-mine', ''); return; }
    const next = queue[v.i + 1];
    setHTML('#xd-center', playing
      ? `<span class="ring" data-deadline="${v.deadline}" data-total="${v.total}" ${v.turn === me ? 'data-mine="1"' : ''}><span></span></span><b>${v.turn === me ? 'LƯỢT BẠN' : 'Lượt ' + nm(v.turn)}</b>${next ? `<small>Kế tiếp: ${next === me ? 'bạn' : nm(next)}</small>` : '<small>Lượt cuối</small>'}`
      : '<b>Lật bài!</b>');
    const mine = v.hands[me];
    setHTML('#xd-mine', mine ? `<div class="card ${v.turn === me ? 'myturn' : ''}"><div class="hand">${mine.map((c, i) => card(XD[c >> 2], c & 3, '', i >= (before[me] || 0) ? 'dealt' : '')).join('')}</div><p class="pickinfo">${v.myText}${me === v.dealer ? ' · bạn làm cái' : ''}</p>
      ${v.turn === me ? `<div class="row center">${btn('hit', '🂠 Bóc bài', {}, 'primary big')}${btn('stay', 'Dằn (đủ rồi)', {}, 'big')}</div>` : ''}</div>` : '');
    const counts = Object.fromEntries(Object.entries(v.hands).map(([id, h]) => [id, h.length]));
    if (Object.keys(counts).some(id => counts[id] > (before[id] || 0))) FX.sfx('card');
    App.local.counts = counts;
    turnBuzz('xd' + v.turn, v.turn === me);
  },
};

/* ---------- BẦU CUA ---------- */
const BC = [['Nai', 'nai', '#2ff5d0'], ['Bầu', 'bau', '#c77dff'], ['Gà', 'ga', '#ff5d8f'], ['Cá', 'ca', '#ffb347'], ['Cua', 'cua', '#3fa9ff'], ['Tôm', 'tom', '#ff6b3d']];
const bcImg = f => `img/bc/${BC[f][1]}.webp`;
const bcCube = i => `<div class="ncube" id="nc-${i}">${BC.map((_, f) => `<div class="nf f${f + 1}"><img src="${bcImg(f)}" alt=""></div>`).join('')}<b class="q">?</b></div>`;
const short = n => n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n / 1000 + 'k';
const CHIPS = [1000, 5000, 10000, 20000, 'all'];

function bcBurst(x, y, color) {
  if (FX.still) return;
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('i'), a = i / 12 * Math.PI * 2, r = 30 + Math.random() * 30;
    p.className = 'spark';
    p.style.cssText = `left:${x}px;top:${y}px;background:${color};color:${color};--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px`;
    document.body.append(p);
    setTimeout(() => p.remove(), 700);
  }
}
// chùm sáng từ 3 viên xúc xắc chiếu xuống ô trúng
function bcBeams(dice) {
  const arena = document.querySelector('.neonbc');
  if (!arena || FX.still || document.hidden) return;
  const base = arena.getBoundingClientRect();
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2 - base.left, r.top + r.height / 2 - base.top]; };
  const lines = dice.map((f, i) => {
    const [x1, y1] = mid(document.getElementById('nc-' + i)), [x2, y2] = mid(arena.querySelector(`.cell[data-f="${f}"]`));
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BC[f][2]}"/>`;
  }).join('');
  const box = document.createElement('div');
  box.className = 'beams';
  box.innerHTML = `<svg width="${base.width}" height="${base.height}">${lines}</svg>`;
  arena.append(box);
  setTimeout(() => box.remove(), 1400);
}
// đặt mặt cho xúc xắc: -1 = chưa lộ
function bcFaces(dice) {
  dice.forEach((f, i) => {
    const c = document.getElementById('nc-' + i);
    if (!c) return;
    c.classList.toggle('hidden', f < 0);
    const [x, y] = ROT[(f < 0 ? i : f) + 1];
    c.style.transform = `rotateX(${x - 14}deg) rotateY(${y + 16}deg)`;
  });
}
function bcLift(p) {
  const dome = document.getElementById('bc-dome');
  if (dome) dome.style.transform = `translateY(${-p * 100}%)`;
}
function bcDrag(dome) {                       // chủ phòng kéo lồng kính lên để "nặn"
  let from = null, base = 0, sent = 0, p = 0;
  dome.addEventListener('pointerdown', e => {
    if (!dome.classList.contains('mine')) return;
    from = e.clientY; base = App.st.table.v.peek; p = base; dome.setPointerCapture(e.pointerId); dome.classList.add('drag');
  });
  dome.addEventListener('pointermove', e => {
    if (from == null) return;
    p = Math.max(base, Math.min(1, base + (from - e.clientY) / 120));
    bcLift(p);
    if (Date.now() - sent > 160 || p >= .9) { sent = Date.now(); act('peek', { p }); }
    if (p >= .9) from = null;
  });
  const end = () => { if (from != null) act('peek', { p }); from = null; dome.classList.remove('drag'); };
  dome.addEventListener('pointerup', end);
  dome.addEventListener('pointercancel', end);
}

const baucua = {
  icon: '🦀', name: 'Bầu cua', noStart: true, noSkip: true,
  render(t) {
    const v = t.v, me = App.st.me, host = isHost(), shaking = v.stage === 'shake';
    const mine = v.bets[me] || [], total = mine.reduce((a, b) => a + b, 0), coins = P(me).coins;
    if (skeleton('bc', `<div class="neonbc">
      <div class="bc-head"><b>BẦU CUA <i>NEON</i></b><button data-ui="help">❓ Luật</button><button class="bc-histbtn" data-ui="hist">📜 Lịch sử</button></div>
      <div class="arena"><div class="dicebox">${bcCube(0)}${bcCube(1)}${bcCube(2)}</div><div id="bc-dome"><span></span></div><div id="bc-note"></div></div>
      <div id="bc-grid"></div><div id="bc-dock"></div><aside id="bc-hist"></aside></div>`)) {
      bcDrag(document.getElementById('bc-dome'));
      App.local.roll = undefined;
    }
    const local = App.local, dome = document.getElementById('bc-dome'), arena = document.querySelector('.arena');
    const first = local.roll === undefined;
    const started = !first && v.rollId !== local.roll && shaking;
    const opened = !first && !shaking && local.stage === 'shake' && v.rollId === local.roll;
    local.roll = v.rollId; local.stage = v.stage;
    arena.classList.toggle('closed', shaking);
    dome.classList.toggle('mine', shaking && host);
    if (started) {
      FX.sfx('shake');
      arena.classList.add('shaking');
      clearTimeout(local.shakeT);
      local.shakeT = setTimeout(() => arena.classList.remove('shaking'), 1900);
    }
    if (!shaking) { arena.classList.remove('shaking'); bcLift(1.05); }
    else if (!dome.classList.contains('drag')) bcLift(v.peek);
    bcFaces(v.dice || [0, 1, 2]);
    if (shaking && v.dice.filter(d => d >= 0).length > (local.seen || 0)) FX.sfx('hop');
    local.seen = shaking ? v.dice.filter(d => d >= 0).length : 0;
    setHTML('#bc-note', shaking
      ? `<span class="ring" data-deadline="${v.openAt}" data-total="10000"><span></span></span>${host ? '<small>Kéo lồng kính lên để nặn</small>' : '<small>Chủ phòng đang nặn…</small>'}`
      : v.dice ? `<small>${v.dice.map(f => BC[f][0]).join(' · ')}</small>` : '<small>Chạm linh vật để đặt cửa</small>');

    const bettors = BC.map((_, f) => Object.values(v.bets).filter(b => b[f]).length);
    const hottest = Math.max(...bettors);
    const hits = f => !shaking && v.dice && !Object.keys(v.bets).length && local.roll ? v.dice.filter(d => d === f).length : 0;
    const myNet = v.net?.[me];
    setHTML('#bc-grid', BC.map(([n, , color], f) => {
      const all = Object.values(v.bets).reduce((a, b) => a + b[f], 0), h = hits(f);
      return `<button class="cell ${h ? 'win' : ''} ${hottest && bettors[f] === hottest ? 'crowd' : ''}" style="--n:${color}" data-ui="put" data-f="${f}" ${shaking ? 'disabled' : ''}>
        <img src="${bcImg(f)}" alt=""><b>${n}</b>${all ? `<span class="pot">${short(all)}</span>` : ''}${h > 1 ? `<span class="boomx">NỔ x${h}</span>` : ''}${mine[f] ? `<small>Bạn ${short(mine[f])}</small>` : ''}</button>`;
    }).join(''));

    const chip = local.chip || 1000, off = shaking ? 'disabled' : '';
    setHTML('#bc-dock', `<div class="chips">${CHIPS.map(c => `<button class="nchip ${chip === c ? 'on' : ''}" data-ui="chip" data-v="${c}">${c === 'all' ? 'TẤT<br>TAY' : short(c)}</button>`).join('')}</div>
      <div class="dockrow"><button data-act="undo" ${!shaking && v.canUndo.includes(me) ? '' : 'disabled'}>↶ Hoàn tác</button><button data-act="double" ${!shaking && total && coins >= total ? '' : 'disabled'}>x2</button>
      ${host ? (shaking ? '<button class="go" data-act="open">MỞ BÁT</button>' : `<button class="go" data-act="roll" ${Object.keys(v.bets).length ? '' : 'disabled'}>LẮC NGAY</button>`) : `<span class="wait">${shaking ? 'Đang lắc…' : total ? 'Chờ chủ phòng lắc' : 'Đặt cửa đi nào'}</span>`}</div>`);

    setHTML('#bc-hist', `<div class="bc-histhead" data-ui="hist"><b>10 ván gần nhất</b><small>Xem cho vui – mỗi lần lắc đều ngẫu nhiên</small></div>
      ${v.history.length ? v.history.slice().reverse().map((d, i) => `<div class="hrow"><span>${v.rollId - (shaking ? 1 : 0) - i}</span>${d.map(f => `<img src="${bcImg(f)}" alt="${BC[f][0]}">`).join('')}</div>`).join('') : '<small>Chưa có ván nào</small>'}
      <div class="people">${Object.entries(v.bets).map(([id, b]) => playerLine(id, VANG + ' ' + money(b.reduce((a, c) => a + c, 0)))).join('')}</div>`);

    if (opened) {
      setTimeout(() => {
        bcBeams(v.dice);
        const most = Math.max(...v.dice.map(f => v.dice.filter(d => d === f).length));
        if (most > 1) FX.banner(`NỔ x${most}!`);
        if (myNet > 0) {
          FX.sfx('arp' + most);
          const d = document.createElement('div');
          d.className = 'bigwin'; d.textContent = '+' + money(myNet);
          document.body.append(d);
          setTimeout(() => d.remove(), 2200);
        } else if (myNet < 0) FX.sfx('lose');
      }, 350);
    }
  },
  ui(name, d, el) {
    if (name === 'chip') { App.local.chip = d.v === 'all' ? 'all' : Number(d.v); FX.sfx('chip'); render(); }
    if (name === 'hist') document.getElementById('bc-hist').classList.toggle('open');
    if (name === 'put') {
      let amt = App.local.chip || 1000;
      const face = Number(d.f);
      if (amt === 'all') {
        amt = Math.floor(P(App.st.me).coins / 1000) * 1000;
        if (amt <= 0) return toast('Bạn hết thỏi vàng rồi');
        if (!confirm(`Đặt tất cả ${money(amt)} thỏi vàng vào ${BC[face][0]}?`)) return;
      }
      const r = el.getBoundingClientRect();
      bcBurst(r.left + r.width / 2, r.top + r.height / 2, BC[face][2]);
      FX.sfx('chip');
      act('bet', { face, amt });
    }
  },
};

/* ---------- BÀI MÀU ---------- */
const UNOV = { skip: '⊘', rev: '⇄', wild: '★' };
const COLORS = ['Đỏ', 'Vàng', 'Xanh lá', 'Xanh dương'];
const unoCard = (c, attrs = '', cls = '') => { const f = UNOV[c.v] || c.v; return `<button class="uc u${c.c} ${cls}" ${attrs}><small>${f}</small><span class="oval">${f}</span><small class="br">${f}</small></button>`; };
const mau = {
  icon: '🎴', name: 'Bài Màu (kiểu Uno)', noSkip: true,
  config: t => t.phase === 'playing' ? '' : check('anyColor', t.config.anyColor, 'Hạ cùng số khác màu'),
  render(t) {
    const v = t.v, me = App.st.me;
    if (!v.counts) return setHTML('#play', '<div class="card muted">2–10 người, mỗi người 7 lá. Đánh cùng màu hoặc cùng số; các lá giống hệt nhau hạ được cùng lúc. Còn 2 lá phải hô "UNO!".</div>');
    const playing = t.phase === 'playing', mine = playing && v.turn === me;
    let sel = (App.local.pick || []).filter(id => v.hand?.some(c => c.id === id));
    if (!mine) sel = [];
    App.local.pick = sel;
    const hand = v.hand ? v.hand.slice().sort((a, b) => a.c - b.c || a.v.localeCompare(b.v)) : [];
    const first = hand.find(c => c.id === sel[0]);
    const others = t.seats.filter(id => v.counts[id] != null);
    let h = `<div class="card uno-top"><div class="players">${others.map(id => `<div class="uplayer ${playing && v.turn === id ? 'turn' : ''}">${playing && v.turn === id ? `<span class="ring" data-deadline="${v.deadline}" data-total="${v.total}" ${id === me ? 'data-mine="1"' : ''}><span></span></span>` : avatar(id)}<b>${nm(id)}</b><small>🂠 ${v.counts[id]}</small></div>`).join('')}</div>
      <div class="felt mid glow${v.color}"><div class="dir">Màu: ${COLORS[v.color]} · Chiều ${v.dir > 0 ? '↻ xuôi' : '↺ ngược'}</div>
      <div class="hand"><button class="uc deck" data-act="draw" ${mine && !v.drawn ? '' : 'disabled'} aria-label="Rút bài"><span class="oval">RÚT</span></button>${unoCard(v.top, '', App.local.top !== v.top.id ? 'land' : '')}${v.lastCount > 1 ? `<span class="times">×${v.lastCount}</span>` : ''}</div></div></div>`;
    if (v.hand) {
      h += `<div class="card ${mine ? 'myturn' : ''}">`;
      if (App.local.wild && mine) h += `<div class="row center">Chọn màu: ${COLORS.map((c, i) => `<button class="u${i} colorbtn" data-ui="color" data-v="${i}">${c}</button>`).join('')}</div>`;
      h += `<div class="hand uhand">${hand.map(c => {
        const ok = playing && (first ? c.v === first.v && (v.anyColor || c.c === first.c) : v.playable.includes(c.id));
        return unoCard(c, `data-ui="card" data-id="${c.id}" ${ok || sel.includes(c.id) ? '' : 'disabled'}`, `${ok ? 'can' : ''} ${sel.includes(c.id) ? 'chosen' : ''}`);
      }).join('')}</div><div class="row center" style="margin-top:10px">
      ${sel.length ? `<button class="primary big" data-ui="drop">Hạ ${sel.length} lá</button><button data-ui="unpick">Bỏ chọn</button>` : v.drawn && mine ? btn('pass', 'Giữ lá vừa rút, qua lượt') : btn('draw', 'Rút 1 lá', {}, '', !mine)}
      ${playing && (v.hand.length <= 2 || (mine && v.hand.length <= 4)) ? `<button class="unobtn ${v.said ? 'said' : ''}" data-act="say" ${v.said ? 'disabled' : ''}>${v.said ? '✓ Đã hô UNO' : '📣 HÔ UNO!'}</button>` : ''}
      ${v.catchable && v.catchable !== me ? btn('catch', '🚨 Bắt lỗi ' + nm(v.catchable) + ' chưa hô!', {}, 'primary') : ''}</div></div>`;
    }
    setHTML('#play', h);
    if (App.local.top !== v.top.id) { if (App.local.top != null) FX.sfx('card'); App.local.top = v.top.id; }
    turnBuzz('mau' + v.turn, mine);
  },
  ui(name, d) {
    const v = App.st.table.v;
    const send = (ids, color) => { App.local.pick = []; App.local.wild = false; act('play', { ids, color }); };
    const go = ids => {
      const top = v.hand.find(c => c.id === ids.at(-1));
      if (top.c === 4) { App.local.pick = ids; App.local.wild = true; return render(); }
      send(ids);
    };
    if (name === 'card') {
      const id = Number(d.id), sel = App.local.pick || [], c = v.hand.find(x => x.id === id);
      const twins = v.hand.some(x => x.id !== id && x.v === c.v && (v.anyColor || x.c === c.c));
      if (sel.includes(id)) App.local.pick = sel.filter(x => x !== id);
      else if (sel.length) App.local.pick = [...sel, id];
      else if (twins) App.local.pick = [id];
      else return go([id]);
      App.local.wild = false; FX.sfx('card'); render();
    }
    if (name === 'drop') go(App.local.pick);
    if (name === 'unpick') { App.local.pick = []; App.local.wild = false; render(); }
    if (name === 'color') send(App.local.pick, Number(d.v));
  },
};

/* ---------- Ô ĂN QUAN ---------- */
// vị trí các ô trên ảnh bàn cờ (đơn vị: điểm ảnh của ảnh ngang 1396 x 493): [x, y, rộng, cao]
const OQ_W = 1396, OQ_H = 493;
const OQ_SLOT = {
  L: [70, 24, 164, 332], R: [1164, 24, 164, 332],
  top: [268, 445, 620, 795, 978].map(x => [x, 54, 142, 156]),
  bot: [270, 445, 622, 799, 978].map(x => [x, 260, 142, 156]),
};
OQ_SLOT.L = [66, 22, 170, 336]; OQ_SLOT.R = [1158, 22, 170, 336];
const SPOTS = [[32, 30], [68, 30], [50, 50], [32, 70], [68, 70], [50, 22], [20, 50], [80, 50], [50, 78], [38, 40], [62, 40], [38, 62], [62, 62], [22, 22], [78, 22], [22, 78], [78, 78], [50, 36], [50, 64], [30, 52]];
// trong ô quan, đá nằm quanh viên ngọc lớn
const QSPOTS = Array.from({ length: 20 }, (_, k) => { const a = k * 2.4 + 1, r = 24 + (k % 3) * 5; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; });
function oqRect([x, y, w, h], tall) {   // đổi sang % ; màn hình dọc thì bàn xoay 90°
  const r = tall ? { l: y / OQ_H, t: (OQ_W - x - w) / OQ_W, w: h / OQ_H, h: w / OQ_W } : { l: x / OQ_W, t: y / OQ_H, w: w / OQ_W, h: h / OQ_H };
  return { l: r.l * 100, t: r.t * 100, w: r.w * 100, h: r.h * 100 };
}
const oanquan = {
  icon: '🪨', name: 'Ô ăn quan',
  render(t) {
    const v = t.v, me = App.st.me;
    const side = t.seats.indexOf(me), flip = side === 1, playing = t.phase === 'playing', tall = innerWidth < 600;
    const dan = v.dan || [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], quan = v.quan || [1, 0, 0, 0, 0, 0, 1];
    const mine = playing && side === v.turn;
    const bottom = flip ? [7, 8, 9, 10, 11] : [1, 2, 3, 4, 5], top = flip ? [5, 4, 3, 2, 1] : [11, 10, 9, 8, 7];
    const at = {};
    at[flip ? 6 : 0] = OQ_SLOT.L; at[flip ? 0 : 6] = OQ_SLOT.R;
    top.forEach((c, k) => { at[c] = OQ_SLOT.top[k]; }); bottom.forEach((c, k) => { at[c] = OQ_SLOT.bot[k]; });
    const cell = i => {
      const r = oqRect(at[i], tall), isQ = i === 0 || i === 6, n = dan[i];
      const can = mine && !isQ && n && (side === 0 ? i < 6 : i > 6);
      const stones = (isQ ? QSPOTS : SPOTS).slice(0, Math.min(n, 20)).map(([x, y], k) => `<img class="st" src="img/da${(i * 3 + k) % 5}.png" alt="" style="left:${x}%;top:${y}%;rotate:${(i * 37 + k * 71) % 50 - 25}deg">`).join('');
      return `<button class="cell ${isQ ? 'isq' : ''} ${can ? 'can' : ''} ${App.local.cell === i ? 'sel' : ''}" data-ui="cell" data-i="${i}" style="left:${r.l}%;top:${r.t}%;width:${r.w}%;height:${r.h}%">
        ${quan[i] ? `<img class="bigquan" src="img/quan${i ? 1 : 0}.png" alt="quan">` : ''}${stones}<b>${n}</b></button>`;
    };
    let arrows = '';
    if (mine && App.local.cell != null) {
      const center = i => { const r = oqRect(at[i], tall); return [r.l + r.w / 2, r.t + r.h / 2]; };
      const [x, y] = center(App.local.cell), ratio = tall ? OQ_W / OQ_H : OQ_H / OQ_W;
      arrows = [1, -1].map(d => {
        const [nx, ny] = center((App.local.cell + d + 12) % 12);
        const ang = Math.atan2((ny - y) * ratio, nx - x), px = x + Math.cos(ang) * (tall ? 27 : 9.5), py = y + Math.sin(ang) * (tall ? 27 : 9.5) / ratio;
        return `<button class="arrow" data-ui="dir" data-d="${d}" style="left:${px}%;top:${py}%" aria-label="Rải hướng này"><span style="rotate:${ang}rad">➜</span></button>`;
      }).join('');
    }
    const score = i => t.seats[i] ? `<div class="oqscore ${playing && v.turn === i ? 'turn' : ''}">${avatar(t.seats[i])} <b>${nm(t.seats[i])}</b><span>💎 ${v.score?.[i] ?? 0} điểm</span></div>` : '';
    const near = side === 1 ? 1 : 0;
    const hint = !v.dan ? '2 người. Mỗi ô dân 5 viên, mỗi ô quan 1 viên ngọc lớn (10 điểm).' : mine ? (App.local.cell != null ? 'Chạm mũi tên để chọn hướng rải' : `Chạm một ô đang sáng (hàng ${tall ? 'bên phải' : 'dưới'})`) : '';
    setHTML('#play', `<div class="card oqcard">${score(1 - near)}
      <div class="oqboard ${tall ? 'tall' : ''}"><img class="bg" src="img/banco${tall ? '-doc' : ''}.webp" alt="Bàn ô ăn quan">${Object.keys(at).map(i => cell(Number(i))).join('')}${arrows}</div>
      ${score(near)}<p class="pickinfo">${hint}</p></div>`);
    turnBuzz('oq' + v.moveId, mine);
    if (App.local.move != null && v.moveId !== App.local.move) oqFly(v.path);
    if (v.moveId != null) App.local.move = v.moveId;
  },
  ui(name, d) {
    const v = App.st.table.v, side = App.st.table.seats.indexOf(App.st.me);
    if (name === 'cell') {
      const i = Number(d.i);
      if (side === v.turn && (side === 0 ? i > 0 && i < 6 : i > 6) && v.dan[i]) { App.local.cell = i; FX.sfx('stone'); render(); }
    }
    if (name === 'dir') { act('sow', { cell: App.local.cell, dir: Number(d.d) }); App.local.cell = null; }
  },
};
// viên đá bay lần lượt qua các ô đã rải
async function oqFly(path) {
  const board = document.querySelector('.oqboard');
  if (!board || FX.still || document.hidden) return;
  const center = i => { const el = board.querySelector(`[data-i="${i}"]`); return el && [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2]; };
  const stone = document.createElement('img');
  stone.src = 'img/da0.png'; stone.className = 'flying';
  let prev = center(path[0]);
  stone.style.translate = `${prev[0]}px ${prev[1]}px`;
  board.append(stone);
  for (const i of path.slice(1)) {
    const next = center(i);
    if (!next || !stone.isConnected) break;
    await stone.animate([{ translate: `${prev[0]}px ${prev[1]}px`, scale: 1 }, { translate: `${(prev[0] + next[0]) / 2}px ${(prev[1] + next[1]) / 2 - 24}px`, scale: 1.5 }, { translate: `${next[0]}px ${next[1]}px`, scale: 1 }], 190).finished.catch(() => {});
    prev = next; stone.style.translate = `${next[0]}px ${next[1]}px`;
    board.querySelector(`[data-i="${i}"]`)?.animate([{ filter: 'brightness(1.6) drop-shadow(0 0 10px #ffd54f)' }, { filter: 'none' }], 300);
    FX.sfx('stone');
  }
  stone.remove();
}

const GameUI = { loto, cangua, tienlen, xidach, baucua, mau, oanquan };
