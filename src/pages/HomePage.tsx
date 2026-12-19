import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, CalendarClock, Plus, Megaphone, HandHelping } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { PostCard } from '../components/PostCard.tsx';
import { api } from '../lib/api.ts';
import { categoryLabel, formatSchedule } from '../lib/format.ts';
import type {
  AnnouncementItem,
  LearningRequestItem,
  LiveSession,
  PostItem,
  SkillLevel,
} from '../types.ts';

interface HomePageProps {
  initialCategory?: string;
  refreshTick: number;
  onOpenProfile: (userId: string) => void;
  onOpenLive: (sessionId: string) => void;
  onOpenCreate: (tab?: 'skill' | 'ad' | 'live') => void;
  onEditPost: (post: PostItem) => void;
  onReportPost: (post: PostItem) => void;
  onMessageAuthor: (authorId: string) => void;
}

export function HomePage({
  initialCategory = 'all',
  refreshTick,
  onOpenProfile,
  onOpenLive,
  onOpenCreate,
  onEditPost,
  onReportPost,
  onMessageAuthor,
}: HomePageProps) {
  const { categories, user, openAuthModal, socket } = useAuth();
  const { toast } = useToast();

  const [category, setCategory] = useState(initialCategory);
  const [level, setLevel] = useState<'all' | SkillLevel>('all');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [requests, setRequests] = useState<LearningRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);

  // Learning request form
  const [reqSkill, setReqSkill] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [reqTime, setReqTime] = useState('');

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: 'skill', category, level });
      const liveQs = new URLSearchParams({ category });
      const [postRes, liveRes, annRes, reqRes] = await Promise.all([
        api<{ posts: PostItem[] }>(`/api/posts?${qs.toString()}`),
        api<{ sessions: LiveSession[] }>(`/api/live?${liveQs.toString()}`),
        api<{ announcements: AnnouncementItem[] }>('/api/users/announcements'),
        api<{ requests: LearningRequestItem[] }>('/api/users/learning-requests'),
      ]);
      setPosts(postRes.posts);
      setSessions(liveRes.sessions);
      setAnnouncements(annRes.announcements);
      setRequests(reqRes.requests);
    } catch {
      toast('Failed to load feed.', 'error');
    } finally {
      setLoading(false);
    }
  }, [category, level, toast]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed, refreshTick]);

  useEffect(() => {
    if (!socket) return;
    const onLiveStatus = () => loadFeed();
    const onAnnouncement = (ann: AnnouncementItem) => {
      setAnnouncements((prev) => [ann, ...prev].slice(0, 10));
    };
    socket.on('live:status', onLiveStatus);
    socket.on('announcement:new', onAnnouncement);
    return () => {
      socket.off('live:status', onLiveStatus);
      socket.off('announcement:new', onAnnouncement);
    };
  }, [socket, loadFeed]);

  const toggleReminder = async (session: LiveSession) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ reminded: boolean }>(`/api/live/${session.id}/reminder`, {
        method: 'POST',
      });
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? { ...s, remindedByMe: res.reminded } : s))
      );
      toast(res.reminded ? 'Reminder saved.' : 'Reminder removed.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update reminder.', 'error');
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ request: LearningRequestItem }>('/api/users/learning-requests', {
        method: 'POST',
        body: JSON.stringify({
          skill: reqSkill,
          category: category === 'all' ? 'study' : category,
          level: 'Beginner',
          message: reqMessage,
          preferredTime: reqTime,
        }),
      });
      setRequests((prev) => [res.request, ...prev]);
      setReqSkill('');
      setReqMessage('');
      setReqTime('');
      setReqOpen(false);
      toast('Learning request posted!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to post request.', 'error');
    }
  };

  const handleAcceptRequest = async (id: string) => {
    if (!user) return openAuthModal('login');
    try {
      await api(`/api/users/learning-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'accepted' }),
      });
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: 'accepted', teacherId: user.id } : r))
      );
      toast('Accepted learning request! Message them in Chat.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update request.', 'error');
    }
  };

  const liveNow = sessions.filter((s) => s.status === 'live');
  const upcoming = sessions.filter((s) => s.status === 'scheduled');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
      <div className="space-y-5 min-w-0">
        {/* Category Switcher */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[{ slug: 'all', name: 'All' }, ...categories].map((c) => {
            const active = category === c.slug;
            return (
              <button
                key={c.slug}
                onClick={() => setCategory(c.slug)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#5B3FD9] text-white'
                    : 'bg-white dark:bg-[#171522] text-[#4E4963] dark:text-[#BDB7D0] border border-[#EAE8F3] dark:border-[#262338] hover:border-[#C7C0E6]'
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>

        {/* Story-style Live Row */}
        <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display font-semibold text-sm text-[#14121E] dark:text-[#F4F3F8]">
                Live & Upcoming Circles
              </h2>
              <p className="text-xs text-[#6E6982] dark:text-[#9892AD] tabular-nums">
                {liveNow.length} live now · {upcoming.length} upcoming
              </p>
            </div>
            <button
              onClick={() => (user ? onOpenCreate('live') : openAuthModal('login'))}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Go live
            </button>
          </div>

          {sessions.filter((s) => s.status === 'live' || s.status === 'scheduled').length === 0 ? (
            <p className="text-xs text-[#6E6982] py-2">
              No active or scheduled sessions in {categoryLabel(category)} yet. Start one to teach peers!
            </p>
          ) : (
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1 pt-1">
              {sessions
                .filter((s) => s.status === 'live' || s.status === 'scheduled')
                .map((sess) => (
                  <button
                    key={sess.id}
                    onClick={() => onOpenLive(sess.id)}
                    className="flex flex-col items-center gap-1.5 w-[82px] shrink-0 text-center group"
                  >
                    <Avatar
                      name={sess.host?.name || 'Host'}
                      src={sess.host?.avatarUrl}
                      size="lg"
                      liveRing={sess.status === 'live'}
                      upcomingRing={sess.status === 'scheduled'}
                    />
                    <span className="text-xs font-medium text-[#14121E] dark:text-[#F4F3F8] w-full truncate mt-1 group-hover:text-[#5B3FD9] dark:group-hover:text-[#A998FA]">
                      {sess.host?.name.split(' ')[0] || 'Host'}
                    </span>
                    <span className="text-[11px] text-[#6E6982] dark:text-[#9892AD] w-full truncate">
                      {categoryLabel(sess.category)}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </section>

        {/* Level Filter & Create Action */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F0FA] dark:bg-[#1E1B2D]">
            {(['all', 'Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevel(lvl)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  level === lvl
                    ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                    : 'text-[#66617A] dark:text-[#A39EB8]'
                }`}
              >
                {lvl === 'all' ? 'All levels' : lvl}
              </button>
            ))}
          </div>

          <button
            onClick={() => (user ? onOpenCreate('skill') : openAuthModal('login'))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Share a skill
          </button>
        </div>

        {/* Feed Posts */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-64 rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] animate-pulse"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-8 text-center">
            <h3 className="font-display font-semibold text-base">No skill posts here yet</h3>
            <p className="text-sm text-[#6E6982] dark:text-[#9892AD] mt-1">
              Be the first student to share a lesson or swap skills in {categoryLabel(category)}.
            </p>
            <button
              onClick={() => (user ? onOpenCreate('skill') : openAuthModal('login'))}
              className="mt-4 px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium"
            >
              Create first post
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenProfile={onOpenProfile}
                onEdit={onEditPost}
                onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                onReport={onReportPost}
                onMessageAuthor={onMessageAuthor}
              />
            ))}
          </div>
        )}
      </div>

      {/* Contextual Right Rail (Desktop) */}
      <aside className="space-y-5 xl:sticky xl:top-20">
        {/* Announcements */}
        {announcements.length > 0 && (
          <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <Megaphone className="w-4 h-4 text-[#5B3FD9] dark:text-[#A998FA]" />
              <span>Campus updates</span>
            </div>
            <div className="space-y-3">
              {announcements.slice(0, 2).map((a) => (
                <div key={a.id} className="border-t border-[#F1EFF8] dark:border-[#242136] pt-2.5 first:border-0 first:pt-0">
                  <p className="text-xs font-semibold text-[#14121E] dark:text-[#F4F3F8]">{a.title}</p>
                  <p className="text-xs text-[#66617A] dark:text-[#A39EB8] mt-1 leading-relaxed">{a.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Upcoming Sessions */}
        <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-display font-semibold">
            <CalendarClock className="w-4 h-4 text-[#D4941A]" />
            <span>Upcoming sessions</span>
          </div>
          {upcoming.length === 0 ? (
            <p className="text-xs text-[#6E6982]">No upcoming sessions scheduled yet.</p>
          ) : (
            <div className="divide-y divide-[#F1EFF8] dark:divide-[#242136]">
              {upcoming.slice(0, 4).map((sess) => (
                <div key={sess.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                  <button
                    onClick={() => onOpenLive(sess.id)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-xs font-semibold text-[#14121E] dark:text-[#F4F3F8] line-clamp-2 hover:text-[#5B3FD9]">
                      {sess.title}
                    </p>
                    <p className="text-[11px] text-[#6E6982] dark:text-[#9892AD] mt-0.5 tabular-nums">
                      {formatSchedule(sess.scheduledFor)}
                    </p>
                    <p className="text-[11px] text-[#6E6982] dark:text-[#9892AD] truncate">
                      {sess.host?.name} · {categoryLabel(sess.category)}
                    </p>
                  </button>
                  <button
                    onClick={() => toggleReminder(sess)}
                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg shrink-0 ${
                      sess.remindedByMe
                        ? 'bg-[#EFEAFE] text-[#5B3FD9] dark:bg-[#2A224A] dark:text-[#B6A7FF]'
                        : 'text-[#6E6982] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]'
                    }`}
                    title={sess.remindedByMe ? 'Remove reminder' : 'Set reminder'}
                    aria-label={sess.remindedByMe ? 'Remove reminder' : 'Set reminder'}
                  >
                    {sess.remindedByMe ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Learning Requests */}
        <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <HandHelping className="w-4 h-4 text-[#14A383]" />
              <span>Learning requests</span>
            </div>
            <button
              onClick={() => (user ? setReqOpen((o) => !o) : openAuthModal('login'))}
              className="text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
            >
              {reqOpen ? 'Close' : 'Request'}
            </button>
          </div>

          {reqOpen && (
            <form onSubmit={handleSubmitRequest} className="space-y-2 pt-1 pb-2 border-b border-[#F1EFF8] dark:border-[#242136]">
              <input
                required
                value={reqSkill}
                onChange={(e) => setReqSkill(e.target.value)}
                placeholder="Skill you want to learn"
                className="w-full rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-2.5 py-1.5 text-xs"
              />
              <textarea
                required
                rows={2}
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                placeholder="Briefly describe what you need help with"
                className="w-full rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-2.5 py-1.5 text-xs resize-none"
              />
              <input
                value={reqTime}
                onChange={(e) => setReqTime(e.target.value)}
                placeholder="Preferred time (optional)"
                className="w-full rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#5B3FD9] text-white py-1.5 text-xs font-medium"
              >
                Post request
              </button>
            </form>
          )}

          <div className="space-y-3">
            {requests.slice(0, 3).map((r) => (
              <div key={r.id} className="text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#14121E] dark:text-[#F4F3F8] truncate">
                    {r.skill}
                  </span>
                  <span className="text-[11px] text-[#6E6982] capitalize shrink-0">{r.status}</span>
                </div>
                <p className="text-[#66617A] dark:text-[#A39EB8] line-clamp-2">{r.message}</p>
                {r.status === 'open' && user && r.requesterId !== user.id && (
                  <button
                    onClick={() => handleAcceptRequest(r.id)}
                    className="text-[11px] font-medium text-[#14A383] hover:underline"
                  >
                    Offer to teach
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
