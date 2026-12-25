import { publicEnv } from '@/config/public-env';
import { apiFetch } from '@/shared/api/api-client';

export const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  GOOGLE_LINK_REQUIRED:
    'An account with this email already exists. Log in with your existing method and link Google from Security settings.',
  ACCOUNT_NOT_FOUND: 'No account found for this Google user. Please sign up first.',
  OAUTH_CANCELLED: 'Google sign-in was cancelled.',
  OAUTH_STATE_INVALID: 'Sign-in session could not be verified. Please try again.',
  OAUTH_STATE_EXPIRED: 'Sign-in session expired. Please try again.',
  OAUTH_TOKEN_INVALID: 'Could not verify your Google identity. Please try again.',
  EMAIL_NOT_VERIFIED: 'Your Google email address must be verified.',
  INVITATION_INVALID: 'This invitation is invalid or has expired.',
  INVITATION_EMAIL_MISMATCH: 'Your Google account email does not match this invitation.',
  GOOGLE_ALREADY_LINKED: 'This Google account is already linked to another user.',
  GOOGLE_EMAIL_MISMATCH: 'Your Google account email must match your account email to link.',
};

export function buildGoogleStartUrl(
  intent: 'login' | 'signup' | 'accept-invite',
  opts?: { invitationToken?: string; redirect?: string },
): string {
  const base = publicEnv.apiUrl.replace(/\/$/, '');
  const params = new URLSearchParams({ intent });
  if (opts?.invitationToken) params.set('invitationToken', opts.invitationToken);
  if (opts?.redirect) params.set('redirect', opts.redirect);
  return `${base}/auth/google/start?${params.toString()}`;
}

export function completeGoogleSignup(payload: {
  pendingToken: string;
  institutionName: string;
  acceptTerms: true;
}): Promise<{ userId: string; institutionId: string; csrfToken: string }> {
  return apiFetch('/auth/google/signup-complete', {
    method: 'POST',
    body: payload,
  });
}

export function startGoogleLink(): Promise<{ url: string }> {
  return apiFetch<{ url: string }>('/auth/google/link', { method: 'POST' });
}

export function unlinkGoogle(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/auth/google', { method: 'DELETE' });
}
