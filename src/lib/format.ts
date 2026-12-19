export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatSchedule(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow = date.toDateString() === tomorrow.toDateString();
  const timeStr = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today · ${timeStr}`;
  if (isTomorrow) return `Tomorrow · ${timeStr}`;
  return `${date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${timeStr}`;
}

export function getInitials(name = ''): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-[#EFEAFE] text-[#4A2FC4] dark:bg-[#2A224A] dark:text-[#CFC4FA]',
  'bg-[#FCECF2] text-[#A82752] dark:bg-[#3B1F2B] dark:text-[#F6B4CA]',
  'bg-[#E6F6F2] text-[#0E6D57] dark:bg-[#16342E] dark:text-[#9BE2D2]',
  'bg-[#FCF3E1] text-[#8E610C] dark:bg-[#382C16] dark:text-[#F4D18C]',
];

export function avatarTone(seed = ''): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function categoryLabel(slug: string): string {
  const map: Record<string, string> = {
    all: 'All',
    study: 'Study',
    'extra-curricular': 'Extra Curricular',
    games: 'Games',
    dance: 'Dance',
    music: 'Music',
    others: 'Others',
  };
  return map[slug.toLowerCase()] || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function safeHref(url?: string): string | null {
  if (!url) return null;
  if (url.startsWith('/uploads/') || url.startsWith('/src/assets/')) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
