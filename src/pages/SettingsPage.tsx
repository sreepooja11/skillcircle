import React, { useEffect, useState } from 'react';
import { Moon, Sun, Upload, Shield, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { api, uploadFile } from '../lib/api.ts';
import type { AppealItem, User } from '../types.ts';

interface SettingsPageProps {
  onOpenAdmin: () => void;
}

export function SettingsPage({ onOpenAdmin }: SettingsPageProps) {
  const { user, openAuthModal, refreshMe, logout, services } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [college, setCollege] = useState(user?.college || '');
  const [branch, setBranch] = useState(user?.branch || '');
  const [year, setYear] = useState(user?.year || '');
  const [skillsOffered, setSkillsOffered] = useState(user?.skillsOffered.join(', ') || '');
  const [skillsWanted, setSkillsWanted] = useState(user?.skillsWanted.join(', ') || '');
  const [availableToTeach, setAvailableToTeach] = useState(user?.availableToTeach !== false);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [privacy, setPrivacy] = useState(
    user?.privacy || {
      showCollege: true,
      showBranchYear: true,
      allowMessagesFrom: 'everyone' as const,
      showOnlineStatus: true,
    }
  );
  const [blocked, setBlocked] = useState<Array<{ id: string; user: User }>>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setBio(user.bio);
    setPhone(user.phone || '');
    setCollege(user.college || '');
    setBranch(user.branch || '');
    setYear(user.year || '');
    setSkillsOffered(user.skillsOffered.join(', '));
    setSkillsWanted(user.skillsWanted.join(', '));
    setAvailableToTeach(user.availableToTeach);
    setAvatarUrl(user.avatarUrl);
    setPrivacy(user.privacy);

    api<{ blocked: Array<{ id: string; user: User }> }>('/api/users/me/blocks').then((r) =>
      setBlocked(r.blocked)
    );
    api<{ appeals: AppealItem[] }>('/api/users/me/appeals').then((r) => setAppeals(r.appeals));
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          bio,
          phone,
          college,
          branch,
          year,
          skillsOffered,
          skillsWanted,
          availableToTeach,
          avatarUrl,
          privacy,
        }),
      });
      await refreshMe();
      toast('Profile and privacy settings saved.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (targetId: string) => {
    await api(`/api/users/${targetId}/block`, { method: 'POST' });
    setBlocked((prev) => prev.filter((b) => b.user.id !== targetId));
    toast('Student unblocked.');
  };

  const handleAvatar = async (file: File) => {
    try {
      const up = await uploadFile(file, file.name, 'avatars');
      setAvatarUrl(up.url);
      toast('Photo uploaded. Save changes to apply.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-display font-semibold">Settings</h1>
        <button
          onClick={onOpenAdmin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
        >
          <Shield className="w-3.5 h-3.5" /> Admin Portal
        </button>
      </div>

      {/* Appearance */}
      <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 flex items-center justify-between">
        <div>
          <p className="font-display font-semibold text-sm">Appearance</p>
          <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
            Switch between light and dark mode.
          </p>
        </div>
        <button
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-sm font-medium hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
        </button>
      </section>

      {user ? (
        <>
          <form
            onSubmit={handleSave}
            className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm">Profile & Academic Details</h2>
              {!user.emailVerified && (
                <button
                  type="button"
                  onClick={() => openAuthModal('verify')}
                  className="text-xs font-medium text-[#D4941A] hover:underline"
                >
                  Verify email
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Full name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Private phone (never shown publicly)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#C7C2DC] dark:border-[#3A3554] text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Change profile photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAvatar(f);
                  }}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="College"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
              />
              <input
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="Branch"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
              />
              <input
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Year"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Skills offered</label>
                <input
                  value={skillsOffered}
                  onChange={(e) => setSkillsOffered(e.target.value)}
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Skills wanted</label>
                <input
                  value={skillsWanted}
                  onChange={(e) => setSkillsWanted(e.target.value)}
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center justify-between text-sm pt-1 cursor-pointer">
              <span>Show me as available to teach in search</span>
              <input
                type="checkbox"
                checked={availableToTeach}
                onChange={(e) => setAvailableToTeach(e.target.checked)}
                className="w-4 h-4 accent-[#5B3FD9]"
              />
            </label>

            <div className="pt-4 border-t border-[#F1EFF8] dark:border-[#242136] space-y-3">
              <h2 className="font-display font-semibold text-sm">Privacy Settings</h2>
              <p className="text-xs text-[#6E6982]">Your email and phone are always private.</p>
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>Show college on public profile</span>
                <input
                  type="checkbox"
                  checked={privacy.showCollege}
                  onChange={(e) => setPrivacy({ ...privacy, showCollege: e.target.checked })}
                  className="w-4 h-4 accent-[#5B3FD9]"
                />
              </label>
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>Show branch & year on public profile</span>
                <input
                  type="checkbox"
                  checked={privacy.showBranchYear}
                  onChange={(e) => setPrivacy({ ...privacy, showBranchYear: e.target.checked })}
                  className="w-4 h-4 accent-[#5B3FD9]"
                />
              </label>
              <label className="flex items-center justify-between text-sm cursor-pointer">
                <span>Show online status indicator</span>
                <input
                  type="checkbox"
                  checked={privacy.showOnlineStatus}
                  onChange={(e) => setPrivacy({ ...privacy, showOnlineStatus: e.target.checked })}
                  className="w-4 h-4 accent-[#5B3FD9]"
                />
              </label>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span>Who can message you directly</span>
                <select
                  value={privacy.allowMessagesFrom}
                  onChange={(e) =>
                    setPrivacy({
                      ...privacy,
                      allowMessagesFrom: e.target.value as 'everyone' | 'followers' | 'requests',
                    })
                  }
                  className="rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-2.5 py-1.5 text-xs"
                >
                  <option value="everyone">Everyone</option>
                  <option value="followers">Followers only</option>
                  <option value="requests">Message requests</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E1497A] hover:underline"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-sm font-medium"
              >
                {saving ? 'Saving...' : 'Save settings'}
              </button>
            </div>
          </form>

          {blocked.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 space-y-3">
              <h2 className="font-display font-semibold text-sm">Blocked students</h2>
              {blocked.map((b) => (
                <div key={b.id} className="flex items-center justify-between text-sm">
                  <span>
                    {b.user.name} <span className="text-xs text-[#6E6982]">@{b.user.username}</span>
                  </span>
                  <button
                    onClick={() => handleUnblock(b.user.id)}
                    className="text-xs font-medium text-[#5B3FD9] hover:underline"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </section>
          )}

          {appeals.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 space-y-3">
              <h2 className="font-display font-semibold text-sm">Your appeals & reviews</h2>
              {appeals.map((a) => (
                <div key={a.id} className="text-xs space-y-1 border-t border-[#F1EFF8] dark:border-[#242136] pt-2.5 first:border-0 first:pt-0">
                  <div className="flex justify-between font-medium">
                    <span className="capitalize">{a.type.replace('_', ' ')}</span>
                    <span className="capitalize text-[#5B3FD9] dark:text-[#A998FA]">{a.status}</span>
                  </div>
                  <p className="text-[#66617A] dark:text-[#A39EB8]">{a.reason}</p>
                  {a.adminResponse && (
                    <p className="text-[#14A383]">Admin note: {a.adminResponse}</p>
                  )}
                </div>
              ))}
            </section>
          )}
        </>
      ) : (
        <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-6 text-center space-y-3">
          <p className="text-sm text-[#66617A] dark:text-[#A39EB8]">
            Sign in to edit your profile, privacy preferences, and blocked users.
          </p>
          <button
            onClick={() => openAuthModal('login')}
            className="px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium"
          >
            Sign in
          </button>
        </section>
      )}

      {/* External Service Status (honest configuration visibility) */}
      {services && (
        <section className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-5 space-y-3">
          <h2 className="font-display font-semibold text-sm">Connected Services Setup</h2>
          <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
            Configure API keys in your server environment (`.env`) to enable external providers.
          </p>
          <div className="divide-y divide-[#F1EFF8] dark:divide-[#242136] text-xs">
            {[
              { name: 'MongoDB Atlas', svc: services.database, detail: services.database.mode },
              { name: 'LiveKit WebRTC', svc: services.livekit, detail: services.livekit.configured ? 'Live video enabled' : 'Keys needed for video/audio' },
              { name: 'Cloudinary Media', svc: services.cloudinary, detail: services.cloudinary.configured ? 'Cloud CDN active' : 'Using validated local preview uploads' },
              { name: 'Email SMTP', svc: services.email, detail: services.email.configured ? 'Live email active' : 'Preview verification codes active' },
            ].map((row) => (
              <div key={row.name} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-[#14121E] dark:text-[#F4F3F8]">{row.name}</p>
                  <p className="text-[#6E6982] font-mono text-[11px]">{row.svc.requiredEnv.join(', ')}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                    row.svc.configured ? 'text-[#14A383]' : 'text-[#D4941A]'
                  }`}
                >
                  {row.svc.configured ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  <span>{row.detail}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
