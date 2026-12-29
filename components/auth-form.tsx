'use client';

import React, { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setAuthToken } from '@/lib/api';
import { useThemeMode } from '@/lib/theme';
import { showSuccessToast } from '@/lib/alerts';
import type { PublicUser } from '@/lib/types';
import { EyeIcon } from './brand';

interface AuthScreenProps {
  portal?: 'server' | 'admin';
}

function getSafeNextPath(portal: 'server' | 'admin'): string {
  const fallback = portal === 'admin' ? '/admin/server' : '/';
  if (typeof window === 'undefined') return fallback;
  try {
    const nextParam = new URLSearchParams(window.location.search).get('next');
    if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) return fallback;

    const isAdminPath = nextParam === '/admin' || nextParam.startsWith('/admin/');
    if (portal === 'admin' && !isAdminPath) return fallback;
    if (portal === 'server' && isAdminPath) return fallback;
    return nextParam === '/admin' ? fallback : nextParam;
  } catch {
    return fallback;
  }
}

export default function AuthScreen({ portal = 'server' }: AuthScreenProps) {
  const router = useRouter();
  useThemeMode();

  const isAdmin = portal === 'admin';
  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      try {
        const res = await apiFetch<{ user: PublicUser | null }>('/api/auth/me');
        if (!active || !res.user) return;
        const goesToAdmin = res.user.role === 'admin';
        if (isAdmin && goesToAdmin) router.replace(getSafeNextPath('admin'));
        if (!isAdmin && !goesToAdmin) router.replace(getSafeNextPath('server'));
      } catch {

      }
    }
    void checkExistingSession();
    return () => {
      active = false;
    };
  }, [isAdmin, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, portal }),
      });
      setAuthToken(data.token);
      void showSuccessToast('Berhasil masuk', data.user.name);
      router.replace(getSafeNextPath(portal));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tidak bisa masuk. Coba lagi.');
      setLoading(false);
    }
  }

  const fieldLabel = 'block mb-1.5 text-xs font-semibold text-zinc-300';

  return (
    <main id="main" className="dark min-h-screen flex items-center justify-center bg-black text-zinc-100 px-4 py-10">
      <div className="w-full max-w-2xl">
        <h1 className="text-center text-2xl font-medium mb-5">
          {isAdmin ? 'Masuk Admin' : 'Masuk ke Server'}
        </h1>
        <form onSubmit={handleSubmit} noValidate className="ptero-login p-6 flex flex-col md:flex-row gap-6 md:items-center">
          <img
            src={isAdmin ? '/pterodactyl-panel.png' : '/pterodactyl-logo.png'}
            alt=""
            className="w-32 md:w-48 mx-auto shrink-0"
          />
          <div className="flex-1 min-w-0 space-y-4">
            <div>
              <label htmlFor={usernameId} className={fieldLabel}>
                {isAdmin ? 'Username admin' : 'Username server'}
              </label>
              <input
                id={usernameId}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                aria-describedby={error ? errorId : undefined}
                className="field-input px-3"
              />
            </div>
            <div>
              <label htmlFor={passwordId} className={fieldLabel}>
                Password
              </label>
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={error ? errorId : undefined}
                  className="field-input pl-3 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-0 top-0 w-11 h-11 inline-flex items-center justify-center text-zinc-400"
                >
                  <EyeIcon className="w-5 h-5" off={showPassword} />
                </button>
              </div>
            </div>
            <div id={errorId} role="alert" className="min-h-5 text-sm text-red-400">
              {error}
            </div>
            <button type="submit" disabled={loading || !username.trim() || !password} className="w-full h-11 btn-primary text-sm font-semibold">
              {loading ? 'Memproses...' : 'Masuk'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
