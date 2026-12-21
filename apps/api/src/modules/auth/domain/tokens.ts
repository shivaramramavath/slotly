import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { SignJWT, jwtVerify } from 'jose';
import type { Role } from '@slotly/contracts';

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function hashPassword(
  password: string,
  opts?: { memoryCost?: number; timeCost?: number; parallelism?: number },
): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    ...(opts?.memoryCost ? { memoryCost: opts.memoryCost } : {}),
    ...(opts?.timeCost ? { timeCost: opts.timeCost } : {}),
    ...(opts?.parallelism ? { parallelism: opts.parallelism } : {}),
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  sid: string;
  inst: string | null;
  role: Role | null;
  prole: 'SUPER_ADMIN' | null;
  pv: number;
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  expiresIn = '15m',
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenPayload> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key);
  return {
    sub: String(payload.sub),
    email: String(payload.email),
    sid: String(payload.sid),
    inst: payload.inst ? String(payload.inst) : null,
    role: (payload.role as Role | null) ?? null,
    prole: (payload.prole as 'SUPER_ADMIN' | null) ?? null,
    pv: Number(payload.pv ?? 1),
  };
}
