import type { ExternalIdentity } from '../../src/modules/auth/domain/entities.js';
import type { IIdentityProvider } from '../../src/modules/auth/domain/ports.js';

export class FakeIdentityProvider implements IIdentityProvider {
  public configured = true;
  public nextIdentity: ExternalIdentity = {
    provider: 'google',
    subject: 'google-sub-default',
    email: 'user@example.edu',
    emailVerified: true,
    name: 'Test User',
  };
  public shouldThrow: Error | null = null;
  public lastNonceReceived: string | null = null;

  isConfigured(): boolean {
    return this.configured;
  }

  buildAuthorizationUrl(params: { state: string; nonce: string; codeChallenge: string }): string {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('code_challenge', params.codeChallenge);
    return url.toString();
  }

  async exchangeCodeAndVerifyIdToken(params: {
    code: string;
    codeVerifier: string;
    expectedNonce: string;
  }): Promise<ExternalIdentity> {
    this.lastNonceReceived = params.expectedNonce;
    if (this.shouldThrow) throw this.shouldThrow;
    if (params.code === 'bad_code') {
      throw new Error('Invalid code');
    }
    return this.nextIdentity;
  }
}
