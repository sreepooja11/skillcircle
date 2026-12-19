import React, { useCallback, useEffect, useState } from 'react';
import { Shield, CheckCircle2, XCircle, Trash2, EyeOff, Eye, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/Toast.tsx';
import { api } from '../lib/api.ts';
import { categoryLabel, formatSchedule, timeAgo } from '../lib/format.ts';
import type {
  AnnouncementItem,
  AppealItem,
  Category,
  LiveSession,
  PostItem,
  User,
} from '../types.ts';

interface ReportRow {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string;
  status: string;
  reporter: User | null;
  createdAt: string;
}

export function AdminPage() {
  const { user, adminInitialized, setSession, refreshSystemStatus } = useAuth();
  const { toast } = useToast();

  // First-run Admin Claim form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [setupPasscode, setSetupPasscode] = useState('');
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState('');

  // Dashboard state
  const [tab, setTab] = useState<
    'overview' | 'users' | 'reports' | 'posts' | 'live' | 'appeals' | 'categories' | 'announcements'
  >('overview');
  const [stats, setStats] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  // New Category / Announcement
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const isAdmin = user?.role === 'admin';

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [ov, us, rp, ps, lv, ap, ct, an] = await Promise.all([
        api<{ stats: Record<string, number> }>('/api/admin/overview'),
        api<{ users: User[] }>('/api/admin/users'),
        api<{ reports: ReportRow[] }>('/api/admin/reports'),
        api<{ posts: PostItem[] }>('/api/admin/posts'),
        api<{ sessions: LiveSession[] }>('/api/admin/live'),
        api<{ appeals: AppealItem[] }>('/api/admin/appeals'),
        api<{ categories: Category[] }>('/api/admin/categories'),
        api<{ announcements: AnnouncementItem[] }>('/api/admin/announcements'),
      ]);
      setStats(ov.stats);
      setUsers(us.users);
      setReports(rp.reports);
      setPosts(ps.posts);
      setSessions(lv.sessions);
      setAppeals(ap.appeals);
      setCategories(ct.categories);
      setAnnouncements(an.announcements);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load admin data.', 'error');
    }
  }, [isAdmin, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await api<{ user: User; token: string }>('/api/auth/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ name, email, username, password, setupPasscode }),
      });
      setSession(res.user, res.token);
      toast('Admin account created and locked to your credentials.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await api<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: loginId, password: loginPass }),
      });
      if (res.user.role !== 'admin') {
        setAuthError('That account does not have administrator permissions.');
        return;
      }
      setSession(res.user, res.token);
      toast('Signed in to Admin Portal.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-6 space-y-4">
        <div className="flex items-center gap-2 font-display font-semibold text-lg">
          <Shield className="w-5 h-5 text-[#5B3FD9]" />
          <span>{adminInitialized ? 'Admin Sign In' : 'First-Run Admin Setup'}</span>
        </div>
        <p className="text-xs text-[#66617A] dark:text-[#A39EB8] leading-relaxed">
          {adminInitialized
            ? 'Enter your administrator credentials to open the separate moderation portal.'
            : 'No administrator account exists yet. Create the first admin account now — this setup form locks permanently once claimed.'}
        </p>

        {authError && (
          <div className="rounded-xl bg-[#FFF2F6] dark:bg-[#351B26] p-3 text-xs text-[#A82752] dark:text-[#F8BDCE]">
            {authError}
          </div>
        )}

        {!adminInitialized ? (
          <form onSubmit={handleClaimAdmin} className="space-y-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Admin name"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <input
              required
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
              placeholder="Admin username"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Admin email"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Strong password (8+ chars)"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <input
              type="password"
              value={setupPasscode}
              onChange={(e) => setSetupPasscode(e.target.value)}
              placeholder="ADMIN_SETUP_PASSWORD (only if set in .env)"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white py-2.5 text-sm font-medium"
            >
              Claim admin account
            </button>
          </form>
        ) : (
          <form onSubmit={handleAdminLogin} className="space-y-3">
            <input
              required
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="Admin email or username"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white py-2.5 text-sm font-medium"
            >
              Sign in as Admin
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-display font-semibold flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#5B3FD9]" /> Moderation & Admin Portal
          </h1>
          <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">
            Protected administrator console for users, reports, live moderation, missed sessions, and appeals.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="px-3.5 py-2 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] text-xs font-medium"
        >
          Refresh data
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto no-scrollbar p-1 rounded-xl bg-[#F2F0FA] dark:bg-[#1E1B2D]">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'users', label: `Users (${users.length})` },
          { id: 'reports', label: `Reports (${reports.filter((r) => r.status === 'open').length})` },
          { id: 'posts', label: `Posts (${posts.length})` },
          { id: 'live', label: `Live (${sessions.length})` },
          { id: 'appeals', label: `Appeals (${appeals.filter((a) => a.status === 'pending').length})` },
          { id: 'categories', label: 'Categories' },
          { id: 'announcements', label: 'Announcements' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums ${
              tab === t.id
                ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                : 'text-[#66617A] dark:text-[#A39EB8]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {[
            { label: 'Active users', value: stats.usersCount || 0 },
            { label: 'Skill posts', value: stats.postsCount || 0 },
            { label: 'Student promos', value: stats.adsCount || 0 },
            { label: 'Live now', value: stats.liveNowCount || 0 },
            { label: 'Upcoming live', value: stats.scheduledCount || 0 },
            { label: 'Open reports', value: stats.openReports || 0 },
            { label: 'Pending appeals', value: stats.pendingAppeals || 0 },
            { label: 'Suspended hosts', value: stats.suspendedHosts || 0 },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4"
            >
              <p className="text-xs text-[#6E6982] dark:text-[#9892AD]">{k.label}</p>
              <p className="text-2xl font-display font-semibold mt-1 tabular-nums">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EAE8F3] dark:border-[#262338] text-[#6E6982]">
              <tr>
                <th className="p-3 font-medium">Student</th>
                <th className="p-3 font-medium">Missed</th>
                <th className="p-3 font-medium">Live status</th>
                <th className="p-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF8] dark:divide-[#242136]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <p className="font-medium text-[#14121E] dark:text-[#F4F3F8]">{u.name}</p>
                    <p className="text-[#6E6982]">@{u.username} · {u.role}</p>
                  </td>
                  <td className="p-3 tabular-nums">{u.missedSessionsCount || 0} / 5</td>
                  <td className="p-3">
                    {u.liveSuspended ? (
                      <span className="text-[#E1497A] font-medium">Live paused</span>
                    ) : (
                      <span className="text-[#14A383] font-medium">Active</span>
                    )}
                  </td>
                  <td className="p-3 flex gap-2">
                    <button
                      onClick={async () => {
                        await api(`/api/admin/users/${u.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ liveSuspended: !u.liveSuspended }),
                        });
                        toast(u.liveSuspended ? 'Live-hosting restored.' : 'Live-hosting paused.');
                        loadAll();
                      }}
                      className="text-[#5B3FD9] hover:underline font-medium"
                    >
                      {u.liveSuspended ? 'Restore live' : 'Pause live'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-[#6E6982]">No reports in queue.</p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs space-y-1">
                  <p className="font-semibold">
                    {r.reason} · <span className="capitalize text-[#6E6982]">{r.targetType}</span>
                  </p>
                  <p className="text-[#565169] dark:text-[#B6B1C9]">{r.details || 'No additional details.'}</p>
                  <p className="text-[#7A758E] tabular-nums">
                    Reported by {r.reporter?.name || 'Member'} · {timeAgo(r.createdAt)} · Status: {r.status}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0 text-xs">
                  <button
                    onClick={async () => {
                      await api(`/api/admin/reports/${r.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'resolved' }),
                      });
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#14A383] text-white font-medium"
                  >
                    Resolve
                  </button>
                  <button
                    onClick={async () => {
                      await api(`/api/admin/reports/${r.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'dismissed' }),
                      });
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-2.5">
          {posts.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold truncate">{p.title}</p>
                <p className="text-[#6E6982]">
                  {p.type === 'ad' ? 'Student promo' : 'Skill post'} · {categoryLabel(p.category)} · by {p.author?.name}{' '}
                  {p.hidden ? '· Hidden' : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={async () => {
                    await api(`/api/admin/posts/${p.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ hidden: !p.hidden }),
                    });
                    loadAll();
                  }}
                  className="p-2 rounded-lg hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
                  title={p.hidden ? 'Unhide post' : 'Hide post'}
                >
                  {p.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button
                  onClick={async () => {
                    await api(`/api/admin/posts/${p.id}`, { method: 'DELETE' });
                    loadAll();
                  }}
                  className="p-2 rounded-lg text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26]"
                  title="Delete post"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'live' && (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <p className="font-semibold text-sm">{s.title}</p>
                <p className="text-[#6E6982]">
                  {s.host?.name} · {categoryLabel(s.category)} · Status: <span className="font-medium">{s.status}</span> ·{' '}
                  {formatSchedule(s.scheduledFor)}
                </p>
              </div>
              <div className="flex gap-2 shrink-0 flex-wrap">
                {s.status === 'live' && (
                  <button
                    onClick={async () => {
                      await api(`/api/admin/live/${s.id}/end`, { method: 'POST' });
                      toast('Session ended.');
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#DFDCEB] dark:border-[#2E2A44]"
                  >
                    Force end
                  </button>
                )}
                {!s.missedVerified && s.status !== 'missed' && (
                  <button
                    onClick={async () => {
                      await api(`/api/admin/live/${s.id}/verify-missed`, {
                        method: 'POST',
                        body: JSON.stringify({ note: 'Verified no-show by moderator' }),
                      });
                      toast('Marked as verified missed session (5-strike rule applied).', 'success');
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#D4941A] text-white font-medium inline-flex items-center gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Verify missed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'appeals' && (
        <div className="space-y-3">
          {appeals.length === 0 ? (
            <p className="text-sm text-[#6E6982]">No appeals submitted yet.</p>
          ) : (
            appeals.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-semibold">
                    {a.user?.name || 'Student'} · <span className="capitalize">{a.type.replace('_', ' ')}</span> · {a.status}
                  </p>
                  <p className="text-[#565169] dark:text-[#B6B1C9]">{a.reason}</p>
                </div>
                {a.status === 'pending' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        await api(`/api/admin/appeals/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'approved', adminResponse: 'Appeal approved.' }),
                        });
                        toast('Appeal approved.', 'success');
                        loadAll();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#14A383] text-white font-medium inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={async () => {
                        await api(`/api/admin/appeals/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'rejected', adminResponse: 'Insufficient evidence.' }),
                        });
                        toast('Appeal rejected.');
                        loadAll();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#E1497A] text-white font-medium inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api('/api/admin/categories', {
                  method: 'POST',
                  body: JSON.stringify({ name: catName, description: catDesc, accent: 'violet' }),
                });
                setCatName('');
                setCatDesc('');
                await loadAll();
                await refreshSystemStatus();
                toast('Category added.', 'success');
              } catch (err) {
                toast(err instanceof Error ? err.message : 'Unable to add category.', 'error');
              }
            }}
            className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New category name"
              className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm flex-1"
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description"
              className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm flex-1"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium">
              Add
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {categories.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-sm">{c.name}</p>
                  <p className="text-[#6E6982]">{c.description}</p>
                </div>
                <button
                  onClick={async () => {
                    await api(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                    await loadAll();
                    await refreshSystemStatus();
                  }}
                  className="p-2 text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api('/api/admin/announcements', {
                method: 'POST',
                body: JSON.stringify({ title: annTitle, body: annBody, audience: 'all', pinned: true }),
              });
              setAnnTitle('');
              setAnnBody('');
              toast('Announcement broadcast live!', 'success');
              loadAll();
            }}
            className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 space-y-2.5"
          >
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={2}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Write a campus update..."
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm resize-none"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#5B3FD9] text-white text-sm font-medium">
              Publish announcement
            </button>
          </form>

          <div className="space-y-2.5">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl bg-white dark:bg-[#171522] border border-[#EAE8F3] dark:border-[#262338] p-4 flex items-start justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-sm">{a.title}</p>
                  <p className="text-[#565169] dark:text-[#B6B1C9] mt-1">{a.body}</p>
                </div>
                <button
                  onClick={async () => {
                    await api(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                    loadAll();
                  }}
                  className="p-2 text-[#E1497A] hover:bg-[#FFF2F6] dark:hover:bg-[#351B26] rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
