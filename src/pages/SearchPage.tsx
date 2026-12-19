import { useCallback, useEffect, useState } from 'react';
import { Search as SearchIcon, Star, Radio, CalendarClock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { Avatar } from '../components/Avatar.tsx';
import { PostCard } from '../components/PostCard.tsx';
import { api } from '../lib/api.ts';
import { categoryLabel, formatSchedule } from '../lib/format.ts';
import type { LiveSession, PostItem, SkillLevel, User } from '../types.ts';

interface SearchPageProps {
  initialQuery?: string;
  initialCategory?: string;
  onOpenProfile: (userId: string) => void;
  onOpenLive: (sessionId: string) => void;
  onMessageAuthor: (authorId: string) => void;
}

export function SearchPage({
  initialQuery = '',
  initialCategory = 'all',
  onOpenProfile,
  onOpenLive,
  onMessageAuthor,
}: SearchPageProps) {
  const { categories, onlineUsers } = useAuth();
  const [q, setQ] = useState(initialQuery);
  const [tab, setTab] = useState<'people' | 'posts' | 'live'>('people');
  const [category, setCategory] = useState(initialCategory);
  const [level, setLevel] = useState<'all' | SkillLevel>('all');
  const [liveNow, setLiveNow] = useState(false);
  const [upcoming, setUpcoming] = useState(false);
  const [availableTeachers, setAvailableTeachers] = useState(false);

  const [people, setPeople] = useState<User[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (level !== 'all') params.set('level', level);
      if (liveNow) params.set('liveNow', 'true');
      if (upcoming) params.set('upcoming', 'true');
      if (availableTeachers) params.set('availableTeachers', 'true');

      const data = await api<{
        people: User[];
        posts: PostItem[];
        liveSessions: LiveSession[];
      }>(`/api/search?${params.toString()}`);
      setPeople(data.people);
      setPosts(data.posts);
      setLiveSessions(data.liveSessions);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [q, category, level, liveNow, upcoming, availableTeachers]);

  useEffect(() => {
    const t = setTimeout(runSearch, 200);
    return () => clearTimeout(t);
  }, [runSearch]);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="space-y-3">
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-[#6E6982] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search students, skills, posts, or live classes..."
            className="w-full rounded-2xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-white dark:bg-[#171522] pl-11 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-white dark:bg-[#171522] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as 'all' | SkillLevel)}
            className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-white dark:bg-[#171522] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>

          <button
            onClick={() => {
              setLiveNow((v) => !v);
              if (!liveNow) {
                setUpcoming(false);
                setTab('live');
              }
            }}
            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              liveNow
                ? 'bg-[#E1497A] text-white border-[#E1497A]'
                : 'bg-white dark:bg-[#171522] border-[#DFDCEB] dark:border-[#2E2A44] text-[#4E4963] dark:text-[#BDB7D0]'
            }`}
          >
            Live now
          </button>

          <button
            onClick={() => {
              setUpcoming((v) => !v);
              if (!upcoming) {
                setLiveNow(false);
                setTab('live');
              }
            }}
            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              upcoming
                ? 'bg-[#5B3FD9] text-white border-[#5B3FD9]'
                : 'bg-white dark:bg-[#171522] border-[#DFDCEB] dark:border-[#2E2A44] text-[#4E4963] dark:text-[#BDB7D0]'
            }`}
          >
            Upcoming
          </button>

          <button
            onClick={() => setAvailableTeachers((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              availableTeachers
                ? 'bg-[#14A383] text-white border-[#14A383]'
                : 'bg-white dark:bg-[#171522] border-[#DFDCEB] dark:border-[#2E2A44] text-[#4E4963] dark:text-[#BDB7D0]'
            }`}
          >
            Available teachers
          </button>
        </div>

        {/* Result tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-[#F2F0FA] dark:bg-[#1E1B2D] w-fit">
          {[
            { id: 'people' as const, label: `People (${people.length})` },
            { id: 'posts' as const, label: `Posts (${posts.length})` },
            { id: 'live' as const, label: `Live & Upcoming (${liveSessions.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap tabular-nums transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                  : 'text-[#66617A] dark:text-[#A39EB8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-[#6E6982] py-6">Searching SkillCircle...</p>
      ) : tab === 'people' ? (
        people.length === 0 ? (
          <p className="text-sm text-[#6E6982] py-8 text-center">No matching students found.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {people.map((person) => (
              <div
                key={person.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex items-start gap-3.5"
              >
                <button onClick={() => onOpenProfile(person.id)} className="shrink-0">
                  <Avatar
                    name={person.name}
                    src={person.avatarUrl}
                    size="md"
                    online={Boolean(person.isOnline || onlineUsers.has(person.id))}
                  />
                </button>
                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => onOpenProfile(person.id)}
                    className="font-display font-semibold text-sm hover:text-[#5B3FD9] dark:hover:text-[#A998FA] text-left truncate block w-full"
                  >
                    {person.name}
                  </button>
                  <p className="text-xs text-[#6E6982] dark:text-[#9892AD] truncate">
                    @{person.username}
                    {person.college ? ` · ${person.college}` : ''}
                  </p>
                  {person.skillsOffered.length > 0 && (
                    <p className="text-xs text-[#464159] dark:text-[#C5C0D6] mt-1.5 line-clamp-1">
                      Teaches: {person.skillsOffered.join(' · ')}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 mt-2.5">
                    <div className="flex items-center gap-2 text-xs text-[#6E6982] tabular-nums">
                      {(person.ratingCount || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#D4941A]">
                          <Star className="w-3.5 h-3.5 fill-current" /> {person.ratingAvg}
                        </span>
                      )}
                      {person.availableToTeach && (
                        <span className="text-[#14A383] font-medium">Available</span>
                      )}
                    </div>
                    <button
                      onClick={() => onMessageAuthor(person.id)}
                      className="text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
                    >
                      Message
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'posts' ? (
        posts.length === 0 ? (
          <p className="text-sm text-[#6E6982] py-8 text-center">No matching posts found.</p>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenProfile={onOpenProfile}
                onMessageAuthor={onMessageAuthor}
              />
            ))}
          </div>
        )
      ) : liveSessions.length === 0 ? (
        <p className="text-sm text-[#6E6982] py-8 text-center">No matching live or upcoming sessions.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {liveSessions.map((sess) => (
            <button
              key={sess.id}
              onClick={() => onOpenLive(sess.id)}
              className="text-left rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] overflow-hidden hover:border-[#5B3FD9]/60 transition-colors"
            >
              {sess.thumbnailUrl && (
                <div className="aspect-[16/9] bg-[#F3F1FA] dark:bg-[#201D30] overflow-hidden">
                  <img
                    src={sess.thumbnailUrl}
                    alt={sess.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-medium">
                  {sess.status === 'live' ? (
                    <span className="inline-flex items-center gap-1 text-[#E1497A]">
                      <Radio className="w-3.5 h-3.5" /> Live now
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#5B3FD9] dark:text-[#A998FA]">
                      <CalendarClock className="w-3.5 h-3.5" /> {formatSchedule(sess.scheduledFor)}
                    </span>
                  )}
                  <span className="text-[#6E6982]">· {categoryLabel(sess.category)}</span>
                </div>
                <h3 className="font-display font-semibold text-sm line-clamp-2">{sess.title}</h3>
                <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
                  Hosted by {sess.host?.name} · {sess.level}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
