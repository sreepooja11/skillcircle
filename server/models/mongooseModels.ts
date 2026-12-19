import mongoose, { Schema, Model } from 'mongoose';

const baseOpts = {
  versionKey: false as const,
  timestamps: false as const,
  toJSON: {
    virtuals: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      return ret;
    },
  },
};

const userSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, index: true },
    phone: { type: String },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: '' },
    bio: { type: String, default: '' },
    college: { type: String },
    branch: { type: String },
    year: { type: String },
    skillsOffered: { type: [String], default: [] },
    skillsWanted: { type: [String], default: [] },
    availableToTeach: { type: Boolean, default: true },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    emailVerified: { type: Boolean, default: false },
    verificationCodeHash: { type: String },
    verificationExpiresAt: { type: String },
    resetCodeHash: { type: String },
    resetExpiresAt: { type: String },
    privacy: {
      showCollege: { type: Boolean, default: true },
      showBranchYear: { type: Boolean, default: true },
      allowMessagesFrom: {
        type: String,
        enum: ['everyone', 'followers', 'requests'],
        default: 'everyone',
      },
      showOnlineStatus: { type: Boolean, default: true },
    },
    missedSessionsCount: { type: Number, default: 0 },
    liveWarningsCount: { type: Number, default: 0 },
    gracePeriodEndsAt: { type: String, default: null },
    liveSuspended: { type: Boolean, default: false },
    liveSuspensionReason: { type: String },
    accountDisabled: { type: Boolean, default: false },
    isShowcase: { type: Boolean, default: false },
    lastSeenAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Users' }
);

const skillSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    level: { type: String, default: 'All Levels' },
    createdBy: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Skills' }
);

const categorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    accent: { type: String, default: 'violet' },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Categories' }
);

const postSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    authorId: { type: String, required: true, index: true },
    type: { type: String, enum: ['skill', 'ad'], default: 'skill', index: true },
    title: { type: String, required: true },
    category: { type: String, required: true, index: true },
    description: { type: String, required: true },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ['image', 'video', 'none'], default: 'none' },
    level: { type: String, default: 'All Levels' },
    teachSkills: { type: [String], default: [] },
    learnSkills: { type: [String], default: [] },
    availability: { type: String, default: '' },
    promoLabel: { type: String },
    promoLink: { type: String },
    hidden: { type: Boolean, default: false },
    likesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    sharesCount: { type: Number, default: 0 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Posts' }
);

const commentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    postId: { type: String, required: true, index: true },
    authorId: { type: String, required: true },
    content: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Comments' }
);

const likeSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    targetType: { type: String, enum: ['post', 'comment'], default: 'post' },
    targetId: { type: String, required: true, index: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Likes' }
);

const chatSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    participants: { type: [String], required: true, index: true },
    initiatorId: { type: String, required: true },
    status: { type: String, enum: ['accepted', 'pending', 'declined'], default: 'pending' },
    lastMessageText: { type: String, default: '' },
    lastMessageType: { type: String, default: 'text' },
    lastMessageAt: { type: String, required: true },
    lastMessageBy: { type: String, default: '' },
    unreadBy: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Chats' }
);

const messageSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    chatId: { type: String, required: true, index: true },
    senderId: { type: String, required: true },
    recipientId: { type: String, required: true },
    type: { type: String, enum: ['text', 'image', 'voice'], default: 'text' },
    text: { type: String },
    mediaUrl: { type: String },
    durationSec: { type: Number },
    readBy: { type: [String], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Messages' }
);

const liveSessionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    hostId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    category: { type: String, required: true, index: true },
    level: { type: String, default: 'All Levels' },
    roomName: { type: String, required: true, unique: true },
    thumbnailUrl: { type: String },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'ended', 'missed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    scheduledFor: { type: String, required: true },
    startedAt: { type: String },
    endedAt: { type: String },
    recordWithConsent: { type: Boolean, default: false },
    consentParticipantIds: { type: [String], default: [] },
    recordingUrl: { type: String },
    recordingPublished: { type: Boolean, default: false },
    viewerIds: { type: [String], default: [] },
    missedVerified: { type: Boolean, default: false },
    technicalFailureRequested: { type: Boolean, default: false },
    technicalFailureReason: { type: String },
    technicalFailureStatus: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none',
    },
    moderatorNote: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'LiveSessions' }
);

const reminderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, default: '' },
    type: {
      type: String,
      enum: ['session_reminder', 'creator_subscription'],
      default: 'session_reminder',
    },
    targetUserId: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Reminders' }
);

const followSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    followerId: { type: String, required: true, index: true },
    followingId: { type: String, required: true, index: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Follows' }
);

const reviewSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    reviewerId: { type: String, required: true },
    targetUserId: { type: String, required: true, index: true },
    sessionId: { type: String },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Reviews' }
);

const notificationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    actorId: { type: String },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    linkType: { type: String },
    linkId: { type: String },
    read: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Notifications' }
);

const reportSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    reporterId: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true },
    reason: { type: String, required: true },
    details: { type: String, default: '' },
    status: { type: String, default: 'open' },
    adminNote: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Reports' }
);

const blockSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    blockerId: { type: String, required: true, index: true },
    blockedId: { type: String, required: true, index: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Blocks' }
);

const savedItemSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    itemType: { type: String, enum: ['post', 'ad', 'skill'], required: true },
    itemId: { type: String, required: true },
    label: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'SavedItems' }
);

const adminSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    permissions: { type: [String], default: ['all'] },
    setupMethod: { type: String, enum: ['claim', 'env'], default: 'claim' },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Admins' }
);

const appealSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    sessionId: { type: String },
    type: { type: String, enum: ['suspension_appeal', 'technical_failure'], required: true },
    reason: { type: String, required: true },
    evidenceUrl: { type: String },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    adminResponse: { type: String },
    reviewedBy: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Appeals' }
);

const announcementSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    authorId: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    audience: { type: String, enum: ['all', 'hosts', 'students'], default: 'all' },
    pinned: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'Announcements' }
);

const learningRequestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    requesterId: { type: String, required: true, index: true },
    teacherId: { type: String },
    skill: { type: String, required: true },
    category: { type: String, required: true },
    level: { type: String, default: 'Beginner' },
    message: { type: String, required: true },
    preferredTime: { type: String, default: '' },
    status: { type: String, enum: ['open', 'accepted', 'completed', 'declined'], default: 'open' },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOpts, collection: 'LearningRequests' }
);

function getOrCreateModel(name: string, schema: Schema): Model<Record<string, unknown>> {
  return (mongoose.models[name] as Model<Record<string, unknown>>) ||
    mongoose.model<Record<string, unknown>>(name, schema);
}

export const MongooseModels = {
  users: () => getOrCreateModel('User', userSchema),
  skills: () => getOrCreateModel('Skill', skillSchema),
  categories: () => getOrCreateModel('Category', categorySchema),
  posts: () => getOrCreateModel('Post', postSchema),
  comments: () => getOrCreateModel('Comment', commentSchema),
  likes: () => getOrCreateModel('Like', likeSchema),
  chats: () => getOrCreateModel('Chat', chatSchema),
  messages: () => getOrCreateModel('Message', messageSchema),
  liveSessions: () => getOrCreateModel('LiveSession', liveSessionSchema),
  reminders: () => getOrCreateModel('Reminder', reminderSchema),
  follows: () => getOrCreateModel('Follow', followSchema),
  reviews: () => getOrCreateModel('Review', reviewSchema),
  notifications: () => getOrCreateModel('Notification', notificationSchema),
  reports: () => getOrCreateModel('Report', reportSchema),
  blocks: () => getOrCreateModel('Block', blockSchema),
  savedItems: () => getOrCreateModel('SavedItem', savedItemSchema),
  admins: () => getOrCreateModel('Admin', adminSchema),
  appeals: () => getOrCreateModel('Appeal', appealSchema),
  announcements: () => getOrCreateModel('Announcement', announcementSchema),
  learningRequests: () => getOrCreateModel('LearningRequest', learningRequestSchema),
};
