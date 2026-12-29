'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { showErrorAlert, showSuccessToast } from '@/lib/alerts';

export default function ServerLoginCard({ serverId, current }: { serverId: string; current: string }) {
  const [username, setUsername] = useState(current);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/servers/${serverId}`, {
        method: 'PATCH',
        body: JSON.stringify({ loginUsername: username, ...(password ? { loginPassword: password } : {}) }),
      });
      setPassword('');
      void showSuccessToast('Login server disimpan', username);
    } catch (err) {
      await showErrorAlert('Gagal menyimpan login', err instanceof Error ? err.message : 'Coba lagi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="ptero-login p-4 sm:p-5 space-y-3">
      <h3 className="text-xs font-semibold">Login server</h3>
      <div className="grid sm:grid-cols-2 gap-3">
        <input aria-label="Username server" placeholder="Username server" autoComplete="off" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} className="field-input px-3" />
        <input aria-label="Password baru" type="password" placeholder={current ? 'Password baru (opsional)' : 'Password'} autoComplete="new-password" required={!current} minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="field-input px-3" />
      </div>
      <button type="submit" disabled={saving} className="h-9 px-4 btn-primary text-xs font-semibold">
        {saving ? 'Menyimpan...' : 'Simpan login'}
      </button>
    </form>
  );
}
