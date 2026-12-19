import React, { useEffect, useState } from 'react';
import { X, Upload, CheckCircle2, Mail, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './Toast.tsx';
import { api, uploadFile } from '../lib/api.ts';
import type { User } from '../types.ts';

export function AuthModal() {
  const { authModalOpen, authModalMode, closeAuthModal, setSession, user } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'verify'>(authModalMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Signup fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [year, setYear] = useState('');
  const [skillsOffered, setSkillsOffered] = useState('');
  const [skillsWanted, setSkillsWanted] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Verify / Reset fields
  const [verifyCode, setVerifyCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setError('');
    }
  }, [authModalOpen, authModalMode]);

  if (!authModalOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setSession(data.user, data.token);
      toast(`Welcome back, ${data.user.name}.`, 'success');
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    setError('');
    try {
      const res = await uploadFile(file, file.name, 'avatars');
      setAvatarUrl(res.url);
      toast('Profile photo uploaded.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload image.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api<{
        user: User;
        token: string;
        verification: { sentViaEmail: boolean; previewCode?: string; message: string };
      }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name,
          username,
          email,
          phone,
          password,
          bio,
          college,
          branch,
          year,
          skillsOffered,
          skillsWanted,
          avatarUrl,
        }),
      });
      setSession(data.user, data.token);
      setVerifyMessage(data.verification.message);
      setPreviewCode(data.verification.previewCode || null);
      setMode('verify');
      toast('Account created! Verify your email to finish.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestVerify = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api<{ previewCode?: string; message: string }>('/api/auth/verify/request', {
        method: 'POST',
      });
      setVerifyMessage(res.message);
      setPreviewCode(res.previewCode || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api<{ user: User }>('/api/auth/verify/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode }),
      });
      toast('Email verified successfully.', 'success');
      if (data.user) {
        await api('/api/auth/me');
      }
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api<{ previewCode?: string; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setVerifyMessage(res.message);
      setPreviewCode(res.previewCode || null);
      setForgotStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start password reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, code: verifyCode, newPassword }),
      });
      toast('Password updated. Sign in with your new password.', 'success');
      setIdentifier(resetEmail);
      setPassword('');
      setForgotStep('request');
      setPreviewCode(null);
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#0E0D15]/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#171522] border border-[#E8E6F2] dark:border-[#262338] shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-display font-semibold text-[#14121E] dark:text-[#F4F3F8]">
              {mode === 'login' && 'Sign in to SkillCircle'}
              {mode === 'signup' && 'Create your student profile'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'verify' && 'Verify your email'}
            </h2>
            <p className="text-sm text-[#66617A] dark:text-[#A39EB8] mt-1">
              Learn. Share. Connect. Grow. Contact info stays private.
            </p>
          </div>
          <button
            onClick={closeAuthModal}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#66617A] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(mode === 'login' || mode === 'signup') && (
          <div className="flex gap-1 p-1 bg-[#F3F1FA] dark:bg-[#221F32] rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                  : 'text-[#66617A] dark:text-[#A39EB8]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#312C48] text-[#14121E] dark:text-white shadow-sm'
                  : 'text-[#66617A] dark:text-[#A39EB8]'
              }`}
            >
              Create account
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-[#FFF2F6] dark:bg-[#351B26] border border-[#F6CBD8] dark:border-[#5D2E3F] px-3.5 py-2.5 text-sm text-[#A82752] dark:text-[#F8BDCE]">
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1.5">
                Email or username
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@college.edu or username"
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setForgotStep('request');
                  setPreviewCode(null);
                  setError('');
                }}
                className="text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] disabled:opacity-60 text-white font-medium text-sm py-3 transition-colors"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Full name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Unique username *</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                  placeholder="aarav.codes"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Email (private) *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Phone (private, optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Password (8+ chars) *</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#C7C2DC] dark:border-[#3A3554] text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] cursor-pointer hover:bg-[#F5F3FC] dark:hover:bg-[#221E36]">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingAvatar ? 'Uploading...' : avatarUrl ? 'Change photo' : 'Upload photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAvatarUpload(f);
                  }}
                />
              </label>
              {avatarUrl && (
                <span className="text-xs text-[#14A383] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Uploaded
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">Short bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What do you love teaching or learning?"
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="College (optional)"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="Branch"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Year"
                className="rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                  Skills offered (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsOffered}
                  onChange={(e) => setSkillsOffered(e.target.value)}
                  placeholder="Python, Guitar"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                  Skills wanted (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsWanted}
                  onChange={(e) => setSkillsWanted(e.target.value)}
                  placeholder="Chess, Dance"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || uploadingAvatar}
              className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] disabled:opacity-60 text-white font-medium text-sm py-3 transition-colors mt-1"
            >
              {busy ? 'Creating profile...' : 'Create account'}
            </button>
          </form>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleConfirmVerify} className="space-y-4">
            <div className="rounded-xl bg-[#F4F2FC] dark:bg-[#221E36] p-3.5 text-sm text-[#413A5E] dark:text-[#C8C2E0] space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <Mail className="w-4 h-4 text-[#5B3FD9]" />
                <span>{user?.email || 'Your account'}</span>
              </div>
              <p className="text-xs leading-relaxed">
                {verifyMessage || 'Request a 6-digit verification code to confirm your account.'}
              </p>
              {previewCode && (
                <p className="font-mono text-base font-semibold text-[#5B3FD9] dark:text-[#B6A7FF] pt-1">
                  Verification code: {previewCode}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                6-digit code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-base font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRequestVerify}
                disabled={busy}
                className="flex-1 rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] py-2.5 text-sm font-medium hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              >
                Send code
              </button>
              <button
                type="submit"
                disabled={busy || verifyCode.length !== 6}
                className="flex-1 rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] disabled:opacity-60 text-white py-2.5 text-sm font-medium"
              >
                Verify
              </button>
            </div>
            <button
              type="button"
              onClick={closeAuthModal}
              className="w-full text-xs text-[#66617A] hover:underline pt-1"
            >
              Skip for now
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="space-y-4">
            {forgotStep === 'request' ? (
              <form onSubmit={handleForgotRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#565169] dark:text-[#B6B1C9] mb-1">
                    Registered email
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white py-2.5 text-sm font-medium"
                >
                  {busy ? 'Sending...' : 'Request reset code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotReset} className="space-y-3.5">
                <div className="rounded-xl bg-[#F4F2FC] dark:bg-[#221E36] p-3 text-xs text-[#413A5E] dark:text-[#C8C2E0]">
                  <p>{verifyMessage}</p>
                  {previewCode && (
                    <p className="font-mono text-sm font-semibold text-[#5B3FD9] dark:text-[#B6A7FF] mt-1">
                      Reset code: {previewCode}
                    </p>
                  )}
                </div>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit reset code"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm font-mono"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (8+ chars)"
                  className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#5B3FD9] hover:bg-[#4A2FC4] text-white py-2.5 text-sm font-medium flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{busy ? 'Updating...' : 'Update password'}</span>
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs text-[#5B3FD9] dark:text-[#A998FA] hover:underline"
            >
              Back to sign in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
