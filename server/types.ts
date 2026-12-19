export type CategorySlug =
  | 'study'
  | 'extra-curricular'
  | 'games'
  | 'dance'
  | 'music'
  | 'others';

export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';

export interface BaseDoc {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPrivacy {
  showCollege: boolean;
  showBranchYear: boolean;
  allowMessagesFrom: 'everyone' | 'followers' | 'requests';
  showOnlineStatus: boolean;
}

export interface UserDoc extends BaseDoc {
  name: string;
  username: string;
  email: string;
  phone?: string;
  passwordHash: string;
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
  verificationCodeHash?: string;
  verificationExpiresAt?: string;
  resetCodeHash?: string;
  resetExpiresAt?: string;
  privacy: UserPrivacy;
  missedSessionsCount: number;
  liveWarningsCount: number;
  gracePeriodEndsAt?: string | null;
  liveSuspended: boolean;
  liveSuspensionReason?: string;
  accountDisabled: boolean;
  isShowcase?: boolean;
  lastSeenAt?: string;
}

export interface PublicUser {
  id: string;
  name: string;
  username: string;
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

export interface SkillDoc extends BaseDoc {
  name: string;
  category: string;
  level: SkillLevel;
  createdBy: string;
}

export interface CategoryDoc extends BaseDoc {
  slug: string;
  name: string;
  description: string;
  accent: 'violet' | 'rose' | 'mint' | 'gold';
  order: number;
  active: boolean;
}

export interface PostDoc extends BaseDoc {
  authorId: string;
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
  promoLabel?: string; // For student-created promo ads
  promoLink?: string;
  hidden: boolean;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
}

export interface CommentDoc extends BaseDoc {
  postId: string;
  authorId: string;
  content: string;
}

export interface LikeDoc extends BaseDoc {
  userId: string;
  targetType: 'post' | 'comment';
  targetId: string;
}

export interface ChatDoc extends BaseDoc {
  participants: string[]; // sorted [userA, userB]
  initiatorId: string;
  status: 'accepted' | 'pending' | 'declined';
  lastMessageText: string;
  lastMessageType: 'text' | 'image' | 'voice';
  lastMessageAt: string;
  lastMessageBy: string;
  unreadBy: Record<string, number>;
}

export interface MessageDoc extends BaseDoc {
  chatId: string;
  senderId: string;
  recipientId: string;
  type: 'text' | 'image' | 'voice';
  text?: string;
  mediaUrl?: string;
  durationSec?: number;
  readBy: string[];
}

export interface LiveSessionDoc extends BaseDoc {
  hostId: string;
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
}

export interface ReminderDoc extends BaseDoc {
  userId: string;
  sessionId: string;
  type: 'session_reminder' | 'creator_subscription';
  targetUserId?: string;
}

export interface FollowDoc extends BaseDoc {
  followerId: string;
  followingId: string;
}

export interface ReviewDoc extends BaseDoc {
  reviewerId: string;
  targetUserId: string;
  sessionId?: string;
  rating: number; // 1..5
  comment: string;
}

export interface NotificationDoc extends BaseDoc {
  userId: string;
  actorId?: string;
  type:
    | 'like'
    | 'comment'
    | 'follow'
    | 'message'
    | 'chat_request'
    | 'live_started'
    | 'live_reminder'
    | 'review'
    | 'warning'
    | 'suspension'
    | 'appeal_update'
    | 'announcement'
    | 'learning_request';
  title: string;
  body: string;
  linkType?: 'post' | 'profile' | 'chat' | 'live' | 'admin' | 'requests';
  linkId?: string;
  read: boolean;
}

export interface ReportDoc extends BaseDoc {
  reporterId: string;
  targetType: 'user' | 'post' | 'comment' | 'live' | 'message';
  targetId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  adminNote?: string;
}

export interface BlockDoc extends BaseDoc {
  blockerId: string;
  blockedId: string;
}

export interface SavedItemDoc extends BaseDoc {
  userId: string;
  itemType: 'post' | 'ad' | 'skill';
  itemId: string;
  label?: string;
}

export interface AdminDoc extends BaseDoc {
  userId: string;
  email: string;
  name: string;
  permissions: string[];
  setupMethod: 'claim' | 'env';
}

export interface AppealDoc extends BaseDoc {
  userId: string;
  sessionId?: string;
  type: 'suspension_appeal' | 'technical_failure';
  reason: string;
  evidenceUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminResponse?: string;
  reviewedBy?: string;
}

export interface AnnouncementDoc extends BaseDoc {
  authorId: string;
  title: string;
  body: string;
  audience: 'all' | 'hosts' | 'students';
  pinned: boolean;
}

export interface LearningRequestDoc extends BaseDoc {
  requesterId: string;
  teacherId?: string;
  skill: string;
  category: string;
  level: SkillLevel;
  message: string;
  preferredTime: string;
  status: 'open' | 'accepted' | 'completed' | 'declined';
}

export type CollectionMap = {
  users: UserDoc;
  skills: SkillDoc;
  categories: CategoryDoc;
  posts: PostDoc;
  comments: CommentDoc;
  likes: LikeDoc;
  chats: ChatDoc;
  messages: MessageDoc;
  liveSessions: LiveSessionDoc;
  reminders: ReminderDoc;
  follows: FollowDoc;
  reviews: ReviewDoc;
  notifications: NotificationDoc;
  reports: ReportDoc;
  blocks: BlockDoc;
  savedItems: SavedItemDoc;
  admins: AdminDoc;
  appeals: AppealDoc;
  announcements: AnnouncementDoc;
  learningRequests: LearningRequestDoc;
};

export type CollectionName = keyof CollectionMap;
