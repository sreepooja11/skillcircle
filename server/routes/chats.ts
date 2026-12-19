import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.ts';
import { isSafeMediaUrl, requireAuth, sanitizePublicUser } from '../middleware/auth.ts';
import { createNotification, isBlockedBetween } from '../services/helpers.ts';
import { emitToChat, emitToUser, getOnlineUserIds } from '../socket.ts';

export const chatsRouter = Router();

function sortedPair(a: string, b: string): string[] {
  return [a, b].sort();
}

chatsRouter.get('/', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const onlineSet = getOnlineUserIds();
  const [chats, users] = await Promise.all([
    db.chats.find((c) => c.participants.includes(userId)),
    db.users.all(),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));

  chats.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());

  const enriched = await Promise.all(
    chats.map(async (c) => {
      const peerId = c.participants.find((id) => id !== userId) || '';
      const peer = userMap.get(peerId);
      const blocked = peerId ? await isBlockedBetween(userId, peerId) : false;
      return {
        ...c,
        unreadCount: c.unreadBy?.[userId] || 0,
        isBlocked: blocked,
        peer: peer
          ? {
              ...sanitizePublicUser(peer, userId),
              isOnline: Boolean(onlineSet.has(peer.id) && peer.privacy?.showOnlineStatus !== false),
            }
          : null,
      };
    })
  );

  res.json({ chats: enriched });
});

chatsRouter.post('/start', requireAuth, async (req, res) => {
  const peerId = String(req.body?.peerId || '').trim();
  if (!peerId || peerId === req.user!.id) {
    return res.status(400).json({ error: 'Select another student to message.' });
  }
  const peer = await db.users.findById(peerId);
  if (!peer || peer.accountDisabled) {
    return res.status(404).json({ error: 'Student not found.' });
  }
  if (await isBlockedBetween(req.user!.id, peerId)) {
    return res.status(403).json({ error: 'Messaging is disabled because one of you has blocked the other.' });
  }

  const pair = sortedPair(req.user!.id, peerId);
  let chat = await db.chats.findOne(
    (c) => c.participants.length === 2 && c.participants[0] === pair[0] && c.participants[1] === pair[1]
  );

  if (!chat) {
    const followsPeer = await db.follows.findOne(
      (f) => f.followerId === peerId && f.followingId === req.user!.id
    );
    const autoAccept =
      peer.privacy?.allowMessagesFrom === 'everyone' ||
      (peer.privacy?.allowMessagesFrom === 'followers' && Boolean(followsPeer));

    chat = await db.chats.insert(
      {
        participants: pair,
        initiatorId: req.user!.id,
        status: autoAccept ? 'accepted' : 'pending',
        lastMessageText: '',
        lastMessageType: 'text',
        lastMessageAt: new Date().toISOString(),
        lastMessageBy: '',
        unreadBy: { [req.user!.id]: 0, [peerId]: 0 },
      },
      'cht'
    );

    if (!autoAccept) {
      await createNotification({
        userId: peerId,
        actorId: req.user!.id,
        type: 'chat_request',
        title: `Message request from ${req.user!.name}`,
        body: `@${req.user!.username} wants to connect with you.`,
        linkType: 'chat',
        linkId: chat.id,
      });
    }
  }

  const onlineSet = getOnlineUserIds();
  res.json({
    chat: {
      ...chat,
      unreadCount: chat.unreadBy?.[req.user!.id] || 0,
      isBlocked: false,
      peer: {
        ...sanitizePublicUser(peer, req.user!.id),
        isOnline: Boolean(onlineSet.has(peer.id) && peer.privacy?.showOnlineStatus !== false),
      },
    },
  });
});

chatsRouter.post('/:id/respond', requireAuth, async (req, res) => {
  const action = String(req.body?.action || '');
  if (!['accept', 'decline'].includes(action)) {
    return res.status(400).json({ error: 'Choose accept or decline.' });
  }
  const chat = await db.chats.findById(req.params.id);
  if (!chat || !chat.participants.includes(req.user!.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  if (chat.initiatorId === req.user!.id) {
    return res.status(400).json({ error: 'Only the recipient can respond to a message request.' });
  }
  const status = action === 'accept' ? 'accepted' : 'declined';
  const updated = await db.chats.updateById(chat.id, { status });
  emitToUser(chat.initiatorId, 'chat:updated', { chatId: chat.id, status });
  res.json({ chat: updated });
});

chatsRouter.get('/:id/messages', requireAuth, async (req, res) => {
  const chat = await db.chats.findById(req.params.id);
  if (!chat || !chat.participants.includes(req.user!.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const messages = await db.messages.find((m) => m.chatId === chat.id);
  messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  // Mark unread messages as read for this user
  const unreadBy = { ...(chat.unreadBy || {}), [req.user!.id]: 0 };
  await db.chats.updateById(chat.id, { unreadBy });

  const peerId = chat.participants.find((id) => id !== req.user!.id) || '';
  const blocked = peerId ? await isBlockedBetween(req.user!.id, peerId) : false;

  res.json({ messages, isBlocked: blocked });
});

chatsRouter.post('/:id/messages', requireAuth, async (req, res) => {
  const chat = await db.chats.findById(req.params.id);
  if (!chat || !chat.participants.includes(req.user!.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  if (chat.status === 'declined') {
    return res.status(403).json({ error: 'This message request was declined.' });
  }

  const recipientId = chat.participants.find((id) => id !== req.user!.id) || '';
  if (await isBlockedBetween(req.user!.id, recipientId)) {
    return res.status(403).json({ error: 'Blocked users cannot send messages in this conversation.' });
  }

  const schema = z.object({
    type: z.enum(['text', 'image', 'voice']).default('text'),
    text: z.string().trim().max(2000).optional(),
    mediaUrl: z.string().trim().max(600).optional(),
    durationSec: z.number().min(0).max(600).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
  }
  const d = parsed.data;
  if (d.type === 'text' && !d.text) {
    return res.status(400).json({ error: 'Type a message before sending.' });
  }
  if ((d.type === 'image' || d.type === 'voice') && (!d.mediaUrl || !isSafeMediaUrl(d.mediaUrl))) {
    return res.status(400).json({ error: 'Upload a valid media file first.' });
  }

  const msg = await db.messages.insert(
    {
      chatId: chat.id,
      senderId: req.user!.id,
      recipientId,
      type: d.type,
      text: d.text || '',
      mediaUrl: d.mediaUrl || '',
      durationSec: d.durationSec,
      readBy: [req.user!.id],
    },
    'msg'
  );

  const preview =
    d.type === 'text'
      ? (d.text || '').slice(0, 120)
      : d.type === 'image'
        ? 'Sent an image'
        : 'Sent a voice note';

  const nextUnread = {
    ...(chat.unreadBy || {}),
    [req.user!.id]: 0,
    [recipientId]: (chat.unreadBy?.[recipientId] || 0) + 1,
  };

  await db.chats.updateById(chat.id, {
    lastMessageText: preview,
    lastMessageType: d.type,
    lastMessageAt: msg.createdAt,
    lastMessageBy: req.user!.id,
    unreadBy: nextUnread,
  });

  emitToChat(chat.id, 'message:new', msg);
  emitToUser(recipientId, 'chat:updated', {
    chatId: chat.id,
    lastMessageText: preview,
    lastMessageAt: msg.createdAt,
    unreadCount: nextUnread[recipientId],
    message: msg,
  });

  await createNotification({
    userId: recipientId,
    actorId: req.user!.id,
    type: 'message',
    title: req.user!.name,
    body: preview,
    linkType: 'chat',
    linkId: chat.id,
  });

  res.status(201).json({ message: msg });
});
