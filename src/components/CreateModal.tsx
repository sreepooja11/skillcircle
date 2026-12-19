import React, { useState } from 'react';
import { X, Upload, Radio, BookOpen, Megaphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { api, uploadFile } from '../lib/api.ts';
import type { PostItem, SkillLevel } from '../types.ts';

interface CreateModalProps {
  initialTab?: 'skill' | 'ad' | 'live';
  editingPost?: PostItem | null;
  onClose: () => void;
  onCreated?: (payload: { kind: 'skill' | 'ad' | 'live'; id: string }) => void;
}

const LEVELS: SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'All Levels'];

export function CreateModal({
  initialTab = 'skill',
  editingPost = null,
  onClose,
  onCreated,
}: CreateModalProps) {
  const { categories, user } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'skill' | 'ad' | 'live'>(editingPost ? editingPost.type : initialTab);
  const [title, setTitle] = useState(editingPost?.title || '');
  const [category, setCategory] = useState(editingPost?.category || categories[0]?.slug || 'study');
  const [level, setLevel] = useState<SkillLevel>(editingPost?.level || 'All Levels');
  const [description, setDescription] = useState(editingPost?.description || '');
  const [teachSkills, setTeachSkills] = useState(editingPost?.teachSkills.join(', ') || '');
  const [learnSkills, setLearnSkills] = useState(editingPost?.learnSkills.join(', ') || '');
  const [availability, setAvailability] = useState(editingPost?.availability || '');
  const [promoLink, setPromoLink] = useState(editingPost?.promoLink || '');
  const [mediaUrl, setMediaUrl] = useState(editingPost?.mediaUrl || '');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>(editingPost?.mediaType || 'none');

  // Live session specific
  const defaultSchedule = new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16);
  const [scheduledFor, setScheduledFor] = useState(defaultSchedule);
  const [startNow, setStartNow] = useState(false);
  const [recordWithConsent, setRecordWithConsent] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file: File) => {
    setUploading(true);
    setError('');
    try {
      const res = await uploadFile(file, file.name, tab === 'live' ? 'live' : 'posts');
      setMediaUrl(res.url);
      setMediaType(res.mediaType === 'video' ? 'video' : 'image');
      toast(`Uploaded via ${res.provider === 'cloudinary' ? 'Cloudinary' : 'local preview storage'}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (tab === 'live') {
        const res = await api<{ session: { id: string } }>('/api/live', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            category,
            level,
            scheduledFor: new Date(scheduledFor).toISOString(),
            startNow,
            thumbnailUrl: mediaUrl,
            recordWithConsent,
          }),
        });
        toast(startNow ? 'Live session started!' : 'Live session scheduled.', 'success');
        onCreated?.({ kind: 'live', id: res.session.id });
        onClose();
        return;
      }

      if (editingPost) {
        const res = await api<{ post: PostItem }>(`/api/posts/${editingPost.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            category,
            level,
            description,
            teachSkills,
            learnSkills,
            availability,
            mediaUrl,
            mediaType,
            promoLink: tab === 'ad' ? promoLink : undefined,
          }),
        });
        toast('Post updated.', 'success');
        onCreated?.({ kind: tab, id: res.post.id });
        onClose();
        return;
      }

      const res = await api<{ post: PostItem }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: tab,
          title,
          category,
          level,
          description,
          teachSkills,
          learnSkills,
          availability,
          mediaUrl,
          mediaType,
          promoLabel: tab === 'ad' ? 'Student-created promo' : undefined,
          promoLink: tab === 'ad' ? promoLink : undefined,
        }),
      });
      toast(tab === 'ad' ? 'Student promo published.' : 'Skill post published.', 'success');
      onCreated?.({ kind: tab, id: res.post.id });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#0E0D15]/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#171522] border border-[#E8E6F2] dark:border-[#262338] shadow-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-display font-semibold">
            {editingPost ? 'Edit post' : 'Create on SkillCircle'}
          </h2>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!editingPost && (
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F3F1FA] dark:bg-[#221F32] mb-5">
            {[
              { id: 'skill' as const, label: 'Skill Post', icon: BookOpen },
              { id: 'ad' as const, label: 'Student Promo', icon: Megaphone },
              { id: 'live' as const, label: 'Live Class', icon: Radio },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    tab === item.id
                      ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                      : 'text-[#66617A] dark:text-[#A39EB8]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'live' && user?.liveSuspended && (
          <div className="mb-4 rounded-xl bg-[#FFF2F6] dark:bg-[#351B26] border border-[#F6CBD8] dark:border-[#5D2E3F] p-3.5 text-sm text-[#A82752] dark:text-[#F8BDCE]">
            Live-hosting is currently paused after 5 verified missed sessions. You can still publish Skill Posts, Student Promos, and chat normally. Submit an appeal from your Profile page.
          </div>
        )}

        {tab === 'ad' && (
          <p className="mb-4 text-xs text-[#66617A] dark:text-[#A39EB8]">
            Community posts in the Ads feed are automatically labelled as student-created promotions (not paid ads).
          </p>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-[#FFF2F6] dark:bg-[#351B26] border border-[#F6CBD8] dark:border-[#5D2E3F] px-3.5 py-2.5 text-sm text-[#A82752] dark:text-[#F8BDCE]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Title *</label>
            <input
              type="text"
              required
              minLength={tab === 'live' ? 4 : 3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                tab === 'live'
                  ? 'e.g., Live Calculus Revision & Q&A'
                  : tab === 'ad'
                    ? 'e.g., Campus Photography Club Exhibition Call'
                    : 'e.g., Intro to Python automation for lab reports'
              }
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              >
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Level</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as SkillLevel)}
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Description *</label>
            <textarea
              required
              minLength={8}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what students will learn, bring, or collaborate on..."
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
            />
          </div>

          {tab !== 'live' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                    Skills you teach
                  </label>
                  <input
                    type="text"
                    value={teachSkills}
                    onChange={(e) => setTeachSkills(e.target.value)}
                    placeholder="React, Figma"
                    className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                    Skills you want to learn
                  </label>
                  <input
                    type="text"
                    value={learnSkills}
                    onChange={(e) => setLearnSkills(e.target.value)}
                    placeholder="Guitar, Debate"
                    className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                    Availability
                  </label>
                  <input
                    type="text"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Weekdays · 6 PM – 8 PM"
                    className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                  />
                </div>
                {tab === 'ad' && (
                  <div>
                    <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                      Optional link (https://)
                    </label>
                    <input
                      type="url"
                      value={promoLink}
                      onChange={(e) => setPromoLink(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3 rounded-xl bg-[#F6F4FC] dark:bg-[#1E1B2D] p-3.5">
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span className="font-medium">Go live immediately</span>
                <input
                  type="checkbox"
                  checked={startNow}
                  onChange={(e) => setStartNow(e.target.checked)}
                  className="w-4 h-4 accent-[#5B3FD9]"
                />
              </label>
              {!startNow && (
                <div>
                  <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                    Schedule date & time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-white dark:bg-[#11101A] px-3 py-2 text-sm"
                  />
                </div>
              )}
              <label className="flex items-start gap-2.5 text-xs text-[#565169] dark:text-[#B6B1C9] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={recordWithConsent}
                  onChange={(e) => setRecordWithConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#5B3FD9]"
                />
                <span>Allow publishing a session recording only when participants opt in with consent.</span>
              </label>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-dashed border-[#C7C2DC] dark:border-[#3A3554] text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] cursor-pointer hover:bg-[#F5F3FC] dark:hover:bg-[#221E36]">
              <Upload className="w-3.5 h-3.5" />
              <span>
                {uploading
                  ? 'Uploading...'
                  : tab === 'live'
                    ? 'Upload cover photo'
                    : 'Upload photo or video'}
              </span>
              <input
                type="file"
                accept={tab === 'live' ? 'image/*' : 'image/*,video/mp4,video/webm'}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                }}
              />
            </label>
            {mediaUrl && (
              <button
                type="button"
                onClick={() => {
                  setMediaUrl('');
                  setMediaType('none');
                }}
                className="text-xs text-[#E1497A] hover:underline"
              >
                Remove media
              </button>
            )}
          </div>

          {mediaUrl && (
            <div className="rounded-xl overflow-hidden border border-[#E8E6F2] dark:border-[#262338] max-h-48">
              {mediaType === 'video' ? (
                <video src={mediaUrl} controls className="w-full max-h-48 object-cover" />
              ) : (
                <img src={mediaUrl} alt="Upload preview" referrerPolicy="no-referrer" className="w-full h-44 object-cover" />
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#66617A] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploading || (tab === 'live' && Boolean(user?.liveSuspended))}
              className="px-5 py-2.5 rounded-xl text-sm font-medium bg-[#5B3FD9] hover:bg-[#4A2FC4] disabled:opacity-60 text-white"
            >
              {busy
                ? 'Saving...'
                : editingPost
                  ? 'Save changes'
                  : tab === 'live'
                    ? startNow
                      ? 'Start live now'
                      : 'Schedule session'
                    : tab === 'ad'
                      ? 'Publish promo'
                      : 'Publish post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
