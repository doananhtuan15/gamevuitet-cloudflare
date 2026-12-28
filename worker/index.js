// Máy chủ trên Cloudflare: mỗi phòng là một Durable Object (lưu bằng SQLite),
// dùng WebSocket Hibernation để phòng "ngủ" khi không ai thao tác.
import { DurableObject } from 'cloudflare:workers';
import core from '../lib/room.js';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const room = code => env.ROOMS.get(env.ROOMS.idFromName(code));
    if (url.pathname === '/health') return new Response('ok');
    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      for (let i = 0; i < 5; i++) {
        const code = core.newCode();
        if (await room(code).create(code)) return Response.json({ code });
      }
      return new Response('Thử lại', { status: 503 });
    }
    if (url.pathname === '/ws') {
      const code = url.searchParams.get('code') || '';
      if (req.headers.get('Upgrade') !== 'websocket' || !/^\d{6}$/.test(code)) return new Response('Yêu cầu không hợp lệ', { status: 400 });
      return room(code).fetch(req);
    }
    return new Response('Không tìm thấy', { status: 404 });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new WeakMap();
    // 'ping' được trả lời ngay mà không đánh thức phòng
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.room = await ctx.storage.get('room'); });
    this.io = {
      online: pid => this.sockets(pid).length > 0,
      send: (pid, o) => { const s = JSON.stringify(o); for (const ws of this.sockets(pid)) { try { ws.send(s); } catch {} } },
      drop: pid => {
        for (const ws of this.sockets(pid)) {
          ws.serializeAttachment(null);
          try { ws.send(JSON.stringify({ type: 'gone', replaced: true, msg: 'Bạn đã mở phòng ở nơi khác' })); ws.close(1000); } catch {}
        }
      },
    };
  }
  sockets(pid) { return this.ctx.getWebSockets().filter(ws => ws.deserializeAttachment()?.pid === pid); }

  async create(code) {
    if (this.room) return false;
    this.room = core.createRoom(code);
    await this.save();
    return true;
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async save() {
    if (!this.room) return;
    await this.ctx.storage.put('room', this.room);
    const at = core.nextWake(this.room, this.io);
    if (at == null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 250));
  }

  tooFast(ws) {
    const now = Date.now(), r = this.rate.get(ws) || { from: now, n: 0 };
    if (now - r.from > 2000) { r.from = now; r.n = 0; }
    this.rate.set(ws, r);
    return ++r.n > (Number(this.env.RATE) || 40);
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4096 || this.tooFast(ws)) return;
    const reply = o => ws.send(JSON.stringify(o));
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const pid = ws.deserializeAttachment()?.pid;
    try {
      if (m.type === 'join' || m.type === 'resume') {
        if (pid) return;
        if (!this.room) return reply({ type: 'gone', msg: 'Không tìm thấy phòng này' });
        const res = core.join(this.room, m, this.io);
        if (res.gone) return reply({ type: 'gone', msg: res.gone });
        ws.serializeAttachment({ pid: res.pid });
        core.welcome(this.room, res.pid, this.io);
        return await this.save();
      }
      if (!pid || !this.room?.players.has(pid)) return;
      const res = core.message(this.room, pid, m, this.io);
      if (res.left) { ws.serializeAttachment(null); core.disconnect(this.room, pid, this.io); }
      if (res.save) await this.save();
    } catch (e) {
      reply({ type: 'error', msg: e.message });
    }
  }

  async webSocketClose(ws) { await this.gone(ws); try { ws.close(1000); } catch {} }
  async webSocketError(ws) { await this.gone(ws); }
  async gone(ws) {
    const pid = ws.deserializeAttachment()?.pid;
    ws.serializeAttachment(null);
    if (!pid || !this.room) return;
    core.disconnect(this.room, pid, this.io);
    await this.save();
  }

  async alarm() {
    if (!this.room) return;
    if (core.expired(this.room, Date.now(), this.io)) {
      this.room = undefined;
      await this.ctx.storage.deleteAll();
      return;
    }
    core.tick(this.room, Date.now(), this.io);
    await this.save();
  }
}
