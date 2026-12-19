import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyAuthToken, AUTH_COOKIE } from './middleware/auth.ts';
import { db } from './db/store.ts';

let io: SocketIOServer | null = null;
const onlineSockets = new Map<string, Set<string>>();
const liveRoomViewers = new Map<string, Map<string, { id: string; name: string; username: string }>>();

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getOnlineUserIds(): Set<string> {
  return new Set(onlineSockets.keys());
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToChat(chatId: string, event: string, payload: unknown) {
  io?.to(`chat:${chatId}`).emit(event, payload);
}

export function emitToLiveRoom(sessionId: string, event: string, payload: unknown) {
  io?.to(`live:${sessionId}`).emit(event, payload);
}

export function emitGlobal(event: string, payload: unknown) {
  io?.emit(event, payload);
}

export function initSocket(httpServer: HttpServer) {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket: Socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token.trim()
          : '';
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = authToken || cookies[AUTH_COOKIE] || '';
      if (!token) {
        socket.data.user = null;
        return next(); // Allow read-only guest presence for public live viewing
      }
      const payload = verifyAuthToken(token);
      if (!payload) {
        socket.data.user = null;
        return next();
      }
      const user = await db.users.findById(payload.sub);
      if (!user || user.accountDisabled) {
        socket.data.user = null;
        return next();
      }
      socket.data.user = {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        showOnlineStatus: user.privacy?.showOnlineStatus !== false,
      };
      next();
    } catch {
      next();
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as
      | { id: string; name: string; username: string; role: string; showOnlineStatus: boolean }
      | null;

    if (user) {
      socket.join(`user:${user.id}`);
      const set = onlineSockets.get(user.id) || new Set<string>();
      const wasOffline = set.size === 0;
      set.add(socket.id);
      onlineSockets.set(user.id, set);

      if (wasOffline && user.showOnlineStatus) {
        io?.emit('presence:update', { userId: user.id, online: true });
      }
      socket.emit('presence:snapshot', Array.from(onlineSockets.keys()));
    }

    socket.on('chat:join', async (chatId: string) => {
      if (!user || typeof chatId !== 'string') return;
      const chat = await db.chats.findById(chatId);
      if (!chat || !chat.participants.includes(user.id)) return;
      socket.join(`chat:${chatId}`);
    });

    socket.on('chat:leave', (chatId: string) => {
      if (typeof chatId !== 'string') return;
      socket.leave(`chat:${chatId}`);
    });

    socket.on('typing:start', async (chatId: string) => {
      if (!user || typeof chatId !== 'string') return;
      const chat = await db.chats.findById(chatId);
      if (!chat || !chat.participants.includes(user.id)) return;
      socket.to(`chat:${chatId}`).emit('typing:update', {
        chatId,
        userId: user.id,
        typing: true,
      });
    });

    socket.on('typing:stop', async (chatId: string) => {
      if (!user || typeof chatId !== 'string') return;
      socket.to(`chat:${chatId}`).emit('typing:update', {
        chatId,
        userId: user.id,
        typing: false,
      });
    });

    socket.on('live:join', async (sessionId: string) => {
      if (typeof sessionId !== 'string') return;
      socket.join(`live:${sessionId}`);
      if (user) {
        const viewers =
          liveRoomViewers.get(sessionId) ||
          new Map<string, { id: string; name: string; username: string }>();
        viewers.set(user.id, { id: user.id, name: user.name, username: user.username });
        liveRoomViewers.set(sessionId, viewers);
        io?.to(`live:${sessionId}`).emit('live:viewers', {
          sessionId,
          viewers: Array.from(viewers.values()),
          count: viewers.size,
        });
      }
    });

    socket.on('live:leave', (sessionId: string) => {
      if (typeof sessionId !== 'string') return;
      socket.leave(`live:${sessionId}`);
      if (user) {
        const viewers = liveRoomViewers.get(sessionId);
        if (viewers) {
          viewers.delete(user.id);
          io?.to(`live:${sessionId}`).emit('live:viewers', {
            sessionId,
            viewers: Array.from(viewers.values()),
            count: viewers.size,
          });
        }
      }
    });

    socket.on('live:chat', async (payload: { sessionId: string; text: string }) => {
      if (!user || !payload?.sessionId || typeof payload.text !== 'string') return;
      const text = payload.text.trim().slice(0, 400);
      if (!text) return;
      io?.to(`live:${payload.sessionId}`).emit('live:chat', {
        id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sessionId: payload.sessionId,
        userId: user.id,
        name: user.name,
        username: user.username,
        text,
        createdAt: new Date().toISOString(),
      });
    });

    socket.on('live:hand', (payload: { sessionId: string; raised: boolean }) => {
      if (!user || !payload?.sessionId) return;
      io?.to(`live:${payload.sessionId}`).emit('live:hand', {
        sessionId: payload.sessionId,
        userId: user.id,
        name: user.name,
        raised: Boolean(payload.raised),
      });
    });

    socket.on('disconnect', async () => {
      if (!user) return;
      const set = onlineSockets.get(user.id);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineSockets.delete(user.id);
          await db.users.updateById(user.id, { lastSeenAt: new Date().toISOString() });
          if (user.showOnlineStatus) {
            io?.emit('presence:update', { userId: user.id, online: false });
          }
        }
      }
      // Clean up live room presence
      for (const [sessionId, viewers] of liveRoomViewers.entries()) {
        if (viewers.delete(user.id)) {
          io?.to(`live:${sessionId}`).emit('live:viewers', {
            sessionId,
            viewers: Array.from(viewers.values()),
            count: viewers.size,
          });
        }
      }
    });
  });

  return io;
}
