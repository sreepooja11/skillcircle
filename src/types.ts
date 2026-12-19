export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';

export interface UserPrivacy {
  showCollege: boolean;
  showBranchYear: boolean;
  allowMessagesFrom: 'everyone' | 'followers' | 'requests';
  showOnlineStatus: boolean;
}

export interface User {
  id: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  avatarUrl: string;
  bio: string;
  college?: string;
  branch?: string;
  year?: string;
  skillsOffered: string[];
  skillsWanted: string[];
  availableToTeach: boolean;
  role: 'student' | 'admin';
  emailVerified: boolean;
  missedSessionsCount: number;
  liveWarningsCount: number;
  gracePeriodEndsAt?: string | null;
  liveSuspended: boolean;
  liveSuspensionReason?: string;
  accountDisabled?: boolean;
  isShowcase?: boolean;
  privacy: UserPrivacy;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  isFollowing?: boolean;
  isOnline?: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  accent: 'violet' | 'rose' | 'mint' | 'gold';
  order: number;
  active: boolean;
}

export interface PostItem {
  id: string;
  authorId: string;
  author: User | null;
  type: 'skill' | 'ad';
  title: string;
  category: string;
  description: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  level: SkillLevel;
  teachSkills: string[];
  learnSkills: string[];
  availability: string;
  promoLabel?: string;
  promoLink?: string;
  hidden: boolean;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  likedByMe?: boolean;
  savedByMe?: boolean;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  postId: string;
  authorId: string;
  author: User | null;
  content: string;
  createdAt: string;
}

export interface ChatItem {
  id: string;
  participants: string[];
  initiatorId: string;
  status: 'accepted' | 'pending' | 'declined';
  lastMessageText: string;
  lastMessageType: 'text' | 'image' | 'voice';
  lastMessageAt: string;
  lastMessageBy: string;
  unreadCount: number;
  isBlocked: boolean;
  peer: User | null;
}

export interface MessageItem {
  id: string;
  chatId: string;
  senderId: string;
  recipientId: string;
  type: 'text' | 'image' | 'voice';
  text?: string;
  mediaUrl?: string;
  durationSec?: number;
  readBy: string[];
  createdAt: string;
}

export interface LiveSession {
  id: string;
  hostId: string;
  host: User | null;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  roomName: string;
  thumbnailUrl?: string;
  status: 'scheduled' | 'live' | 'ended' | 'missed' | 'cancelled';
  scheduledFor: string;
  startedAt?: string;
  endedAt?: string;
  recordWithConsent: boolean;
  consentParticipantIds: string[];
  recordingUrl?: string;
  recordingPublished: boolean;
  viewerIds: string[];
  missedVerified?: boolean;
  technicalFailureRequested?: boolean;
  technicalFailureReason?: string;
  technicalFailureStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  moderatorNote?: string;
  remindedByMe?: boolean;
  subscribedToHost?: boolean;
  hasConsented?: boolean;
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  reviewerId: string;
  reviewer: User | null;
  targetUserId: string;
  sessionId?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  actorId?: string;
  type: string;
  title: string;
  body: string;
  linkType?: 'post' | 'profile' | 'chat' | 'live' | 'admin' | 'requests';
  linkId?: string;
  read: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'hosts' | 'students';
  pinned: boolean;
  createdAt: string;
}

export interface LearningRequestItem {
  id: string;
  requesterId: string;
  requester: User | null;
  teacherId?: string;
  teacher?: User | null;
  skill: string;
  category: string;
  level: SkillLevel;
  message: string;
  preferredTime: string;
  status: 'open' | 'accepted' | 'completed' | 'declined';
  createdAt: string;
}

export interface AppealItem {
  id: string;
  userId: string;
  user?: User | null;
  sessionId?: string;
  type: 'suspension_appeal' | 'technical_failure';
  reason: string;
  evidenceUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminResponse?: string;
  createdAt: string;
}

export interface ServiceStatus {
  database: { configured: boolean; mode: string; requiredEnv: string[] };
  livekit: { configured: boolean; url: string | null; requiredEnv: string[] };
  cloudinary: { configured: boolean; requiredEnv: string[] };
  email: { configured: boolean; requiredEnv: string[] };
}

export type AppRoute =
  | { page: 'home'; category?: string }
  | { page: 'search'; q?: string; category?: string }
  | { page: 'chat'; chatId?: string }
  | { page: 'ads' }
  | { page: 'profile'; userId?: string }
  | { page: 'live'; sessionId: string }
  | { page: 'settings' }
  | { page: 'admin' };
