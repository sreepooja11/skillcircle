import { useState } from 'react';
import {
  Home,
  Search,
  MessageCircle,
  Megaphone,
  User as UserIcon,
  Bell,
  Settings,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';
import { ToastProvider, useToast } from './components/Toast.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CreateModal } from './components/CreateModal.tsx';
import { ReportModal } from './components/ReportModal.tsx';
import { NotificationsDrawer } from './pages/NotificationsDrawer.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { AdsPage } from './pages/AdsPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { LiveRoomPage } from './pages/LiveRoomPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { api } from './lib/api.ts';
import type { AppRoute, NotificationItem, PostItem } from './types.ts';

function SkillCircleShell() {
  const { user, openAuthModal, unreadNotifications, unreadMessages } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [route, setRoute] = useState<AppRoute>({ page: 'home' });
  const [notifOpen, setNotifOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createTab, setCreateTab] = useState<'skill' | 'ad' | 'live'>('skill');
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [reportPost, setReportPost] = useState<PostItem | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const openCreate = (tab: 'skill' | 'ad' | 'live' = 'skill') => {
    if (!user) return openAuthModal('login');
    setEditingPost(null);
    setCreateTab(tab);
    setCreateOpen(true);
  };

  const openEditPost = (post: PostItem) => {
    setEditingPost(post);
    setCreateTab(post.type);
    setCreateOpen(true);
  };

  const startChatWith = async (peerId: string) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await api<{ chat: { id: string } }>('/api/chats/start', {
        method: 'POST',
        body: JSON.stringify({ peerId }),
      });
      setRoute({ page: 'chat', chatId: res.chat.id });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to start chat.', 'error');
    }
  };

  const handleNotificationNav = (n: NotificationItem) => {
    if (n.linkType === 'chat' && n.linkId) {
      setRoute({ page: 'chat', chatId: n.linkId });
    } else if (n.linkType === 'live' && n.linkId) {
      setRoute({ page: 'live', sessionId: n.linkId });
    } else if (n.linkType === 'profile') {
      setRoute({ page: 'profile', userId: n.linkId });
    } else {
      setRoute({ page: 'home' });
    }
  };

  const navItems: Array<{
    id: 'home' | 'search' | 'chat' | 'ads' | 'profile';
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'chat', label: 'Chat', icon: MessageCircle, badge: unreadMessages },
    { id: 'ads', label: 'Ads', icon: Megaphone },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const isNavActive = (id: string) => route.page === id;

  return (
    <div className="min-h-screen bg-[#FAFAFC] dark:bg-[#0E0D15] text-[#14121E] dark:text-[#F4F3F8] transition-colors">
      {/* Top Bar — 3-zone single-row contract */}
      <header className="sticky top-0 z-40 h-14 bg-white/90 dark:bg-[#13111D]/90 backdrop-blur-md border-b border-[#EAE8F3] dark:border-[#242136]">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            onClick={() => setRoute({ page: 'home' })}
            className="font-display font-bold text-lg tracking-tight text-[#5B3FD9] dark:text-[#A998FA] whitespace-nowrap shrink-0"
          >
            SkillCircle
          </button>

          {/* Zone 2: Primary desktop navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#565169] dark:text-[#B0ABC4]">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setRoute({ page: item.id } as AppRoute)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isNavActive(item.id)
                    ? 'text-[#5B3FD9] dark:text-[#A998FA] font-semibold'
                    : 'hover:text-[#14121E] dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="ml-1.5 text-[11px] font-semibold text-[#E1497A] tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => (user ? setNotifOpen(true) : openAuthModal('login'))}
              className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#565169] dark:text-[#B0ABC4] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E1497A] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <button
              onClick={toggleTheme}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#565169] dark:text-[#B0ABC4] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              aria-label="Toggle light or dark mode"
              title="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-[18px] h-[18px]" /> : <Sun className="w-[18px] h-[18px]" />}
            </button>

            <button
              onClick={() => setRoute({ page: 'settings' })}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#565169] dark:text-[#B0ABC4] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>

            {user ? (
              <button
                onClick={() => openCreate('skill')}
                className="ml-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Create</span>
              </button>
            ) : (
              <button
                onClick={() => openAuthModal('login')}
                className="ml-1 px-4 py-2 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 pt-5 pb-24 md:pb-10">
        {route.page === 'home' && (
          <HomePage
            initialCategory={route.category}
            refreshTick={refreshTick}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
            onOpenLive={(sessionId) => setRoute({ page: 'live', sessionId })}
            onOpenCreate={openCreate}
            onEditPost={openEditPost}
            onReportPost={(post) => setReportPost(post)}
            onMessageAuthor={startChatWith}
          />
        )}

        {route.page === 'search' && (
          <SearchPage
            initialQuery={route.q}
            initialCategory={route.category}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
            onOpenLive={(sessionId) => setRoute({ page: 'live', sessionId })}
            onMessageAuthor={startChatWith}
          />
        )}

        {route.page === 'chat' && (
          <ChatPage
            initialChatId={route.chatId}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
          />
        )}

        {route.page === 'ads' && (
          <AdsPage
            refreshTick={refreshTick}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
            onOpenCreate={openCreate}
            onEditPost={openEditPost}
            onReportPost={(post) => setReportPost(post)}
            onMessageAuthor={startChatWith}
          />
        )}

        {route.page === 'profile' && (
          <ProfilePage
            userId={route.userId}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
            onOpenLive={(sessionId) => setRoute({ page: 'live', sessionId })}
            onOpenSettings={() => setRoute({ page: 'settings' })}
            onMessageAuthor={startChatWith}
            onEditPost={openEditPost}
          />
        )}

        {route.page === 'live' && (
          <LiveRoomPage
            sessionId={route.sessionId}
            onBack={() => setRoute({ page: 'home' })}
            onOpenProfile={(userId) => setRoute({ page: 'profile', userId })}
          />
        )}

        {route.page === 'settings' && (
          <SettingsPage onOpenAdmin={() => setRoute({ page: 'admin' })} />
        )}

        {route.page === 'admin' && <AdminPage />}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-[#13111D]/95 backdrop-blur-md border-t border-[#EAE8F3] dark:border-[#242136]"
        aria-label="Primary navigation"
      >
        <div className="grid grid-cols-5 h-full items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                onClick={() => setRoute({ page: item.id } as AppRoute)}
                className={`relative flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
                  active
                    ? 'text-[#5B3FD9] dark:text-[#A998FA]'
                    : 'text-[#6E6982] dark:text-[#9892AD]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.4 : 1.9} />
                  {item.badge ? (
                    <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#E1497A] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] font-medium mt-1 leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <AuthModal />
      <NotificationsDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onNavigate={handleNotificationNav}
      />
      {createOpen && (
        <CreateModal
          initialTab={createTab}
          editingPost={editingPost}
          onClose={() => {
            setCreateOpen(false);
            setEditingPost(null);
          }}
          onCreated={(payload) => {
            setRefreshTick((t) => t + 1);
            if (payload.kind === 'live') setRoute({ page: 'live', sessionId: payload.id });
            if (payload.kind === 'ad') setRoute({ page: 'ads' });
          }}
        />
      )}
      {reportPost && (
        <ReportModal
          targetType="post"
          targetId={reportPost.id}
          targetLabel={reportPost.title}
          onClose={() => setReportPost(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SkillCircleShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
