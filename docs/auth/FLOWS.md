# Slotly Authentication & Session Flows

## 1. Password Login
```mermaid
sequenceDiagram
  participant Web as Web (Next.js)
  participant API as API (AuthController)
  participant Redis as Redis (RateLimiter)
  participant DB as MongoDB (users, sessions)

  Web->>API: POST /auth/login { email, password, totpCode? }
  API->>Redis: consumeLoginAttempt(ip, email)
  API->>DB: findByEmail(email)
  API->>API: argon2.verify(passwordHash, password) + TOTP check
  API->>DB: insert Session (hashed refreshToken, familyId)
  API-->>Web: 200 { needsInstitutionChoice, needsVerification, csrfToken } + Set-Cookie (httpOnly access/refresh + csrf)
```

## 2. Google OAuth Login & Anti-Takeover
```mermaid
sequenceDiagram
  participant Browser
  participant API as API (GoogleOAuthController)
  participant Redis
  participant Google as Google OAuth + JWKS
  participant DB as MongoDB (identities, users)

  Browser->>API: GET /auth/google/start?intent=login
  API->>Redis: store { state, nonce, codeVerifier, intent, redirect } (TTL 600s)
  API-->>Browser: 302 Google Auth URL (PKCE S256 + state + nonce) + signed state cookie
  Browser->>Google: Consent
  Google-->>Browser: 302 /auth/google/callback?code=...&state=...
  API->>Redis: read & delete oauth:state:{state} (single-use)
  API->>Google: exchange code + codeVerifier; verify id_token (JWKS, iss, aud, nonce, email_verified)
  API->>DB: findByProviderSubject('google', sub)
  alt Identity found
    API-->>Browser: 302 /dashboard + Set-Cookie (access, refresh, csrf)
  else Email exists without Google link
    API-->>Browser: 302 /login?error=GOOGLE_LINK_REQUIRED
  else No account
    API-->>Browser: 302 /login?error=ACCOUNT_NOT_FOUND
  end
```

## 3. Google Sign-Up (2-Step Institution Creation)
```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant Redis
  participant DB as MongoDB (Transaction)

  Browser->>API: GET /auth/google/start?intent=signup -> callback
  API->>Redis: store oauth:pending:{pendingToken} (TTL 900s)
  API-->>Browser: 302 /signup/complete-google?token={pendingToken}
  Browser->>API: POST /auth/google/signup-complete { pendingToken, institutionName, acceptTerms }
  API->>Redis: consume & tombstone pendingToken
  API->>DB: Tx: create ACTIVE User + Identity + Institution + Owner DESIGNER Membership + Audit
  API-->>Browser: 200 + Set-Cookie (access, refresh, csrf)
```

## 4. Invitation Acceptance (Email or Google)
```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB as MongoDB

  Browser->>API: GET /auth/google/start?intent=accept-invite&invitationToken=...
  API->>API: Verify Google id_token + check inv.email === ext.email
  alt Email mismatch
    API-->>Browser: 302 /invitations/{token}?error=INVITATION_EMAIL_MISMATCH
  else Email matches
    API->>DB: Tx: upsert User/Identity + insert Membership (role = inv.role) + markAccepted
    API-->>Browser: 302 /{roleHome} + Set-Cookie
  end
```

## 5. Refresh Token Rotation & Reuse Detection
```mermaid
sequenceDiagram
  participant Web
  participant API
  participant DB as MongoDB (sessions)
  participant Redis as Redis (revocation)

  Web->>API: POST /auth/refresh (slotly_refresh cookie)
  API->>DB: findByRefreshTokenHash(sha256(raw))
  alt session.revokedAt !== null (REUSE DETECTED)
    API->>DB: revokeFamily(session.familyId)
    API->>Redis: revokeUserAccess(userId, 'refresh_token_reuse')
    API-->>Web: 401 UNAUTHORIZED
  else Valid active session
    API->>DB: create rotated session + markRotated(oldSessionId)
    API-->>Web: 200 + new Set-Cookie bundle
  end
```
