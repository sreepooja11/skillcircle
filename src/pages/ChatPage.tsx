import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Send,
  Image as ImageIcon,
  Mic,
  Square,
  ShieldBan,
  Flag,
  Check,
  X,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { ReportModal } from '../components/ReportModal.tsx';
import { api, uploadFile } from '../lib/api.ts';
import { timeAgo } from '../lib/format.ts';
import type { ChatItem, MessageItem } from '../types.ts';

interface ChatPageProps {
  initialChatId?: string;
  onOpenProfile: (userId: string) => void;
}

export function ChatPage({ initialChatId, onOpenProfile }: ChatPageProps) {
  const { user, openAuthModal, socket, onlineUsers, setUnreadMessages } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'inbox' | 'requests'>('inbox');
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>(initialChatId || '');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [typingPeer, setTypingPeer] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: string; label: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const loadChats = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api<{ chats: ChatItem[] }>('/api/chats');
      setChats(res.chats);
      const totalUnread = res.chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
      setUnreadMessages(totalUnread);
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadMessages]);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  useEffect(() => {
    if (initialChatId) setActiveChatId(initialChatId);
  }, [initialChatId]);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const loadMessages = useCallback(
    async (chatId: string) => {
      if (!user || !chatId) return;
      try {
        const res = await api<{ messages: MessageItem[]; isBlocked: boolean }>(
          `/api/chats/${chatId}/messages`
        );
        setMessages(res.messages);
        setIsBlocked(res.isBlocked);
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
        );
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Unable to load conversation.', 'error');
      }
    },
    [user, toast]
  );

  useEffect(() => {
    if (activeChatId) {
      loadMessages(activeChatId);
      socket?.emit('chat:join', activeChatId);
      return () => {
        socket?.emit('chat:leave', activeChatId);
      };
    }
  }, [activeChatId, loadMessages, socket]);

  useEffect(() => {
    if (!socket) return;
    const onNewMessage = (msg: MessageItem) => {
      if (msg.chatId === activeChatId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      }
      loadChats();
    };
    const onTyping = (payload: { chatId: string; userId: string; typing: boolean }) => {
      if (payload.chatId === activeChatId && payload.userId !== user?.id) {
        setTypingPeer(payload.typing);
      }
    };
    const onChatUpdated = () => loadChats();

    socket.on('message:new', onNewMessage);
    socket.on('typing:update', onTyping);
    socket.on('chat:updated', onChatUpdated);
    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('typing:update', onTyping);
      socket.off('chat:updated', onChatUpdated);
    };
  }, [socket, activeChatId, user?.id, loadChats]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-8 text-center">
        <h1 className="font-display font-semibold text-lg">Student Messaging</h1>
        <p className="text-sm text-[#66617A] dark:text-[#A39EB8] mt-1.5">
          Sign in to start real-time conversations, send voice notes, or manage message requests.
        </p>
        <button
          onClick={() => openAuthModal('login')}
          className="mt-4 px-5 py-2.5 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium"
        >
          Sign in to chat
        </button>
      </div>
    );
  }

  const sendMessage = async (payload: {
    type: 'text' | 'image' | 'voice';
    text?: string;
    mediaUrl?: string;
    durationSec?: number;
  }) => {
    if (!activeChat) return;
    try {
      const res = await api<{ message: MessageItem }>(`/api/chats/${activeChat.id}/messages`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
      loadChats();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const body = text;
    setText('');
    socket?.emit('typing:stop', activeChatId);
    await sendMessage({ type: 'text', text: body });
  };

  const handleInputChange = (val: string) => {
    setText(val);
    if (!activeChatId || !socket) return;
    socket.emit('typing:start', activeChatId);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', activeChatId);
    }, 1200);
  };

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadFile(file, file.name, 'chat');
      await sendMessage({ type: 'image', mediaUrl: res.url });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send image.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      recStartRef.current = Date.now();
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setUploading(true);
        try {
          const uploaded = await uploadFile(blob, `voice-${Date.now()}.webm`, 'voice');
          await sendMessage({ type: 'voice', mediaUrl: uploaded.url, durationSec });
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Voice note upload failed.', 'error');
        } finally {
          setUploading(false);
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast('Microphone permission is needed to record voice notes.', 'error');
    }
  };

  const handleRespondRequest = async (chatId: string, action: 'accept' | 'decline') => {
    try {
      await api(`/api/chats/${chatId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      toast(action === 'accept' ? 'Request accepted.' : 'Request declined.');
      await loadChats();
      if (action === 'accept') {
        setTab('inbox');
        setActiveChatId(chatId);
      } else if (activeChatId === chatId) {
        setActiveChatId('');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleToggleBlock = async () => {
    if (!activeChat?.peer) return;
    try {
      const res = await api<{ blocked: boolean }>(`/api/users/${activeChat.peer.id}/block`, {
        method: 'POST',
      });
      setIsBlocked(res.blocked);
      toast(res.blocked ? `${activeChat.peer.name} blocked.` : `${activeChat.peer.name} unblocked.`);
      loadChats();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update block status.', 'error');
    }
  };

  const inboxChats = chats.filter((c) => c.status === 'accepted' || (c.status === 'pending' && c.initiatorId === user.id));
  const requestChats = chats.filter((c) => c.status === 'pending' && c.initiatorId !== user.id);
  const visibleList = tab === 'inbox' ? inboxChats : requestChats;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] overflow-hidden grid grid-cols-1 md:grid-cols-[310px_minmax(0,1fr)] min-h-[calc(100vh-11rem)] max-h-[calc(100vh-9.5rem)]">
      {/* Conversations list */}
      <aside
        className={`border-r border-[#EAE8F3] dark:border-[#262338] flex flex-col ${
          activeChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-[#F1EFF8] dark:border-[#242136]">
          <div className="flex gap-1 p-1 rounded-xl bg-[#F2F0FA] dark:bg-[#1E1B2D]">
            <button
              onClick={() => setTab('inbox')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium tabular-nums ${
                tab === 'inbox'
                  ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                  : 'text-[#66617A] dark:text-[#A39EB8]'
              }`}
            >
              Messages ({inboxChats.length})
            </button>
            <button
              onClick={() => setTab('requests')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium tabular-nums ${
                tab === 'requests'
                  ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                  : 'text-[#66617A] dark:text-[#A39EB8]'
              }`}
            >
              Requests ({requestChats.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F4F2FA] dark:divide-[#211E32]">
          {loading ? (
            <p className="p-4 text-xs text-[#6E6982]">Loading chats...</p>
          ) : visibleList.length === 0 ? (
            <p className="p-5 text-xs text-[#6E6982] text-center">
              {tab === 'inbox'
                ? 'No conversations yet. Message a student from any post or profile.'
                : 'No pending chat requests.'}
            </p>
          ) : (
            visibleList.map((chat) => {
              const online = Boolean(chat.peer && (chat.peer.isOnline || onlineUsers.has(chat.peer.id)));
              return (
                <button
                  key={chat.id}
                  onClick={() => setActiveChatId(chat.id)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors ${
                    chat.id === activeChatId
                      ? 'bg-[#F3F0FD] dark:bg-[#231F36]'
                      : 'hover:bg-[#FAFAFC] dark:hover:bg-[#1C192A]'
                  }`}
                >
                  <Avatar name={chat.peer?.name || 'Student'} src={chat.peer?.avatarUrl} size="sm" online={online} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{chat.peer?.name || 'Student'}</span>
                      <span className="text-[10px] text-[#7A758E] shrink-0 tabular-nums">
                        {timeAgo(chat.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-[#6E6982] dark:text-[#9892AD] truncate">
                        {chat.isBlocked
                          ? 'Blocked conversation'
                          : chat.lastMessageText || 'Say hello'}
                      </span>
                      {chat.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#5B3FD9] text-white text-[10px] font-semibold tabular-nums shrink-0">
                          {chat.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active thread */}
      <section className={`flex flex-col min-h-0 ${activeChat ? 'flex' : 'hidden md:flex'}`}>
        {!activeChat ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <h2 className="font-display font-semibold text-base">Select a conversation</h2>
            <p className="text-xs text-[#6E6982] dark:text-[#9892AD] mt-1 max-w-xs">
              Real-time chat supports text, photos, and voice notes. Blocked students cannot send messages.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#EAE8F3] dark:border-[#262338]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  onClick={() => setActiveChatId('')}
                  className="md:hidden p-1.5 rounded-lg hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => activeChat.peer && onOpenProfile(activeChat.peer.id)}
                  className="flex items-center gap-2.5 text-left min-w-0"
                >
                  <Avatar
                    name={activeChat.peer?.name || 'Student'}
                    src={activeChat.peer?.avatarUrl}
                    size="sm"
                    online={Boolean(
                      activeChat.peer && (activeChat.peer.isOnline || onlineUsers.has(activeChat.peer.id))
                    )}
                  />
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-sm truncate">
                      {activeChat.peer?.name || 'Student'}
                    </p>
                    <p className="text-[11px] text-[#6E6982] dark:text-[#9892AD]">
                      {typingPeer
                        ? 'Typing...'
                        : activeChat.peer && onlineUsers.has(activeChat.peer.id)
                          ? 'Online'
                          : `@${activeChat.peer?.username || 'member'}`}
                    </p>
                  </div>
                </button>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={handleToggleBlock}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#6E6982] hover:bg-[#F3F1FA] dark:hover:bg-[#232034] flex items-center gap-1"
                  title="Block or unblock user"
                >
                  <ShieldBan className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isBlocked ? 'Unblock' : 'Block'}</span>
                </button>
                {activeChat.peer && (
                  <button
                    onClick={() =>
                      setReportTarget({ id: activeChat.peer!.id, label: activeChat.peer!.name })
                    }
                    className="min-h-[36px] px-2 rounded-lg text-xs text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26]"
                    title="Report user"
                    aria-label="Report user"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {activeChat.status === 'pending' && activeChat.initiatorId !== user.id && (
              <div className="px-4 py-3 bg-[#F6F4FC] dark:bg-[#201C33] border-b border-[#E8E6F2] dark:border-[#2C2745] flex items-center justify-between gap-3">
                <p className="text-xs text-[#413A5E] dark:text-[#C8C2E0]">
                  Accept this message request from {activeChat.peer?.name}?
                </p>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => handleRespondRequest(activeChat.id, 'accept')}
                    className="px-3 py-1.5 rounded-lg bg-[#5B3FD9] text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Accept
                  </button>
                  <button
                    onClick={() => handleRespondRequest(activeChat.id, 'decline')}
                    className="px-3 py-1.5 rounded-lg border border-[#DFDCEB] dark:border-[#342F4E] text-xs font-medium flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              </div>
            )}

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAFC] dark:bg-[#11101A]">
              {messages.map((m) => {
                const mine = m.senderId === user.id;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm space-y-1.5 ${
                        mine
                          ? 'bg-[#5B3FD9] text-white rounded-br-md'
                          : 'bg-white dark:bg-[#1A1827] border border-[#E8E6F2] dark:border-[#28253B] text-[#14121E] dark:text-[#F4F3F8] rounded-bl-md'
                      }`}
                    >
                      {m.type === 'image' && m.mediaUrl && (
                        <img
                          src={m.mediaUrl}
                          alt="Shared attachment"
                          referrerPolicy="no-referrer"
                          className="rounded-xl max-h-60 object-cover"
                        />
                      )}
                      {m.type === 'voice' && m.mediaUrl && (
                        <div className="space-y-1">
                          <audio src={m.mediaUrl} controls className="w-56 max-w-full h-9" />
                          {m.durationSec ? (
                            <p className="text-[10px] opacity-80 tabular-nums">Voice note · {m.durationSec}s</p>
                          ) : null}
                        </div>
                      )}
                      {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                      <p className={`text-[10px] tabular-nums ${mine ? 'text-white/70 text-right' : 'text-[#7A758E]'}`}>
                        {timeAgo(m.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            {isBlocked ? (
              <div className="p-3.5 text-center text-xs text-[#A82752] dark:text-[#F8BDCE] bg-[#FFF2F6] dark:bg-[#351B26] border-t border-[#F6CBD8] dark:border-[#5D2E3F]">
                Messaging is unavailable because a block is active between these accounts.
              </div>
            ) : (
              <form
                onSubmit={handleSendText}
                className="p-3 border-t border-[#EAE8F3] dark:border-[#262338] flex items-center gap-2 bg-white dark:bg-[#171522]"
              >
                <label
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#66617A] hover:bg-[#F3F1FA] dark:hover:bg-[#232034] cursor-pointer shrink-0"
                  title="Send image"
                >
                  <ImageIcon className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={toggleVoiceRecording}
                  disabled={uploading}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl shrink-0 transition-colors ${
                    recording
                      ? 'bg-[#E1497A] text-white'
                      : 'text-[#66617A] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]'
                  }`}
                  title={recording ? 'Stop and send voice note' : 'Record voice note'}
                  aria-label={recording ? 'Stop recording' : 'Record voice note'}
                >
                  {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={text}
                  onChange={(e) => handleInputChange(e.target.value)}
                  placeholder={uploading ? 'Uploading attachment...' : 'Type a message...'}
                  className="flex-1 min-w-0 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />

                <button
                  type="submit"
                  disabled={!text.trim() || uploading}
                  className="min-h-[40px] px-4 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </section>

      {reportTarget && (
        <ReportModal
          targetType="user"
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
