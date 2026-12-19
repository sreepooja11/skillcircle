import React, { useState } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  Pencil,
  Trash2,
  Flag,
  Send,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { Avatar } from './Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { api } from '../lib/api.ts';
import { categoryLabel, safeHref, timeAgo } from '../lib/format.ts';
import type { CommentItem, PostItem } from '../types.ts';

interface PostCardProps {
  post: PostItem;
  onOpenProfile: (userId: string) => void;
  onEdit?: (post: PostItem) => void;
  onDeleted?: (postId: string) => void;
  onReport?: (post: PostItem) => void;
  onMessageAuthor?: (authorId: string) => void;
}

export function PostCard({
  post,
  onOpenProfile,
  onEdit,
  onDeleted,
  onReport,
  onMessageAuthor,
}: PostCardProps) {
  const { user, openAuthModal, onlineUsers } = useAuth();
  const { toast } = useToast();

  const [liked, setLiked] = useState(Boolean(post.likedByMe));
  const [likesCount, setLikesCount] = useState(post.likesCount || 0);
  const [saved, setSaved] = useState(Boolean(post.savedByMe));
  const [sharesCount, setSharesCount] = useState(post.sharesCount || 0);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);

  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [mediaFailed, setMediaFailed] = useState(false);

  const isOwner = user?.id === post.authorId || user?.role === 'admin';
  const safeMedia = safeHref(post.mediaUrl);
  const safePromoUrl = safeHref(post.promoLink);

  const handleLike = async () => {
    if (!user) return openAuthModal('login');
    const prevLiked = liked;
    const prevCount = likesCount;
    setLiked(!liked);
    setLikesCount(liked ? Math.max(0, likesCount - 1) : likesCount + 1);
    try {
      const res = await api<{ liked: boolean; likesCount: number }>(`/api/posts/${post.id}/like`, {
        method: 'POST',
      });
      setLiked(res.liked);
      setLikesCount(res.likesCount);
    } catch (err) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      toast(err instanceof Error ? err.message : 'Unable to update like.', 'error');
    }
  };

  const handleSave = async () => {
    if (!user) return openAuthModal('login');
    const prev = saved;
    setSaved(!saved);
    try {
      const res = await api<{ saved: boolean }>(`/api/posts/${post.id}/save`, { method: 'POST' });
      setSaved(res.saved);
      toast(res.saved ? 'Saved privately to your profile.' : 'Removed from saved posts.');
    } catch (err) {
      setSaved(prev);
      toast(err instanceof Error ? err.message : 'Unable to save post.', 'error');
    }
  };

  const handleShare = async () => {
    try {
      const res = await api<{ sharesCount: number }>(`/api/posts/${post.id}/share`, { method: 'POST' });
      setSharesCount(res.sharesCount);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`);
      }
      toast('Link copied to clipboard.', 'success');
    } catch {
      toast('Shared.');
    }
  };

  const loadComments = async () => {
    setCommentsLoading(true);
    try {
      const res = await api<{ comments: CommentItem[] }>(`/api/posts/${post.id}/comments`);
      setComments(res.comments);
    } catch {
      toast('Could not load comments.', 'error');
    } finally {
      setCommentsLoading(false);
    }
  };

  const toggleComments = () => {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && comments.length === 0) {
      loadComments();
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    if (!newComment.trim()) return;
    try {
      const res = await api<{ comment: CommentItem; commentsCount: number }>(
        `/api/posts/${post.id}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ content: newComment }),
        }
      );
      setComments((prev) => [...prev, res.comment]);
      setCommentsCount(res.commentsCount);
      setNewComment('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await api(`/api/posts/${post.id}/comments/${commentId}`, { method: 'DELETE' });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentsCount((c) => Math.max(0, c - 1));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete comment.', 'error');
    }
  };

  const handleDeletePost = async () => {
    setMenuOpen(false);
    try {
      await api(`/api/posts/${post.id}`, { method: 'DELETE' });
      toast('Post deleted.', 'success');
      onDeleted?.(post.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete post.', 'error');
    }
  };

  return (
    <article
      id={`post-${post.id}`}
      className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] overflow-hidden transition-colors"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <button
          onClick={() => post.author && onOpenProfile(post.author.id)}
          className="flex items-center gap-3 text-left min-w-0 group"
        >
          <Avatar
            name={post.author?.name || 'Student'}
            src={post.author?.avatarUrl}
            size="sm"
            online={Boolean(post.author && (post.author.isOnline || onlineUsers.has(post.author.id)))}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-semibold text-sm text-[#14121E] dark:text-[#F4F3F8] group-hover:text-[#5B3FD9] dark:group-hover:text-[#A998FA] truncate">
                {post.author?.name || 'Student'}
              </span>
              <span className="text-xs text-[#6E6982] dark:text-[#9892AD] truncate">
                @{post.author?.username || 'member'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6E6982] dark:text-[#9892AD] mt-0.5 flex-wrap">
              <span>{categoryLabel(post.category)}</span>
              <span aria-hidden="true">·</span>
              <span>{post.level}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{timeAgo(post.createdAt)}</span>
            </div>
          </div>
        </button>

        <div className="relative shrink-0">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#6E6982] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            aria-label="Post options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div
              className="absolute right-0 top-10 z-20 w-44 rounded-xl bg-white dark:bg-[#1E1B2D] border border-[#E8E6F2] dark:border-[#302B47] shadow-lg py-1.5 text-sm"
              onMouseLeave={() => setMenuOpen(false)}
            >
              {isOwner && onEdit && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(post);
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-[#F5F3FC] dark:hover:bg-[#2A2640] text-left"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit post
                </button>
              )}
              {isOwner && (
                <button
                  onClick={handleDeletePost}
                  className="w-full px-3.5 py-2 flex items-center gap-2 text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26] text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete post
                </button>
              )}
              {post.author && user?.id !== post.authorId && onMessageAuthor && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    if (!user) return openAuthModal('login');
                    onMessageAuthor(post.authorId);
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-[#F5F3FC] dark:hover:bg-[#2A2640] text-left"
                >
                  <Send className="w-3.5 h-3.5" /> Message student
                </button>
              )}
              {onReport && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    if (!user) return openAuthModal('login');
                    onReport(post);
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 text-[#6E6982] hover:bg-[#F5F3FC] dark:hover:bg-[#2A2640] text-left"
                >
                  <Flag className="w-3.5 h-3.5" /> Report
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body text */}
      <div className="px-4 pb-3 space-y-2">
        {post.type === 'ad' && (
          <p className="text-[11px] font-medium text-[#8E610C] dark:text-[#F4D18C]">
            Student-created promo · Not a paid advertisement
          </p>
        )}
        <h3 className="font-display font-semibold text-base sm:text-[17px] leading-snug text-[#14121E] dark:text-[#F4F3F8] text-balance">
          {post.title}
        </h3>
        <p className="text-sm leading-relaxed text-[#464159] dark:text-[#C5C0D6] whitespace-pre-line">
          {post.description}
        </p>

        {(post.teachSkills.length > 0 || post.learnSkills.length > 0 || post.availability) && (
          <div className="pt-1 flex flex-col gap-1 text-xs text-[#66617A] dark:text-[#A39EB8]">
            {post.teachSkills.length > 0 && (
              <div>
                <span className="font-medium text-[#14A383] dark:text-[#63D9BF]">Teaches:</span>{' '}
                {post.teachSkills.join(' · ')}
              </div>
            )}
            {post.learnSkills.length > 0 && (
              <div>
                <span className="font-medium text-[#5B3FD9] dark:text-[#B1A2FA]">Wants to learn:</span>{' '}
                {post.learnSkills.join(' · ')}
              </div>
            )}
            {post.availability && (
              <div className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span>{post.availability}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Media */}
      {safeMedia && !mediaFailed && (
        <div className="px-4 pb-3">
          <div className="rounded-xl overflow-hidden bg-[#F3F1FA] dark:bg-[#201D30] aspect-[16/10]">
            {post.mediaType === 'video' ? (
              <video
                src={safeMedia}
                controls
                className="w-full h-full object-cover"
                preload="metadata"
              />
            ) : (
              <img
                src={safeMedia}
                alt={post.title}
                referrerPolicy="no-referrer"
                onError={() => setMediaFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </div>
      )}

      {safePromoUrl && post.type === 'ad' && (
        <div className="px-4 pb-3">
          <a
            href={safePromoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open student link</span>
          </a>
        </div>
      )}

      {/* Action bar */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-[#F1EFF8] dark:border-[#242136]">
        <div className="flex items-center gap-1">
          <button
            onClick={handleLike}
            className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium transition-colors ${
              liked
                ? 'text-[#E1497A]'
                : 'text-[#5E5973] dark:text-[#A9A3BD] hover:bg-[#F5F3FC] dark:hover:bg-[#232034]'
            }`}
            aria-label="Like post"
          >
            <Heart className={`w-[18px] h-[18px] ${liked ? 'fill-current' : ''}`} />
            <span className="tabular-nums">{likesCount}</span>
          </button>
          <button
            onClick={toggleComments}
            className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium text-[#5E5973] dark:text-[#A9A3BD] hover:bg-[#F5F3FC] dark:hover:bg-[#232034]"
            aria-label="Toggle comments"
          >
            <MessageCircle className="w-[18px] h-[18px]" />
            <span className="tabular-nums">{commentsCount}</span>
          </button>
          <button
            onClick={handleShare}
            className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium text-[#5E5973] dark:text-[#A9A3BD] hover:bg-[#F5F3FC] dark:hover:bg-[#232034]"
            aria-label="Share post"
          >
            <Share2 className="w-[17px] h-[17px]" />
            <span className="tabular-nums">{sharesCount}</span>
          </button>
        </div>

        <button
          onClick={handleSave}
          className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
            saved
              ? 'text-[#5B3FD9] dark:text-[#A998FA]'
              : 'text-[#5E5973] dark:text-[#A9A3BD] hover:bg-[#F5F3FC] dark:hover:bg-[#232034]'
          }`}
          aria-label="Save post privately"
          title="Save privately"
        >
          <Bookmark className={`w-[18px] h-[18px] ${saved ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Expandable Comments */}
      {commentsOpen && (
        <div className="border-t border-[#F1EFF8] dark:border-[#242136] bg-[#FAFAFC] dark:bg-[#13111D] p-4 space-y-3">
          {commentsLoading ? (
            <p className="text-xs text-[#6E6982]">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="text-xs text-[#6E6982]">No comments yet. Start the conversation.</p>
          ) : (
            <div className="space-y-3">
              {comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5">
                  <Avatar name={c.author?.name || 'Member'} src={c.author?.avatarUrl} size="xs" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => c.author && onOpenProfile(c.author.id)}
                        className="text-xs font-semibold hover:text-[#5B3FD9] dark:hover:text-[#A998FA]"
                      >
                        {c.author?.name || 'Student'}
                      </button>
                      <span className="text-[11px] text-[#7A758E] tabular-nums">{timeAgo(c.createdAt)}</span>
                      {(user?.id === c.authorId || user?.role === 'admin') && (
                        <button
                          onClick={() => handleDeleteComment(c.id)}
                          className="ml-auto text-[11px] text-[#E1497A] hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#3F3B50] dark:text-[#CFCAD9] mt-0.5">{c.content}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddComment} className="flex gap-2 pt-1">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={user ? 'Write a helpful comment...' : 'Sign in to comment...'}
              onFocus={() => {
                if (!user) openAuthModal('login');
              }}
              className="flex-1 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-white dark:bg-[#191727] px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-xs font-medium shrink-0"
            >
              Post
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
