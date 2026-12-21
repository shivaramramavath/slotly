import type { Socket } from 'socket.io';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import type { IMembershipRepository, IUserRepository } from '../../auth/domain/ports.js';
import { verifyAccessToken } from '../../auth/domain/tokens.js';
import type { L1PermissionCache } from '../../auth/infrastructure/l1-permission-cache.js';

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const map: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return map;
}

export async function authenticateDesignerSocket(
  client: Socket,
  jwtAccessSecret: string,
  users: IUserRepository,
  memberships: IMembershipRepository,
  l1Perms: L1PermissionCache,
): Promise<AuthPrincipal | null> {
  const cookies = parseCookieHeader(client.handshake.headers.cookie);
  const rawToken =
    (typeof client.handshake.auth?.token === 'string'
      ? client.handshake.auth.token
      : undefined) ?? cookies.slotly_access;

  if (!rawToken) return null;

  const payload = await verifyAccessToken(rawToken, jwtAccessSecret);
  const user = await users.findById(payload.sub);
  if (!user || user.accountStatus !== 'ACTIVE' || user.permVersion !== payload.pv) {
    return null;
  }
  if (!payload.inst || payload.role !== 'DESIGNER') {
    return null;
  }
  const mem = await memberships.findByUserAndInstitution(payload.inst, user._id);
  if (!mem || mem.status !== 'ACTIVE' || mem.role !== 'DESIGNER') {
    return null;
  }

  l1Perms.upsert(user._id, user.permVersion, user.permVersion);

  return {
    userId: user._id,
    email: user.email,
    platformRole: user.platformRole,
    institutionId: payload.inst,
    role: mem.role,
    permVersion: user.permVersion,
    sessionId: payload.sid,
    accountStatus: user.accountStatus,
    emailVerified: true,
  };
}
