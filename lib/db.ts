import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from './auth';
import { emitWorkspaceChanged } from './events';
import { USERNAME_PATTERN } from './security';
import type { ServerConfig, UserRecord } from './types';

interface AdminAccount {
  username: string;
  passwordHash: string;
}

interface DatabaseState {
  admin: AdminAccount | null;
  servers: ServerConfig[];
  logins: Record<string, string>;
}

export const DATA_ROOT = process.env.PANEL_DATA_DIR?.trim()
  ? path.resolve(process.env.PANEL_DATA_DIR.trim())
  : path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_ROOT, 'panel-db.json');
export const SERVERS_ROOT = path.join(DATA_ROOT, 'servers');
const BOOTSTRAP_NOTE_PATH = path.join(DATA_ROOT, 'admin-login.txt');

const globalForDb = globalThis as unknown as {
  __hanzDbLock?: Promise<void>;
  __hanzLastGoodDb?: DatabaseState;
};

function cloneDatabaseState(state: DatabaseState): DatabaseState {
  return {
    admin: state.admin ? { ...state.admin } : null,
    servers: state.servers.map((s) => ({ ...s })),
    logins: { ...state.logins },
  };
}

function ensureAdmin(state: DatabaseState): boolean {
  const username = (process.env.ADMIN_USERNAME ?? process.env.ADMIN_USER ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';

  if (USERNAME_PATTERN.test(username) && password.length >= 6 && password.length <= 128) {
    if (state.admin?.username === username && verifyPassword(password, state.admin.passwordHash)) {
      return false;
    }
    state.admin = { username, passwordHash: hashPassword(password) };
    return true;
  }
  if (state.admin) return false;

  const generated = crypto.randomBytes(9).toString('base64url');
  state.admin = { username: 'admin', passwordHash: hashPassword(generated) };
  try {
    fs.writeFileSync(
      BOOTSTRAP_NOTE_PATH,
      `Login admin Hanz Panel\nusername: admin\npassword: ${generated}\n`,
      { encoding: 'utf8', mode: 0o600 }
    );
  } catch {
    console.warn('[hanz-panel] Gagal menulis admin-login.txt.');
  }
  console.log(`[hanz-panel] Akun admin dibuat. username: admin, password: ${generated}`);
  return true;
}

function parseState(raw: string): { state: DatabaseState; legacy: boolean } {
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid database structure');

  const oldUsers: Array<{ role?: string; username?: string; passwordHash?: string }> =
    Array.isArray(parsed.users) ? parsed.users : [];
  const oldAdmin = oldUsers.find((u) => u.role === 'admin' && u.username && u.passwordHash);
  const servers = (Array.isArray(parsed.servers) ? parsed.servers : []).map(
    (item: ServerConfig & { ownerId?: string }) => {
      const server = { ...item, loginUsername: item.loginUsername ?? '' };
      delete server.ownerId;
      return server;
    }
  );

  return {
    state: {
      admin:
        parsed.admin ??
        (oldAdmin ? { username: oldAdmin.username!, passwordHash: oldAdmin.passwordHash! } : null),
      servers,
      logins: parsed.logins && typeof parsed.logins === 'object' ? parsed.logins : {},
    },
    legacy: Array.isArray(parsed.users),
  };
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(SERVERS_ROOT)) {
    fs.mkdirSync(SERVERS_ROOT, { recursive: true });
  }
}

function readDbSync(): DatabaseState {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    if (globalForDb.__hanzLastGoodDb) {
      return cloneDatabaseState(globalForDb.__hanzLastGoodDb);
    }
    const initial: DatabaseState = { admin: null, servers: [], logins: {} };
    ensureAdmin(initial);
    writeDbSync(initial);
    return initial;
  }

  try {
    const { state, legacy } = parseState(fs.readFileSync(DB_PATH, 'utf8'));
    if (ensureAdmin(state) || legacy) writeDbSync(state);
    globalForDb.__hanzLastGoodDb = cloneDatabaseState(state);
    return state;
  } catch (err) {
    console.warn('[hanz-db] Gagal membaca file database:', err);
    if (globalForDb.__hanzLastGoodDb) {
      return cloneDatabaseState(globalForDb.__hanzLastGoodDb);
    }
    return { admin: null, servers: [], logins: {} };
  }
}

function writeDbSync(state: DatabaseState): void {
  ensureDirs();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  globalForDb.__hanzLastGoodDb = cloneDatabaseState(state);
}

async function withWriteLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const prev = globalForDb.__hanzDbLock || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForDb.__hanzDbLock = prev.then(() => next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function getServerDirectory(serverId: string): string {
  ensureDirs();
  const safeId = serverId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId || safeId !== serverId) {
    throw new Error('Server ID tidak valid.');
  }
  return path.join(SERVERS_ROOT, safeId);
}

const ADMIN_ID = 'admin';

function credentialKey(passwordHash: string): string {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 10);
}

function adminPrincipal(admin: AdminAccount): UserRecord {
  return {
    id: `${ADMIN_ID}.${credentialKey(admin.passwordHash)}`,
    name: 'Admin',
    username: admin.username,
    passwordHash: admin.passwordHash,
    role: 'admin',
    createdAt: '',
  };
}

function serverPrincipal(server: ServerConfig, passwordHash: string): UserRecord {
  return {
    id: `${server.id}.${credentialKey(passwordHash)}`,
    name: server.name,
    username: server.loginUsername,
    passwordHash,
    role: 'server',
    serverId: server.id,
    createdAt: server.createdAt,
  };
}

export function getAdminAccount(): UserRecord | undefined {
  const { admin } = readDbSync();
  return admin ? adminPrincipal(admin) : undefined;
}

export function getServerAccount(username: string): UserRecord | undefined {
  const needle = username.trim().toLowerCase();
  const db = readDbSync();
  const server = db.servers.find((s) => s.loginUsername === needle);
  const hash = server ? db.logins[server.id] : undefined;
  return server && hash ? serverPrincipal(server, hash) : undefined;
}

export function getUserById(id: string): UserRecord | undefined {
  const db = readDbSync();
  const owner = id.split('.')[0];
  let principal: UserRecord | undefined;
  if (owner === ADMIN_ID) {
    principal = db.admin ? adminPrincipal(db.admin) : undefined;
  } else {
    const server = db.servers.find((s) => s.id === owner);
    const hash = db.logins[owner];
    principal = server && hash ? serverPrincipal(server, hash) : undefined;
  }
  return principal?.id === id ? principal : undefined;
}

export function listAllServers(): ServerConfig[] {
  return readDbSync().servers;
}

export function listServersForUser(user: UserRecord): ServerConfig[] {
  const servers = readDbSync().servers;
  return user.role === 'admin' ? servers : servers.filter((s) => s.id === user.serverId);
}

export function getServerById(serverId: string): ServerConfig | undefined {
  return readDbSync().servers.find((s) => s.id === serverId);
}

function assertLoginAvailable(db: DatabaseState, username: string, exceptId?: string): void {
  if (db.servers.some((s) => s.id !== exceptId && s.loginUsername === username)) {
    throw new Error('Username sudah dipakai server lain.');
  }
}

export async function createServerRecord(
  config: Omit<ServerConfig, 'id' | 'createdAt' | 'updatedAt'>,
  passwordHash: string
): Promise<ServerConfig> {
  return withWriteLock(() => {
    const db = readDbSync();
    assertLoginAvailable(db, config.loginUsername);
    const now = new Date().toISOString();
    let generatedId = crypto.randomBytes(4).toString('hex');
    while (db.servers.some((s) => s.id === generatedId)) {
      generatedId = crypto.randomBytes(4).toString('hex');
    }
    const server: ServerConfig = {
      ...config,
      id: generatedId,
      createdAt: now,
      updatedAt: now,
    };
    db.servers.push(server);
    db.logins[server.id] = passwordHash;
    writeDbSync(db);

    const dir = getServerDirectory(server.id);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    emitWorkspaceChanged('server:create');
    return server;
  });
}

export async function updateServerRecord(
  serverId: string,
  patch: Partial<
    Pick<
      ServerConfig,
      | 'loginUsername'
      | 'name'
      | 'description'
      | 'startupCommand'
      | 'port'
      | 'memoryLimitMb'
      | 'cpuLimitPercent'
      | 'autoRestart'
      | 'expiresAt'
    >
  >,
  passwordHash?: string
): Promise<ServerConfig> {
  return withWriteLock(() => {
    const db = readDbSync();
    const idx = db.servers.findIndex((s) => s.id === serverId);
    if (idx === -1) {
      throw new Error('Server tidak ditemukan.');
    }
    if (patch.loginUsername) assertLoginAvailable(db, patch.loginUsername, serverId);
    if (passwordHash) db.logins[serverId] = passwordHash;
    const updated: ServerConfig = {
      ...db.servers[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    db.servers[idx] = updated;
    writeDbSync(db);
    emitWorkspaceChanged('server:update');
    return updated;
  });
}

export async function deleteServerRecord(serverId: string): Promise<void> {
  return withWriteLock(() => {
    const db = readDbSync();
    db.servers = db.servers.filter((s) => s.id !== serverId);
    delete db.logins[serverId];
    writeDbSync(db);

    const dir = getServerDirectory(serverId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    emitWorkspaceChanged('server:delete');
  });
}
