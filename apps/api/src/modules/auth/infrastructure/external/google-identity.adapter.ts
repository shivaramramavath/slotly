import { Inject, Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { DomainUnauthorizedError } from '../../../../shared/domain/exceptions/domain.error.js';
import { AppConfigService } from '../../../../config/config.service.js';
import type { ExternalIdentity } from '../../domain/entities.js';
import type { IIdentityProvider } from '../../application/interfaces/auth.ports.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

@Injectable()
export class GoogleIdentityAdapter implements IIdentityProvider {
  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  isConfigured(): boolean {
    const { googleClientId, googleClientSecret, googleRedirectUri, featureGoogleOauth } =
      this.config.auth;
    return Boolean(featureGoogleOauth && googleClientId && googleClientSecret && googleRedirectUri);
  }

  buildAuthorizationUrl(params: { state: string; nonce: string; codeChallenge: string }): string {
    const { googleClientId, googleRedirectUri } = this.config.auth;
    if (!googleClientId || !googleRedirectUri) {
      throw new DomainUnauthorizedError('Google OAuth is not configured', 'OAUTH_NOT_CONFIGURED');
    }
    const url = new URL(GOOGLE_AUTH_ENDPOINT);
    url.searchParams.set('client_id', googleClientId);
    url.searchParams.set('redirect_uri', googleRedirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  async exchangeCodeAndVerifyIdToken(params: {
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }): Promise<ExternalIdentity> {
    const { googleClientId, googleClientSecret, googleRedirectUri } = this.config.auth;
    if (!googleClientId || !googleClientSecret || !googleRedirectUri) {
      throw new DomainUnauthorizedError('Google OAuth is not configured', 'OAUTH_NOT_CONFIGURED');
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: googleRedirectUri,
        grant_type: 'authorization_code',
        code_verifier: params.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new DomainUnauthorizedError('Failed to verify Google authorization', 'OAUTH_EXCHANGE_FAILED');
    }

    const tokenBody = (await tokenRes.json()) as { id_token?: string };
    if (!tokenBody.id_token) {
      throw new DomainUnauthorizedError('Missing identity token from Google', 'OAUTH_TOKEN_INVALID');
    }

    const { payload } = await jwtVerify(tokenBody.id_token, GOOGLE_JWKS, {
      issuer: GOOGLE_ISSUERS,
      audience: googleClientId,
    }).catch(() => {
      throw new DomainUnauthorizedError('Invalid Google identity token', 'OAUTH_TOKEN_INVALID');
    });

    if (payload.nonce !== params.expectedNonce) {
      throw new DomainUnauthorizedError('Invalid OAuth nonce', 'OAUTH_NONCE_MISMATCH');
    }
    if (payload.email_verified !== true || typeof payload.email !== 'string') {
      throw new DomainUnauthorizedError(
        'Google email must be verified before signing in',
        'EMAIL_NOT_VERIFIED',
      );
    }
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new DomainUnauthorizedError('Missing Google subject', 'OAUTH_TOKEN_INVALID');
    }

    return {
      provider: 'google',
      subject: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: true,
      name: typeof payload.name === 'string' && payload.name ? payload.name : payload.email,
      pictureUrl: typeof payload.picture === 'string' ? payload.picture : undefined,
    };
  }
}
