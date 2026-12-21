# Google OAuth Setup Guide (Slotly)

Slotly uses the server-side **OAuth 2.0 Authorization Code flow with PKCE (`S256`)** and server-side ID token verification (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`) via `GoogleIdentityAdapter`.

## 1. Google Cloud Console Configuration
1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create your project.
2. Navigate to **APIs & Services -> OAuth consent screen**:
   - Choose **External** (or **Internal** for Google Workspace-only deployments).
   - App name: `Slotly`, User support email & Developer contact email: your ops/support address.
   - Scopes: add `openid`, `.../auth/userinfo.email`, and `.../auth/userinfo.profile`.
   - While in **Testing** publishing status, add test user emails under **Test users**.
3. Navigate to **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - Dev: `http://localhost:3000`
     - Staging: `https://staging.slotly.app`
     - Prod: `https://app.slotly.app`
   - **Authorized redirect URIs** (API callback endpoint):
     - Dev: `http://localhost:3001/auth/google/callback`
     - Staging: `https://api-staging.slotly.app/auth/google/callback`
     - Prod: `https://api.slotly.app/auth/google/callback`

## 2. Environment Variables (`apps/api/.env`)
```env
FEATURE_GOOGLE_OAUTH=true
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>
GOOGLE_REDIRECT_URI=http://localhost:3001/auth/google/callback
OAUTH_STATE_TTL_SECONDS=600
```
> Keep `FEATURE_GOOGLE_OAUTH=false` if Google credentials are not configured; `/auth/google/start` will fail cleanly with `OAUTH_NOT_CONFIGURED`.
