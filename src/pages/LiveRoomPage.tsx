import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Radio,
  Bell,
  BellOff,
  Hand,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Upload,
  UserPlus,
  UserCheck,
  Users,
} from 'lucide-react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { api, uploadFile } from '../lib/api.ts';
import { categoryLabel, formatSchedule } from '../lib/format.ts';
import type { LiveSession } from '../types.ts';

interface LiveRoomPageProps {
  sessionId: string;
  onBack: () => void;
  onOpenProfile: (userId: string) => void;
}

interface LiveChatLine {
  id: string;
  userId: string;
  name: string;
  username: string;
  text: string;
  createdAt: string;
}

export function LiveRoomPage({ sessionId, onBack, onOpenProfile }: LiveRoomPageProps) {
  const { user, openAuthModal, socket } = useAuth();
  const { toast } = useToast();

  const [session, setSession] = useState<LiveSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewers, setViewers] = useState<Array<{ id: string; name: string; username: string }>>([]);
  const [chatLines, setChatLines] = useState<LiveChatLine[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [handRaised, setHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Record<string, string>>({});

  // Real LiveKit WebRTC state
  const [lkStatus, setLkStatus] = useState<'idle' | 'connecting' | 'connected' | 'unconfigured' | 'error'>('idle');
  const [lkError, setLkError] = useState('');
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);

  // Technical failure / recording publish state
  const [techOpen, setTechOpen] = useState(false);
  const [techReason, setTechReason] = useState('');
  const [uploadingRec, setUploadingRec] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ session: LiveSession }>(`/api/live/${sessionId}`);
      setSession(res.session);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('live:join', sessionId);

    const onViewers = (p: { sessionId: string; viewers: Array<{ id: string; name: string; username: string }> }) => {
      if (p.sessionId === sessionId) setViewers(p.viewers);
    };
    const onChat = (line: LiveChatLine & { sessionId: string }) => {
      if (line.sessionId === sessionId) {
        setChatLines((prev) => (prev.some((x) => x.id === line.id) ? prev : [...prev.slice(-150), line]));
      }
    };
    const onHand = (p: { sessionId: string; userId: string; name: string; raised: boolean }) => {
      if (p.sessionId !== sessionId) return;
      setRaisedHands((prev) => {
        const next = { ...prev };
        if (p.raised) next[p.userId] = p.name;
        else delete next[p.userId];
        return next;
      });
    };
    const onStatus = (p: { sessionId: string; status: LiveSession['status'] }) => {
      if (p.sessionId === sessionId) {
        setSession((prev) => (prev ? { ...prev, status: p.status } : prev));
      }
    };

    socket.on('live:viewers', onViewers);
    socket.on('live:chat', onChat);
    socket.on('live:hand', onHand);
    socket.on('live:status', onStatus);

    return () => {
      socket.emit('live:leave', sessionId);
      socket.off('live:viewers', onViewers);
      socket.off('live:chat', onChat);
      socket.off('live:hand', onHand);
      socket.off('live:status', onStatus);
    };
  }, [socket, sessionId]);

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
      roomRef.current = null;
    };
  }, []);

  const connectLiveKit = async () => {
    if (!user) return openAuthModal('login');
    setLkStatus('connecting');
    setLkError('');
    try {
      const tokenRes = await api<{
        configured: boolean;
        url?: string;
        token?: string;
      }>(`/api/live/${sessionId}/token`, { method: 'POST' });

      if (!tokenRes.configured || !tokenRes.url || !tokenRes.token) {
        setLkStatus('unconfigured');
        return;
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Video || track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.className = 'w-full h-full object-cover rounded-xl';
          mediaContainerRef.current?.appendChild(el);
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
      });
      room.on(RoomEvent.Disconnected, () => {
        setLkStatus('idle');
        setCamOn(false);
        setMicOn(false);
      });

      await room.connect(tokenRes.url, tokenRes.token);
      roomRef.current = room;
      setLkStatus('connected');
      toast('Connected to LiveKit room.', 'success');
    } catch (err) {
      setLkStatus('error');
      setLkError(err instanceof Error ? err.message : 'Unable to join LiveKit room.');
    }
  };

  const toggleCam = async () => {
    if (!roomRef.current) return;
    const next = !camOn;
    await roomRef.current.localParticipant.setCameraEnabled(next);
    setCamOn(next);
  };

  const toggleMic = async () => {
    if (!roomRef.current) return;
    const next = !micOn;
    await roomRef.current.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  };

  const changeStatus = async (status: 'live' | 'ended') => {
    try {
      await api(`/api/live/${sessionId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setSession((prev) => (prev ? { ...prev, status } : prev));
      toast(status === 'live' ? 'Session is now live.' : 'Session ended.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update session.', 'error');
    }
  };

  const toggleReminder = async () => {
    if (!user) return openAuthModal('login');
    const res = await api<{ reminded: boolean }>(`/api/live/${sessionId}/reminder`, { method: 'POST' });
    setSession((prev) => (prev ? { ...prev, remindedByMe: res.reminded } : prev));
    toast(res.reminded ? 'Reminder saved.' : 'Reminder removed.');
  };

  const toggleSubscribe = async () => {
    if (!user) return openAuthModal('login');
    if (!session?.hostId) return;
    const res = await api<{ subscribed: boolean }>(`/api/live/creators/${session.hostId}/subscribe`, {
      method: 'POST',
    });
    setSession((prev) => (prev ? { ...prev, subscribedToHost: res.subscribed } : prev));
    toast(res.subscribed ? 'Subscribed to host live alerts.' : 'Unsubscribed.');
  };

  const toggleConsent = async () => {
    if (!user || !session) return openAuthModal('login');
    const next = !session.hasConsented;
    const res = await api<{ consented: boolean; consentCount: number }>(`/api/live/${sessionId}/consent`, {
      method: 'POST',
      body: JSON.stringify({ consent: next }),
    });
    setSession((prev) => (prev ? { ...prev, hasConsented: res.consented } : prev));
    toast(next ? 'Recording consent recorded.' : 'Recording consent withdrawn.');
  };

  const handleUploadRecording = async (file: File) => {
    setUploadingRec(true);
    try {
      const up = await uploadFile(file, file.name, 'recordings');
      await api(`/api/live/${sessionId}/recording`, {
        method: 'POST',
        body: JSON.stringify({ recordingUrl: up.url, publish: true }),
      });
      setSession((prev) => (prev ? { ...prev, recordingUrl: up.url, recordingPublished: true } : prev));
      toast('Recording published with consent.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to publish recording.', 'error');
    } finally {
      setUploadingRec(false);
    }
  };

  const submitTechFailure = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/users/appeals', {
        method: 'POST',
        body: JSON.stringify({
          type: 'technical_failure',
          sessionId,
          reason: techReason,
        }),
      });
      setSession((prev) =>
        prev ? { ...prev, technicalFailureRequested: true, technicalFailureStatus: 'pending' } : prev
      );
      setTechOpen(false);
      setTechReason('');
      toast('Technical-failure review requested.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not submit review.', 'error');
    }
  };

  const sendLiveChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    if (!chatInput.trim()) return;
    socket?.emit('live:chat', { sessionId, text: chatInput.trim() });
    setChatInput('');
  };

  const toggleHand = () => {
    if (!user) return openAuthModal('login');
    const next = !handRaised;
    setHandRaised(next);
    socket?.emit('live:hand', { sessionId, raised: next });
  };

  if (loading) return <p className="text-sm text-[#6E6982] py-8">Loading live studio...</p>;
  if (!session) return <p className="text-sm text-[#6E6982] py-8">Live session not found.</p>;

  const isHost = user?.id === session.hostId;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#565169] dark:text-[#B6B1C9] hover:text-[#14121E] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" /> Back to feed
        </button>
        <div className="flex items-center gap-2 text-xs tabular-nums text-[#6E6982]">
          <Users className="w-3.5 h-3.5" />
          <span>{viewers.length} in room</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="space-y-4">
          {/* Live Stage */}
          <div className="rounded-2xl overflow-hidden bg-[#12101C] border border-[#2A2640] aspect-video relative flex items-center justify-center">
            {session.recordingPublished && session.recordingUrl && session.status === 'ended' ? (
              <video src={session.recordingUrl} controls className="w-full h-full object-contain bg-black" />
            ) : lkStatus === 'connected' ? (
              <div ref={mediaContainerRef} className="w-full h-full grid grid-cols-1 sm:grid-cols-2 gap-2 p-2" />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center">
                {session.thumbnailUrl && (
                  <img
                    src={session.thumbnailUrl}
                    alt={session.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                )}
                <div className="relative z-10 text-center max-w-md px-6 space-y-3 text-white">
                  {lkStatus === 'unconfigured' ? (
                    <>
                      <p className="font-display font-semibold text-base">
                        LiveKit credentials required for live video
                      </p>
                      <p className="text-xs text-white/80 leading-relaxed">
                        Set <code className="font-mono bg-white/10 px-1.5 py-0.5 rounded">LIVEKIT_URL</code>,{' '}
                        <code className="font-mono bg-white/10 px-1.5 py-0.5 rounded">LIVEKIT_API_KEY</code>, and{' '}
                        <code className="font-mono bg-white/10 px-1.5 py-0.5 rounded">LIVEKIT_API_SECRET</code> in your server environment to enable live WebRTC audio/video. Live room chat, attendance, and raise-hand remain active below.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#F68FAF]">
                        <Radio className="w-4 h-4" />
                        <span>{session.status === 'live' ? 'Live classroom' : session.status}</span>
                      </div>
                      <h2 className="font-display font-semibold text-lg sm:text-xl text-balance">
                        {session.title}
                      </h2>
                      <p className="text-xs text-white/75">{formatSchedule(session.scheduledFor)}</p>
                      {session.status !== 'ended' && session.status !== 'missed' && (
                        <button
                          onClick={connectLiveKit}
                          disabled={lkStatus === 'connecting'}
                          className="mt-2 px-5 py-2.5 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-sm font-medium"
                        >
                          {lkStatus === 'connecting' ? 'Connecting...' : 'Join LiveKit stream'}
                        </button>
                      )}
                      {lkError && <p className="text-xs text-[#F9B4CB]">{lkError}</p>}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              {lkStatus === 'connected' && (
                <>
                  <button
                    onClick={toggleMic}
                    className={`px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 ${
                      micOn ? 'bg-[#14A383] text-white' : 'bg-[#F3F1FA] dark:bg-[#232034]'
                    }`}
                  >
                    {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    <span>{micOn ? 'Mic on' : 'Muted'}</span>
                  </button>
                  <button
                    onClick={toggleCam}
                    className={`px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 ${
                      camOn ? 'bg-[#14A383] text-white' : 'bg-[#F3F1FA] dark:bg-[#232034]'
                    }`}
                  >
                    {camOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                    <span>{camOn ? 'Camera on' : 'Camera off'}</span>
                  </button>
                </>
              )}

              <button
                onClick={toggleHand}
                className={`px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 ${
                  handRaised
                    ? 'bg-[#D4941A] text-white'
                    : 'border border-[#DFDCEB] dark:border-[#2E2A44] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{handRaised ? 'Lower hand' : 'Raise hand'}</span>
              </button>

              {!isHost && session.status === 'scheduled' && (
                <button
                  onClick={toggleReminder}
                  className="px-3 py-2 rounded-xl text-xs font-medium border border-[#DFDCEB] dark:border-[#2E2A44] inline-flex items-center gap-1.5"
                >
                  {session.remindedByMe ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                  <span>{session.remindedByMe ? 'Reminder set' : 'Remind me'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isHost && session.status === 'scheduled' && (
                <button
                  onClick={() => changeStatus('live')}
                  className="px-3.5 py-2 rounded-xl bg-[#E1497A] hover:bg-[#C93667] text-white text-xs font-medium"
                >
                  Start live
                </button>
              )}
              {isHost && session.status === 'live' && (
                <button
                  onClick={() => changeStatus('ended')}
                  className="px-3.5 py-2 rounded-xl bg-[#14121E] dark:bg-white text-white dark:text-[#14121E] text-xs font-medium"
                >
                  End session
                </button>
              )}
              {isHost && session.status === 'ended' && session.recordWithConsent && !session.recordingPublished && (
                <label className="px-3.5 py-2 rounded-xl bg-[#5B3FD9] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingRec ? 'Publishing...' : 'Publish recording'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadRecording(f);
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Session Info & Consent */}
          <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <button onClick={() => session.host && onOpenProfile(session.host.id)}>
                  <Avatar name={session.host?.name || 'Host'} src={session.host?.avatarUrl} size="md" />
                </button>
                <div>
                  <h1 className="font-display font-semibold text-base sm:text-lg">{session.title}</h1>
                  <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
                    {session.host?.name} · {categoryLabel(session.category)} · {session.level}
                  </p>
                </div>
              </div>
              {!isHost && session.host && (
                <button
                  onClick={toggleSubscribe}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 ${
                    session.subscribedToHost
                      ? 'bg-[#EFEAFE] text-[#5B3FD9] dark:bg-[#2A224A] dark:text-[#B6A7FF]'
                      : 'border border-[#DFDCEB] dark:border-[#2E2A44]'
                  }`}
                >
                  {session.subscribedToHost ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  <span>{session.subscribedToHost ? 'Subscribed' : 'Subscribe'}</span>
                </button>
              )}
            </div>

            {session.description && (
              <p className="text-sm text-[#464159] dark:text-[#C5C0D6] leading-relaxed">
                {session.description}
              </p>
            )}

            {session.recordWithConsent && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F1EFF8] dark:border-[#242136] text-xs">
                <span className="text-[#565169] dark:text-[#B6B1C9]">
                  Recording consent enabled ({session.consentParticipantIds.length} opted in).
                </span>
                <button
                  onClick={toggleConsent}
                  className="font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
                >
                  {session.hasConsented ? 'Withdraw consent' : 'Give consent'}
                </button>
              </div>
            )}

            {isHost && (session.status === 'missed' || session.status === 'ended') && (
              <div className="pt-2 border-t border-[#F1EFF8] dark:border-[#242136] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#8E610C] dark:text-[#F4D18C]">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>
                      {session.technicalFailureRequested
                        ? `Technical-failure review: ${session.technicalFailureStatus}`
                        : 'Experienced an internet or device outage?'}
                    </span>
                  </span>
                  {!session.technicalFailureRequested && (
                    <button
                      onClick={() => setTechOpen((o) => !o)}
                      className="font-medium text-[#5B3FD9] hover:underline"
                    >
                      Request review
                    </button>
                  )}
                </div>
                {techOpen && (
                  <form onSubmit={submitTechFailure} className="space-y-2">
                    <textarea
                      required
                      minLength={10}
                      rows={2}
                      value={techReason}
                      onChange={(e) => setTechReason(e.target.value)}
                      placeholder="Explain the technical issue so admins can review this session..."
                      className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#5B3FD9] text-white text-xs font-medium"
                    >
                      Submit review
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Real-time Room Chat */}
        <aside className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] flex flex-col h-[520px] lg:h-[600px]">
          <div className="px-4 py-3 border-b border-[#EAE8F3] dark:border-[#262338]">
            <h2 className="font-display font-semibold text-sm">Live room chat</h2>
            {Object.keys(raisedHands).length > 0 && (
              <p className="text-[11px] text-[#D4941A] mt-1">
                Hands raised: {Object.values(raisedHands).join(', ')}
              </p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            {chatLines.length === 0 ? (
              <p className="text-[#6E6982] text-center py-6">
                Welcome to the live chat. Ask a question or greet the host.
              </p>
            ) : (
              chatLines.map((line) => (
                <div key={line.id} className="space-y-0.5">
                  <span className="font-semibold text-[#5B3FD9] dark:text-[#A998FA]">{line.name}: </span>
                  <span className="text-[#3A354C] dark:text-[#D5D0E4]">{line.text}</span>
                </div>
              ))
            )}
          </div>

          <form onSubmit={sendLiveChat} className="p-3 border-t border-[#EAE8F3] dark:border-[#262338] flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={user ? 'Ask a question...' : 'Sign in to chat...'}
              onFocus={() => {
                if (!user) openAuthModal('login');
              }}
              className="flex-1 min-w-0 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl bg-[#5B3FD9] text-white"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
