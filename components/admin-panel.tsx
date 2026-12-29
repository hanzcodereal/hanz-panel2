'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCw, Square, Trash2, Search, Server, ExternalLink } from 'lucide-react';
import { apiFetch, buildAuthHeaders } from '@/lib/api';
import { connectSseStream } from '@/lib/sse';
import { showConfirmDialog, showErrorToast, showSuccessToast } from '@/lib/alerts';
import type { AdminServerSummary } from '@/lib/types';

const STATUS_LABEL = {
  running: 'berjalan',
  starting: 'memulai',
  installing: 'memasang',
  stopping: 'berhenti',
  stopped: 'mati',
  error: 'error',
};

interface AdminPanelTabProps {
  onOpenServer: (serverId: string) => void;
  onWorkspaceRefresh: () => void;
}

export default function AdminPanelTab({ onOpenServer, onWorkspaceRefresh }: AdminPanelTabProps) {
  const [servers, setServers] = useState<AdminServerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const refreshRef = useRef(onWorkspaceRefresh);

  useEffect(() => {
    refreshRef.current = onWorkspaceRefresh;
  }, [onWorkspaceRefresh]);

  useEffect(() => {
    let active = true;
    const disconnect = connectSseStream({
      url: '/api/stream?scope=admin',
      getHeaders: buildAuthHeaders,
      onEvent: (eventName, payload) => {
        if (!active) return;
        if (eventName === 'auth-error') {
          refreshRef.current();
          return;
        }
        if (eventName !== 'snapshot' || !payload || typeof payload !== 'object') return;
        const data = payload as { servers?: AdminServerSummary[] };
        if (Array.isArray(data.servers)) setServers(data.servers);
        setLoading(false);
      },
      onHttpError: (status) => {
        if (!active) return;
        setLoading(false);
        if (status === 401 || status === 403) refreshRef.current();
      },
    });
    return () => {
      active = false;
      disconnect();
    };
  }, []);

  async function run(serverId: string, task: () => Promise<unknown>, done: string) {
    setBusyId(serverId);
    try {
      await task();
      void showSuccessToast(done);
    } catch (err) {
      void showErrorToast('Aksi gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyId(null);
    }
  }

  function power(serverId: string, action: 'start' | 'restart' | 'stop', done: string) {
    void run(
      serverId,
      () => apiFetch(`/api/servers/${serverId}/power`, { method: 'POST', body: JSON.stringify({ action }) }),
      done
    );
  }

  async function remove(server: AdminServerSummary) {
    const confirmed = await showConfirmDialog({
      title: `Hapus server "${server.name}"?`,
      text: 'Server dihentikan dan seluruh filenya dihapus permanen.',
      confirmText: 'Hapus server',
      cancelText: 'Batal',
      destructive: true,
    });
    if (!confirmed) return;
    await run(server.id, () => apiFetch(`/api/servers/${server.id}`, { method: 'DELETE' }), 'Server dihapus');
  }

  const query = search.trim().toLowerCase();
  const visible = servers.filter((s) =>
    `${s.name} ${s.loginUsername} ${s.port}`.toLowerCase().includes(query)
  );
  const iconButton =
    'w-9 h-9 rounded-sm bg-zinc-800 hover:bg-zinc-700 inline-flex items-center justify-center transition-colors disabled:opacity-40';

  return (
    <div className="space-y-4 pb-12">
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          aria-label="Cari server"
          placeholder="Cari nama, username, atau port"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="field-input pl-9 pr-3"
        />
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">Memuat server...</p>
      ) : visible.length === 0 ? (
        <p className="ptero-row p-6 text-sm text-zinc-500">
          {servers.length === 0 ? 'Belum ada server. Tekan Buat Server di kanan atas.' : 'Tidak ada server yang cocok.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {visible.map((s) => {
            const running = s.metrics.status === 'running';
            const busy = busyId === s.id;
            return (
              <li key={s.id} className="ptero-row p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenServer(s.id)}
                  className="flex-1 min-w-0 flex items-center gap-4 text-left"
                >
                  <span className="w-10 h-10 shrink-0 rounded-full bg-zinc-700 inline-flex items-center justify-center">
                    <Server className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base truncate">{s.name}</span>
                    <span className="block text-xs text-zinc-400 truncate tabular-nums">
                      {s.loginUsername ? `Login: ${s.loginUsername}` : 'Belum ada login, atur di pengaturan'}
                      , port {s.port}, {STATUS_LABEL[s.metrics.status]}
                    </span>
                  </span>
                  <span className={`ml-auto w-1.5 h-10 rounded-full ${running ? 'bg-emerald-500' : 'bg-red-500'}`} />
                </button>
                <div className="flex gap-1.5">
                  <button type="button" disabled={busy || running} className={iconButton} aria-label="Jalankan" onClick={() => power(s.id, 'start', 'Server dijalankan')}>
                    <Play className="w-4 h-4" />
                  </button>
                  <button type="button" disabled={busy || !running} className={iconButton} aria-label="Restart" onClick={() => power(s.id, 'restart', 'Server di-restart')}>
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button type="button" disabled={busy || !running} className={iconButton} aria-label="Hentikan" onClick={() => power(s.id, 'stop', 'Server dihentikan')}>
                    <Square className="w-4 h-4" />
                  </button>
                  <button type="button" className={iconButton} aria-label="Buka server" onClick={() => onOpenServer(s.id)}>
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button type="button" disabled={busy} className={`${iconButton} text-red-400`} aria-label="Hapus server" onClick={() => void remove(s)}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
