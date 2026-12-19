import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { api, getApiToken, setApiToken } from '../lib/api.ts';
import type { Category, ServiceStatus, User } from '../types.ts';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  categories: Category[];
  services: ServiceStatus | null;
  adminInitialized: boolean;
  unreadNotifications: number;
  unreadMessages: number;
  onlineUsers: Set<string>;
  socket: Socket | null;
  authModalOpen: boolean;
  authModalMode: 'login' | 'signup' | 'forgot' | 'verify';
  openAuthModal: (mode?: 'login' | 'signup' | 'forgot' | 'verify') => void;
  closeAuthModal: () => void;
  refreshMe: () => Promise<void>;
  refreshSystemStatus: () => Promise<void>;
  setSession: (user: User, token: string) => void;
  logout: () => Promise<void>;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
  setUnreadMessages: React.Dispatch<React.SetStateAction<number>>;
}

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceStatus | null>(null);
  const [adminInitialized, setAdminInitialized] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | 'forgot' | 'verify'>('login');
  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const [statusData, catData] = await Promise.all([
        api<{ adminInitialized: boolean; services: ServiceStatus }>('/api/auth/status'),
        api<{ categories: Category[] }>('/api/posts/categories'),
      ]);
      setAdminInitialized(statusData.adminInitialized);
      setServices(statusData.services);
      setCategories(catData.categories);
    } catch {
      // ignore initial status error
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api<{
        user: User;
        unreadNotifications: number;
        unreadMessagesCount: number;
      }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications || 0);
      setUnreadMessages(data.unreadMessagesCount || 0);
    } catch {
      setUser(null);
      setUnreadNotifications(0);
      setUnreadMessages(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSystemStatus();
    refreshMe();
  }, [refreshSystemStatus, refreshMe]);

  // Manage real Socket.IO connection synced to auth session
  useEffect(() => {
    const token = getApiToken();
    const s = io({
      withCredentials: true,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = s;
    setSocketState(s);

    s.on('presence:snapshot', (ids: string[]) => {
      setOnlineUsers(new Set(ids));
    });

    s.on('presence:update', ({ userId, online }: { userId: string; online: boolean }) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId);
        else next.delete(userId);
        return next;
      });
    });

    s.on('notification:new', () => {
      setUnreadNotifications((c) => c + 1);
    });

    s.on('chat:updated', (payload: { unreadCount?: number; message?: { senderId: string } }) => {
      if (payload?.message && user && payload.message.senderId !== user.id) {
        setUnreadMessages((c) => c + 1);
      }
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocketState(null);
    };
  }, [user?.id]);

  const setSession = useCallback((nextUser: User, token: string) => {
    setApiToken(token);
    setUser(nextUser);
    refreshMe();
    refreshSystemStatus();
  }, [refreshMe, refreshSystemStatus]);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setApiToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'signup' | 'forgot' | 'verify' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        categories,
        services,
        adminInitialized,
        unreadNotifications,
        unreadMessages,
        onlineUsers,
        socket: socketState,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        refreshMe,
        refreshSystemStatus,
        setSession,
        logout,
        setUnreadNotifications,
        setUnreadMessages,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
