import { useCallback, useEffect, useState } from 'react';
import { Plus, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { PostCard } from '../components/PostCard.tsx';
import { api } from '../lib/api.ts';
import type { PostItem } from '../types.ts';

interface AdsPageProps {
  refreshTick: number;
  onOpenProfile: (userId: string) => void;
  onOpenCreate: (tab?: 'skill' | 'ad' | 'live') => void;
  onEditPost: (post: PostItem) => void;
  onReportPost: (post: PostItem) => void;
  onMessageAuthor: (authorId: string) => void;
}

export function AdsPage({
  refreshTick,
  onOpenProfile,
  onOpenCreate,
  onEditPost,
  onReportPost,
  onMessageAuthor,
}: AdsPageProps) {
  const { user, openAuthModal } = useAuth();
  const [ads, setAds] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ posts: PostItem[] }>('/api/posts?type=ad');
      setAds(res.posts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAds();
  }, [loadAds, refreshTick]);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold">Student Promo Feed</h1>
          <p className="text-xs sm:text-sm text-[#66617A] dark:text-[#A39EB8] mt-1 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 text-[#D4941A]" />
            <span>Community-created announcements by students, not paid advertisements.</span>
          </p>
        </div>
        <button
          onClick={() => (user ? onOpenCreate('ad') : openAuthModal('login'))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-xs font-medium shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Post promo
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] animate-pulse" />
      ) : ads.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-8 text-center">
          <h3 className="font-display font-semibold text-base">No student promos yet</h3>
          <p className="text-sm text-[#6E6982] mt-1">
            Share a campus club event, study cohort, zine call, or showcase.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {ads.map((ad) => (
            <PostCard
              key={ad.id}
              post={ad}
              onOpenProfile={onOpenProfile}
              onEdit={onEditPost}
              onDeleted={(id) => setAds((prev) => prev.filter((a) => a.id !== id))}
              onReport={onReportPost}
              onMessageAuthor={onMessageAuthor}
            />
          ))}
        </div>
      )}
    </div>
  );
}
