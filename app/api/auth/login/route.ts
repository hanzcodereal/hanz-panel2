import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, signSessionToken, toPublicUser, verifyPassword } from '@/lib/auth';
import { getAdminAccount, getServerAccount } from '@/lib/db';
import { clearFailures, lockedSeconds, recordFailure, throttleKey } from '@/lib/login-throttle';

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip') || 'unknown';
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
    }

    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const portal = body.portal === 'admin' ? 'admin' : 'server';
    if (!username || !password) {
      return NextResponse.json({ error: 'Username dan password wajib diisi.' }, { status: 400 });
    }

    const key = throttleKey(clientIp(req), `${portal}:${username}`);
    const wait = lockedSeconds(key);
    if (wait > 0) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan. Coba lagi dalam ${wait} detik.` },
        { status: 429 }
      );
    }

    const user = portal === 'admin' ? getAdminAccount() : getServerAccount(username);
    if (!user || user.username !== username || !verifyPassword(password, user.passwordHash)) {
      recordFailure(key);
      return NextResponse.json({ error: 'Username atau password salah.' }, { status: 401 });
    }

    clearFailures(key);
    const token = signSessionToken(user);
    const res = NextResponse.json({ user: toPublicUser(user), token });
    attachSessionCookie(res, token, req);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal masuk.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
