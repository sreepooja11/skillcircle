import mongoose from 'mongoose';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config.ts';
import { MongooseModels } from '../models/mongooseModels.ts';
import type { BaseDoc, CollectionMap, CollectionName } from '../types.ts';

const STORE_FILE = path.join(config.dataDir, 'skillcircle.json');

type Predicate<T> = (item: T) => boolean;

interface DatabaseShape {
  users: CollectionMap['users'][];
  skills: CollectionMap['skills'][];
  categories: CollectionMap['categories'][];
  posts: CollectionMap['posts'][];
  comments: CollectionMap['comments'][];
  likes: CollectionMap['likes'][];
  chats: CollectionMap['chats'][];
  messages: CollectionMap['messages'][];
  liveSessions: CollectionMap['liveSessions'][];
  reminders: CollectionMap['reminders'][];
  follows: CollectionMap['follows'][];
  reviews: CollectionMap['reviews'][];
  notifications: CollectionMap['notifications'][];
  reports: CollectionMap['reports'][];
  blocks: CollectionMap['blocks'][];
  savedItems: CollectionMap['savedItems'][];
  admins: CollectionMap['admins'][];
  appeals: CollectionMap['appeals'][];
  announcements: CollectionMap['announcements'][];
  learningRequests: CollectionMap['learningRequests'][];
}

const emptyDb = (): DatabaseShape => ({
  users: [],
  skills: [],
  categories: [],
  posts: [],
  comments: [],
  likes: [],
  chats: [],
  messages: [],
  liveSessions: [],
  reminders: [],
  follows: [],
  reviews: [],
  notifications: [],
  reports: [],
  blocks: [],
  savedItems: [],
  admins: [],
  appeals: [],
  announcements: [],
  learningRequests: [],
});

let usingMongo = false;
let fileCache: DatabaseShape = emptyDb();
let flushTimer: NodeJS.Timeout | null = null;
let lastMongoError: string | null = null;

function loadFileStore(): DatabaseShape {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseShape>;
      return { ...emptyDb(), ...parsed };
    }
  } catch (err) {
    console.error('[db] Failed to read local store, starting fresh:', err);
  }
  return emptyDb();
}

function scheduleFlush() {
  if (usingMongo) return;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      const tmp = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(fileCache, null, 2), 'utf-8');
      fs.renameSync(tmp, STORE_FILE);
    } catch (err) {
      console.error('[db] Failed to persist local store:', err);
    }
  }, 40);
}

export function flushStoreSync() {
  if (usingMongo) return;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const tmp = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(fileCache, null, 2), 'utf-8');
  fs.renameSync(tmp, STORE_FILE);
}

export async function initDatabase(): Promise<{ mode: 'mongodb-atlas' | 'local-preview-store'; error?: string }> {
  if (config.mongodbUri) {
    try {
      await mongoose.connect(config.mongodbUri, {
        serverSelectionTimeoutMS: 6000,
      });
      usingMongo = true;
      lastMongoError = null;
      console.log('[db] Connected to MongoDB Atlas');
      return { mode: 'mongodb-atlas' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'MongoDB connection failed';
      lastMongoError = message;
      console.error('[db] MongoDB Atlas connection failed, falling back to local preview store:', message);
      usingMongo = false;
      fileCache = loadFileStore();
      return { mode: 'local-preview-store', error: message };
    }
  }

  usingMongo = false;
  fileCache = loadFileStore();
  console.log('[db] MONGODB_URI not set — running with persistent local preview store (data/skillcircle.json)');
  return { mode: 'local-preview-store' };
}

export function getDbMode() {
  return {
    mode: usingMongo ? 'mongodb-atlas' : 'local-preview-store',
    connected: usingMongo ? mongoose.connection.readyState === 1 : true,
    error: lastMongoError,
  };
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(9).toString('hex')}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

function cleanDoc<T>(doc: Record<string, unknown> | null): T | null {
  if (!doc) return null;
  const copy = { ...doc };
  delete copy._id;
  return copy as T;
}

class CollectionRepo<K extends CollectionName> {
  constructor(private readonly name: K) {}

  private get model() {
    return MongooseModels[this.name]();
  }

  async all(): Promise<CollectionMap[K][]> {
    if (usingMongo) {
      const docs = await this.model.find({}).lean<Record<string, unknown>[]>();
      return docs.map((d) => cleanDoc<CollectionMap[K]>(d)!);
    }
    return [...(fileCache[this.name] as CollectionMap[K][])];
  }

  async find(predicate: Predicate<CollectionMap[K]>): Promise<CollectionMap[K][]> {
    const items = await this.all();
    return items.filter(predicate);
  }

  async findOne(predicate: Predicate<CollectionMap[K]>): Promise<CollectionMap[K] | null> {
    const items = await this.all();
    return items.find(predicate) || null;
  }

  async findById(id: string): Promise<CollectionMap[K] | null> {
    if (!id) return null;
    if (usingMongo) {
      const doc = await this.model.findOne({ id }).lean<Record<string, unknown> | null>();
      return cleanDoc<CollectionMap[K]>(doc);
    }
    const list = fileCache[this.name] as CollectionMap[K][];
    return list.find((item) => item.id === id) || null;
  }

  async count(predicate?: Predicate<CollectionMap[K]>): Promise<number> {
    if (usingMongo && !predicate) {
      return this.model.countDocuments({});
    }
    const items = await this.all();
    return predicate ? items.filter(predicate).length : items.length;
  }

  async insert(
    data: Omit<CollectionMap[K], keyof BaseDoc> & Partial<BaseDoc>,
    idPrefix = 'doc'
  ): Promise<CollectionMap[K]> {
    const timestamp = nowIso();
    const record = {
      ...data,
      id: data.id || newId(idPrefix),
      createdAt: data.createdAt || timestamp,
      updatedAt: data.updatedAt || timestamp,
    } as CollectionMap[K];

    if (usingMongo) {
      await this.model.create(record as unknown as Record<string, unknown>);
      return record;
    }

    (fileCache[this.name] as CollectionMap[K][]).push(record);
    scheduleFlush();
    return record;
  }

  async updateById(
    id: string,
    patch: Partial<CollectionMap[K]>
  ): Promise<CollectionMap[K] | null> {
    const updatedAt = nowIso();
    if (usingMongo) {
      const safePatch = { ...patch } as Record<string, unknown>;
      delete safePatch.id;
      delete safePatch._id;
      safePatch.updatedAt = updatedAt;
      const doc = await this.model
        .findOneAndUpdate({ id }, { $set: safePatch }, { new: true })
        .lean<Record<string, unknown> | null>();
      return cleanDoc<CollectionMap[K]>(doc);
    }

    const list = fileCache[this.name] as CollectionMap[K][];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const updated = {
      ...list[idx],
      ...patch,
      id: list[idx].id,
      updatedAt,
    } as CollectionMap[K];
    list[idx] = updated;
    scheduleFlush();
    return updated;
  }

  async deleteById(id: string): Promise<boolean> {
    if (usingMongo) {
      const res = await this.model.deleteOne({ id });
      return (res.deletedCount || 0) > 0;
    }
    const list = fileCache[this.name] as CollectionMap[K][];
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    scheduleFlush();
    return true;
  }

  async deleteMany(predicate: Predicate<CollectionMap[K]>): Promise<number> {
    const matches = await this.find(predicate);
    if (!matches.length) return 0;
    if (usingMongo) {
      const ids = matches.map((m) => m.id);
      const res = await this.model.deleteMany({ id: { $in: ids } });
      return res.deletedCount || 0;
    }
    const ids = new Set(matches.map((m) => m.id));
    const list = fileCache[this.name] as CollectionMap[K][];
    const before = list.length;
    fileCache[this.name] = list.filter((item) => !ids.has(item.id)) as never;
    scheduleFlush();
    return before - (fileCache[this.name] as CollectionMap[K][]).length;
  }
}

export const db = {
  users: new CollectionRepo('users'),
  skills: new CollectionRepo('skills'),
  categories: new CollectionRepo('categories'),
  posts: new CollectionRepo('posts'),
  comments: new CollectionRepo('comments'),
  likes: new CollectionRepo('likes'),
  chats: new CollectionRepo('chats'),
  messages: new CollectionRepo('messages'),
  liveSessions: new CollectionRepo('liveSessions'),
  reminders: new CollectionRepo('reminders'),
  follows: new CollectionRepo('follows'),
  reviews: new CollectionRepo('reviews'),
  notifications: new CollectionRepo('notifications'),
  reports: new CollectionRepo('reports'),
  blocks: new CollectionRepo('blocks'),
  savedItems: new CollectionRepo('savedItems'),
  admins: new CollectionRepo('admins'),
  appeals: new CollectionRepo('appeals'),
  announcements: new CollectionRepo('announcements'),
  learningRequests: new CollectionRepo('learningRequests'),
};
