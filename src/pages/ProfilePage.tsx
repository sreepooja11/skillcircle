import React, { useCallback, useEffect, useState } from 'react';
import {
  Star,
  Bookmark,
  MessageSquare,
  Settings as SettingsIcon,
  ShieldBan,
  Flag,
  Radio,
  AlertTriangle,
  CalendarClock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { PostCard } from '../components/PostCard.tsx';
import { ReportModal } from '../components/ReportModal.tsx';
import { api } from '../lib/api.ts';
import { categoryLabel, formatSchedule, timeAgo } from '../lib/format.ts';
import type { LiveSession, PostItem, ReviewItem, User } from '../types.ts';

interface ProfilePageProps {
  userId?: string;
  onOpenProfile: (userId: string) => void;
  onOpenLive: (sessionId: string) => void;
  onOpenSettings: () => void;
  onMessageAuthor: (authorId: string) => void;
  onEditPost: (post: PostItem) => void;
}

export function ProfilePage({
  userId,
  onOpenProfile,
  onOpenLive,
  onOpenSettings,
  onMessageAuthor,
  onEditPost,
}: ProfilePageProps) {
  const { user, openAuthModal, onlineUsers } = useAuth();
  const { toast } = useToast();

  const targetId = userId || user?.id || '';
  const isSelf = Boolean(user && targetId === user.id);

  const [profile, setProfile] = useState<User | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<Array<{ savedId: string; post: PostItem }>>([]);
  const [savedSkills, setSavedSkills] = useState<Array<{ savedId: string; skill: string }>>([]);
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);

  const [tab, setTab] = useState<'posts' | 'live' | 'reviews' | 'saved'>('posts');
  const [loading, setLoading] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);

  // Review composer
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // Appeal composer
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');

  const loadProfile = useCallback(async () => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api<{
        profile: User;
        isBlockedByMe: boolean;
        posts: PostItem[];
        liveSessions: LiveSession[];
        reviews: ReviewItem[];
      }>(`/api/users/${targetId}`);
      setProfile(data.profile);
      setIsBlockedByMe(data.isBlockedByMe);
      setPosts(data.posts);
      setLiveSessions(data.liveSessions);
      setReviews(data.reviews);

      if (user && targetId === user.id) {
        const saved = await api<{
          savedPosts: Array<{ savedId: string; post: PostItem }>;
          savedSkills: Array<{ savedId: string; skill: string }>;
        }>('/api/users/me/saved');
        setSavedPosts(saved.savedPosts);
        setSavedSkills(saved.savedSkills);
      }
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [targetId, user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (!targetId && !user) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-8 text-center">
        <h1 className="font-display font-semibold text-lg">Your SkillCircle Profile</h1>
        <p className="text-sm text-[#66617A] dark:text-[#A39EB8] mt-1.5">
          Sign in or create an account to showcase skills, host live classes, and save posts privately.
        </p>
        <div className="flex justify-center gap-2 mt-4">
          <button
            onClick={() => openAuthModal('login')}
            className="px-4 py-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-sm font-medium"
          >
            Sign in
          </button>
          <button
            onClick={() => openAuthModal('signup')}
            className="px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium"
          >
            Create account
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return <p className="text-sm text-[#6E6982] py-8">Loading profile...</p>;
  }

  if (!profile) {
    return <p className="text-sm text-[#6E6982] py-8">Student profile not found.</p>;
  }

  const handleFollow = async () => {
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ following: boolean; followersCount: number }>(
        `/api/users/${profile.id}/follow`,
        { method: 'POST' }
      );
      setProfile((prev) =>
        prev ? { ...prev, isFollowing: res.following, followersCount: res.followersCount } : prev
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to follow.', 'error');
    }
  };

  const handleBlock = async () => {
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ blocked: boolean }>(`/api/users/${profile.id}/block`, { method: 'POST' });
      setIsBlockedByMe(res.blocked);
      toast(res.blocked ? 'User blocked.' : 'User unblocked.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleSaveSkill = async (skill: string) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ saved: boolean }>('/api/users/me/saved-skills', {
        method: 'POST',
        body: JSON.stringify({ skill }),
      });
      toast(res.saved ? `Saved "${skill}" to your skills.` : `Removed "${skill}".`);
      if (isSelf) loadProfile();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save skill.', 'error');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ review: ReviewItem }>(`/api/users/${profile.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: reviewText }),
      });
      setReviews((prev) => [res.review, ...prev]);
      setReviewText('');
      toast('Review published!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not post review.', 'error');
    }
  };

  const handleAppealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/users/appeals', {
        method: 'POST',
        body: JSON.stringify({ type: 'suspension_appeal', reason: appealReason }),
      });
      toast('Appeal submitted to administrators for review.', 'success');
      setAppealOpen(false);
      setAppealReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit appeal.', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Profile Header Card */}
      <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Avatar
              name={profile.name}
              src={profile.avatarUrl}
              size="xl"
              online={Boolean(profile.isOnline || onlineUsers.has(profile.id))}
            />
            <div className="space-y-1">
              <h1 className="font-display font-semibold text-xl">{profile.name}</h1>
              <p className="text-xs sm:text-sm text-[#6E6982] dark:text-[#9892AD]">
                @{profile.username}
                {profile.emailVerified ? ' · Verified' : ''}
              </p>
              {(profile.college || profile.branch || profile.year) && (
                <p className="text-xs text-[#565169] dark:text-[#B6B1C9]">
                  {[profile.college, profile.branch, profile.year].filter(Boolean).join(' · ')}
                </p>
              )}
              <div className="flex items-center gap-4 pt-1 text-xs tabular-nums">
                <span>
                  <strong className="font-semibold text-[#14121E] dark:text-white">
                    {profile.followersCount || 0}
                  </strong>{' '}
                  followers
                </span>
                <span>
                  <strong className="font-semibold text-[#14121E] dark:text-white">
                    {profile.followingCount || 0}
                  </strong>{' '}
                  following
                </span>
                <span>
                  <strong className="font-semibold text-[#14121E] dark:text-white">
                    {profile.postsCount || posts.length}
                  </strong>{' '}
                  posts
                </span>
                {(profile.ratingCount || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#D4941A]">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <strong>{profile.ratingAvg}</strong> ({profile.ratingCount})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isSelf ? (
              <button
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-sm font-medium hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              >
                <SettingsIcon className="w-4 h-4" /> Settings
              </button>
            ) : (
              <>
                <button
                  onClick={handleFollow}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                    profile.isFollowing
                      ? 'border border-[#DFDCEB] dark:border-[#2E2A44] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]'
                      : 'bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white'
                  }`}
                >
                  {profile.isFollowing ? 'Following' : 'Follow'}
                </button>
                <button
                  onClick={() => (user ? onMessageAuthor(profile.id) : openAuthModal('login'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-sm font-medium hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
                >
                  <MessageSquare className="w-4 h-4" /> Message
                </button>
                <button
                  onClick={handleBlock}
                  className="p-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-[#6E6982] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
                  title={isBlockedByMe ? 'Unblock user' : 'Block user'}
                  aria-label={isBlockedByMe ? 'Unblock user' : 'Block user'}
                >
                  <ShieldBan className="w-4 h-4" />
                </button>
                <button
                  onClick={() => (user ? setReportOpen(true) : openAuthModal('login'))}
                  className="p-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26]"
                  title="Report student"
                  aria-label="Report student"
                >
                  <Flag className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {profile.bio && (
          <p className="text-sm leading-relaxed text-[#464159] dark:text-[#C5C0D6]">{profile.bio}</p>
        )}

        {/* Skills Offered / Wanted */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F1EFF8] dark:border-[#242136] text-sm">
          <div>
            <p className="text-xs font-medium text-[#14A383] dark:text-[#63D9BF] mb-1">
              Skills offered {profile.availableToTeach ? '· Available to teach' : ''}
            </p>
            {profile.skillsOffered.length === 0 ? (
              <p className="text-xs text-[#6E6982]">None listed yet.</p>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {profile.skillsOffered.map((sk) => (
                  <button
                    key={sk}
                    onClick={() => handleSaveSkill(sk)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#322D45] dark:text-[#DAD6E8] hover:text-[#5B3FD9]"
                    title="Save this skill"
                  >
                    <span>{sk}</span>
                    <Bookmark className="w-3 h-3 opacity-50" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-[#5B3FD9] dark:text-[#B1A2FA] mb-1">Skills wanted</p>
            {profile.skillsWanted.length === 0 ? (
              <p className="text-xs text-[#6E6982]">None listed yet.</p>
            ) : (
              <p className="text-xs text-[#464159] dark:text-[#C5C0D6]">
                {profile.skillsWanted.join(' · ')}
              </p>
            )}
          </div>
        </div>

        {/* Missed-session accountability panel (visible to owner) */}
        {isSelf && (profile.missedSessionsCount > 0 || profile.liveSuspended) && (
          <div className="rounded-xl bg-[#FFF6E8] dark:bg-[#2F2515] border border-[#F2D59B] dark:border-[#56431D] p-3.5 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#D4941A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#7A5108] dark:text-[#F4D18C]">
                    {profile.liveSuspended
                      ? 'Live-hosting paused (posts and chat remain active)'
                      : `Missed sessions recorded: ${profile.missedSessionsCount} / 5`}
                  </p>
                  <p className="text-[#7A5108]/85 dark:text-[#E5C98E]/90 mt-0.5">
                    5 verified missed live sessions pause live-hosting only. Submit a review appeal if a technical issue caused a missed class.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAppealOpen((o) => !o)}
                className="font-semibold text-[#5B3FD9] dark:text-[#B6A7FF] hover:underline shrink-0"
              >
                {appealOpen ? 'Close' : 'Submit appeal'}
              </button>
            </div>
            {appealOpen && (
              <form onSubmit={handleAppealSubmit} className="space-y-2 pt-2">
                <textarea
                  required
                  minLength={10}
                  rows={2}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Describe the reason or technical issue for admin review..."
                  className="w-full rounded-lg border border-[#E5CFA2] dark:border-[#56431D] bg-white dark:bg-[#1A1610] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#5B3FD9] text-white font-medium"
                >
                  Send appeal
                </button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-[#F2F0FA] dark:bg-[#1E1B2D] w-fit overflow-x-auto">
        {[
          { id: 'posts' as const, label: `Posts (${posts.length})` },
          { id: 'live' as const, label: `Live Classes (${liveSessions.length})` },
          { id: 'reviews' as const, label: `Reviews (${reviews.length})` },
          ...(isSelf ? [{ id: 'saved' as const, label: `Private Saved (${savedPosts.length})` }] : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap tabular-nums ${
              tab === t.id
                ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                : 'text-[#66617A] dark:text-[#A39EB8]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'posts' && (
        <div className="space-y-4">
          {posts.length === 0 ? (
            <p className="text-sm text-[#6E6982] py-6">No skill posts published yet.</p>
          ) : (
            posts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                onOpenProfile={onOpenProfile}
                onEdit={onEditPost}
                onDeleted={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))}
                onMessageAuthor={onMessageAuthor}
              />
            ))
          )}
        </div>
      )}

      {tab === 'live' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveSessions.length === 0 ? (
            <p className="text-sm text-[#6E6982] py-6">No live classes scheduled or hosted yet.</p>
          ) : (
            liveSessions.map((sess) => (
              <button
                key={sess.id}
                onClick={() => onOpenLive(sess.id)}
                className="text-left rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-1.5 hover:border-[#5B3FD9]/60"
              >
                <div className="flex items-center gap-2 text-xs font-medium">
                  {sess.status === 'live' ? (
                    <span className="inline-flex items-center gap-1 text-[#E1497A]">
                      <Radio className="w-3.5 h-3.5" /> Live now
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#5B3FD9] dark:text-[#A998FA]">
                      <CalendarClock className="w-3.5 h-3.5" /> {sess.status}
                    </span>
                  )}
                  <span className="text-[#6E6982]">· {formatSchedule(sess.scheduledFor)}</span>
                </div>
                <p className="font-display font-semibold text-sm">{sess.title}</p>
                <p className="text-xs text-[#6E6982]">{categoryLabel(sess.category)} · {sess.level}</p>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-4">
          {!isSelf && user && (
            <form
              onSubmit={handleReviewSubmit}
              className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-3"
            >
              <p className="font-display font-semibold text-sm">Leave a peer review</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className="p-1"
                    aria-label={`${n} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        n <= rating ? 'text-[#D4941A] fill-current' : 'text-[#C8C3DA] dark:text-[#3A3554]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                required
                minLength={5}
                rows={2}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Share what you learned from this student..."
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm resize-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-xs font-medium"
              >
                Post review
              </button>
            </form>
          )}

          {reviews.length === 0 ? (
            <p className="text-sm text-[#6E6982] py-4">No reviews yet.</p>
          ) : (
            reviews.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => r.reviewer && onOpenProfile(r.reviewer.id)}
                    className="font-medium text-sm hover:text-[#5B3FD9]"
                  >
                    {r.reviewer?.name || 'Student'}
                  </button>
                  <span className="text-xs text-[#D4941A] font-medium tabular-nums inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-current" /> {r.rating}/5
                  </span>
                </div>
                <p className="text-sm text-[#464159] dark:text-[#C5C0D6]">{r.comment}</p>
                <p className="text-[11px] text-[#7A758E] tabular-nums">{timeAgo(r.createdAt)}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'saved' && isSelf && (
        <div className="space-y-4">
          <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
            Saved posts and skills are private and visible only to you.
          </p>
          {savedSkills.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4">
              <p className="text-xs font-semibold mb-2">Saved skills</p>
              <p className="text-sm text-[#464159] dark:text-[#C5C0D6]">
                {savedSkills.map((s) => s.skill).join(' · ')}
              </p>
            </div>
          )}
          {savedPosts.length === 0 ? (
            <p className="text-sm text-[#6E6982] py-4">No saved posts yet.</p>
          ) : (
            savedPosts.map((sp) => (
              <PostCard
                key={sp.savedId}
                post={sp.post}
                onOpenProfile={onOpenProfile}
                onMessageAuthor={onMessageAuthor}
              />
            ))
          )}
        </div>
      )}

      {reportOpen && (
        <ReportModal
          targetType="user"
          targetId={profile.id}
          targetLabel={profile.name}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
