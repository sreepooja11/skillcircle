import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/store.ts';
import { isSafeMediaUrl, optionalAuth, requireAuth, sanitizePublicUser } from '../middleware/auth.ts';
import { createNotification, getBlockedUserIds, safeCsvSkills } from '../services/helpers.ts';
import { getOnlineUserIds } from '../socket.ts';
import type { PostDoc } from '../types.ts';

export const postsRouter = Router();

const postSchema = z.object({
  type: z.enum(['skill', 'ad']).default('skill'),
  title: z.string().trim().min(3).max(120),
  category: z.string().trim().min(2).max(40),
  description: z.string().trim().min(8).max(1500),
  mediaUrl: z.string().trim().max(600).optional(),
  mediaType: z.enum(['image', 'video', 'none']).optional(),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced', 'All Levels']).default('All Levels'),
  teachSkills: z.union([z.array(z.string()), z.string()]).optional(),
  learnSkills: z.union([z.array(z.string()), z.string()]).optional(),
  availability: z.string().trim().max(120).optional(),
  promoLabel: z.string().trim().max(60).optional(),
  promoLink: z.string().trim().max(300).optional(),
});

async function hydratePosts(posts: PostDoc[], viewerId?: string) {
  const onlineSet = getOnlineUserIds();
  const [users, viewerLikes, viewerSaves] = await Promise.all([
    db.users.all(),
    viewerId ? db.likes.find((l) => l.userId === viewerId && l.targetType === 'post') : Promise.resolve([]),
    viewerId ? db.savedItems.find((s) => s.userId === viewerId && (s.itemType === 'post' || s.itemType === 'ad')) : Promise.resolve([]),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  const likedIds = new Set(viewerLikes.map((l) => l.targetId));
  const savedIds = new Set(viewerSaves.map((s) => s.itemId));

  return posts.map((post) => {
    const author = userMap.get(post.authorId);
    return {
      ...post,
      author: author
        ? {
            ...sanitizePublicUser(author, viewerId),
            isOnline: Boolean(
              onlineSet.has(author.id) && (viewerId === author.id || author.privacy?.showOnlineStatus !== false)
            ),
          }
        : null,
      likedByMe: likedIds.has(post.id),
      savedByMe: savedIds.has(post.id),
    };
  });
}

postsRouter.get('/', optionalAuth, async (req, res) => {
  const type = typeof req.query.type === 'string' ? req.query.type : 'skill';
  const category = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : '';
  const level = typeof req.query.level === 'string' ? req.query.level : '';
  const authorId = typeof req.query.authorId === 'string' ? req.query.authorId : '';
  const blocked = req.user ? await getBlockedUserIds(req.user.id) : new Set<string>();

  const all = await db.posts.find((p) => {
    if (p.hidden && req.user?.role !== 'admin' && req.user?.id !== p.authorId) return false;
    if (type !== 'all' && p.type !== type) return false;
    if (category && category !== 'all' && p.category.toLowerCase() !== category) return false;
    if (level && level !== 'all' && p.level !== level) return false;
    if (authorId && p.authorId !== authorId) return false;
    if (blocked.has(p.authorId)) return false;
    return true;
  });

  all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const hydrated = await hydratePosts(all, req.user?.id);
  res.json({ posts: hydrated });
});

postsRouter.get('/categories', async (_req, res) => {
  const cats = await db.categories.find((c) => c.active);
  cats.sort((a, b) => a.order - b.order);
  res.json({ categories: cats });
});

postsRouter.get('/:id', optionalAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post || (post.hidden && req.user?.role !== 'admin' && req.user?.id !== post.authorId)) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  const [hydrated] = await hydratePosts([post], req.user?.id);
  res.json({ post: hydrated });
});

postsRouter.post('/', requireAuth, async (req, res) => {
  const parsed = postSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid post fields.' });
  }
  const d = parsed.data;
  if (d.mediaUrl && !isSafeMediaUrl(d.mediaUrl)) {
    return res.status(400).json({ error: 'Invalid media URL.' });
  }
  if (d.promoLink && !isSafeMediaUrl(d.promoLink)) {
    return res.status(400).json({ error: 'Promo link must start with http:// or https://.' });
  }

  const post = await db.posts.insert(
    {
      authorId: req.user!.id,
      type: d.type,
      title: d.title,
      category: d.category.toLowerCase(),
      description: d.description,
      mediaUrl: d.mediaUrl || '',
      mediaType: d.mediaUrl ? d.mediaType || 'image' : 'none',
      level: d.level,
      teachSkills: safeCsvSkills(d.teachSkills),
      learnSkills: safeCsvSkills(d.learnSkills),
      availability: d.availability || '',
      promoLabel: d.type === 'ad' ? d.promoLabel || 'Student-created promo' : undefined,
      promoLink: d.type === 'ad' ? d.promoLink || '' : undefined,
      hidden: false,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
    },
    d.type === 'ad' ? 'ad' : 'post'
  );

  // Register new skills into Skills collection
  for (const sName of [...post.teachSkills, ...post.learnSkills]) {
    const exists = await db.skills.findOne((s) => s.name.toLowerCase() === sName.toLowerCase());
    if (!exists) {
      await db.skills.insert(
        { name: sName, category: post.category, level: post.level, createdBy: req.user!.id },
        'skl'
      );
    }
  }

  const [hydrated] = await hydratePosts([post], req.user!.id);
  res.status(201).json({ post: hydrated });
});

postsRouter.patch('/:id', requireAuth, async (req, res) => {
  const existing = await db.posts.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  if (existing.authorId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'You can only edit your own posts.' });
  }
  const partialSchema = postSchema.partial();
  const parsed = partialSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update fields.' });
  }
  const d = parsed.data;
  if (d.mediaUrl && !isSafeMediaUrl(d.mediaUrl)) {
    return res.status(400).json({ error: 'Invalid media URL.' });
  }
  if (d.promoLink && !isSafeMediaUrl(d.promoLink)) {
    return res.status(400).json({ error: 'Invalid promo link URL.' });
  }
  const updated = await db.posts.updateById(existing.id, {
    ...(d.title !== undefined ? { title: d.title } : {}),
    ...(d.category !== undefined ? { category: d.category.toLowerCase() } : {}),
    ...(d.description !== undefined ? { description: d.description } : {}),
    ...(d.level !== undefined ? { level: d.level } : {}),
    ...(d.mediaUrl !== undefined ? { mediaUrl: d.mediaUrl, mediaType: d.mediaUrl ? d.mediaType || 'image' : 'none' } : {}),
    ...(d.teachSkills !== undefined ? { teachSkills: safeCsvSkills(d.teachSkills) } : {}),
    ...(d.learnSkills !== undefined ? { learnSkills: safeCsvSkills(d.learnSkills) } : {}),
    ...(d.availability !== undefined ? { availability: d.availability } : {}),
    ...(d.promoLabel !== undefined ? { promoLabel: d.promoLabel } : {}),
    ...(d.promoLink !== undefined ? { promoLink: d.promoLink } : {}),
  });
  const [hydrated] = await hydratePosts([updated!], req.user!.id);
  res.json({ post: hydrated });
});

postsRouter.delete('/:id', requireAuth, async (req, res) => {
  const existing = await db.posts.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  if (existing.authorId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }
  await Promise.all([
    db.posts.deleteById(existing.id),
    db.comments.deleteMany((c) => c.postId === existing.id),
    db.likes.deleteMany((l) => l.targetType === 'post' && l.targetId === existing.id),
    db.savedItems.deleteMany((s) => s.itemId === existing.id),
  ]);
  res.json({ ok: true });
});

postsRouter.post('/:id/like', requireAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const existing = await db.likes.findOne(
    (l) => l.userId === req.user!.id && l.targetType === 'post' && l.targetId === post.id
  );
  if (existing) {
    await db.likes.deleteById(existing.id);
    const nextCount = Math.max(0, (post.likesCount || 0) - 1);
    await db.posts.updateById(post.id, { likesCount: nextCount });
    return res.json({ liked: false, likesCount: nextCount });
  }

  await db.likes.insert(
    { userId: req.user!.id, targetType: 'post', targetId: post.id },
    'lik'
  );
  const nextCount = (post.likesCount || 0) + 1;
  await db.posts.updateById(post.id, { likesCount: nextCount });

  if (post.authorId !== req.user!.id) {
    await createNotification({
      userId: post.authorId,
      actorId: req.user!.id,
      type: 'like',
      title: `${req.user!.name} liked your post`,
      body: post.title,
      linkType: 'post',
      linkId: post.id,
    });
  }
  res.json({ liked: true, likesCount: nextCount });
});

postsRouter.post('/:id/save', requireAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const itemType = post.type === 'ad' ? 'ad' : 'post';

  const existing = await db.savedItems.findOne(
    (s) => s.userId === req.user!.id && s.itemId === post.id && s.itemType === itemType
  );
  if (existing) {
    await db.savedItems.deleteById(existing.id);
    return res.json({ saved: false });
  }
  await db.savedItems.insert(
    { userId: req.user!.id, itemType, itemId: post.id, label: post.title },
    'sav'
  );
  res.json({ saved: true });
});

postsRouter.post('/:id/share', optionalAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const sharesCount = (post.sharesCount || 0) + 1;
  await db.posts.updateById(post.id, { sharesCount });
  res.json({ sharesCount });
});

postsRouter.get('/:id/comments', optionalAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const comments = await db.comments.find((c) => c.postId === post.id);
  comments.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const users = await db.users.all();
  const map = new Map(users.map((u) => [u.id, u]));
  res.json({
    comments: comments.map((c) => ({
      ...c,
      author: map.get(c.authorId) ? sanitizePublicUser(map.get(c.authorId)!, req.user?.id) : null,
    })),
  });
});

postsRouter.post('/:id/comments', requireAuth, async (req, res) => {
  const post = await db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const content = String(req.body?.content || '').trim();
  if (!content || content.length > 600) {
    return res.status(400).json({ error: 'Comment must be between 1 and 600 characters.' });
  }
  const comment = await db.comments.insert(
    { postId: post.id, authorId: req.user!.id, content },
    'cmt'
  );
  await db.posts.updateById(post.id, { commentsCount: (post.commentsCount || 0) + 1 });

  if (post.authorId !== req.user!.id) {
    await createNotification({
      userId: post.authorId,
      actorId: req.user!.id,
      type: 'comment',
      title: `${req.user!.name} commented on your post`,
      body: content.slice(0, 120),
      linkType: 'post',
      linkId: post.id,
    });
  }

  res.status(201).json({
    comment: { ...comment, author: sanitizePublicUser(req.user!, req.user!.id) },
    commentsCount: (post.commentsCount || 0) + 1,
  });
});

postsRouter.delete('/:postId/comments/:commentId', requireAuth, async (req, res) => {
  const cmt = await db.comments.findById(req.params.commentId);
  if (!cmt) return res.status(404).json({ error: 'Comment not found.' });
  if (cmt.authorId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed to delete this comment.' });
  }
  await db.comments.deleteById(cmt.id);
  const post = await db.posts.findById(cmt.postId);
  if (post) {
    await db.posts.updateById(post.id, { commentsCount: Math.max(0, (post.commentsCount || 0) - 1) });
  }
  res.json({ ok: true });
});
