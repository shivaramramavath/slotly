# Slotly Session & Persistent Login Architecture

## 1. Token Lifetimes & Configurable Env Vars
| Setting | Env Variable | Default | Notes |
|---|---|---|---|
| Access token TTL | `JWT_ACCESS_TTL_SECONDS` | `900` (15 min) | Short-lived JWT in `httpOnly` cookie |
| Refresh sliding TTL | `JWT_REFRESH_TTL_DAYS` / `JWT_REFRESH_TTL_SECONDS` | `30` days | Slides forward on every refresh |
| Refresh absolute max | `JWT_REFRESH_MAX_TTL_DAYS` / `JWT_REFRESH_MAX_TTL_SECONDS` | `90` days | Hard cap from original login |
| Rotation grace window | `JWT_REFRESH_GRACE_SECONDS` | `20` sec | Concurrent refresh tolerance |
| Cookie name / SameSite / Secure | `COOKIE_NAME`, `COOKIE_SAME_SITE`, `COOKIE_SECURE`, `COOKIE_DOMAIN` | `slotly_access`, `lax`, `false` (dev) / `true` (prod) | Passed to `setAuthCookies` from `AppConfigService` |

## 2. Cookies
| Cookie | HttpOnly | Lifetime | Purpose |
|---|---|---|---|
| `slotly_access` | Yes | 15 min (`Max-Age`) | Short-lived signed JWT |
| `slotly_refresh` | Yes | 30 days (`Max-Age`) or session-only if `rememberMe=false` | Opaque 48-byte token hashed (SHA-256) in MongoDB `sessions` |
| `slotly_csrf` | No | Matches `slotly_refresh` | Double-submit CSRF token sent as `X-CSRF-Token` |

## 3. Restore Flow (Middleware + Browser)
```text
Browser revisit (>15 min later, slotly_access expired, slotly_refresh present)
  ├─ Next.js Middleware sees missing/invalid slotly_access + present slotly_refresh
  │    ├─ Calls POST /auth/refresh (with slotly_refresh cookie)
  │    ├─ API rotates token, sets new slotly_access + slotly_refresh + slotly_csrf
  │    ├─ Middleware forwards updated Cookie header to Server Component layouts (requireRole)
  │    └─ Middleware attaches Set-Cookie headers to browser response -> user lands signed in!
  └─ Browser SessionProvider + Axios single-flight
       ├─ On 401: single shared POST /auth/refresh promise; retries original request once
       ├─ Proactive timer refreshes 60s before access expiry (paused when tab hidden)
       ├─ BroadcastChannel('slotly_auth') syncs refresh & logout across tabs
       └─ Network / 5xx error -> keeps user signed in + shows non-blocking Reconnecting banner
```

## 4. Rotation Grace Window & Reuse Detection
- On refresh, the previous session is marked `revokedAt = now`, `replacedBySessionId = nextId`.
- If the rotated token is re-presented within `JWT_REFRESH_GRACE_SECONDS` (default 20s) and its successor is still active, the API returns a fresh bundle for the active family instead of revoking.
- Outside the grace window, reuse revokes the entire `familyId`, revokes user access in Redis, and returns `401 REFRESH_REUSE_DETECTED`.

## 5. What Ends a Session
- Explicit logout (`POST /auth/logout`) or revoke session / revoke other sessions (`DELETE /auth/sessions/:id`, `POST /auth/sessions/revoke-others`)
- Password change or reset
- Account suspended/deactivated or institution membership removed
- Idle timeout (`30d`) or absolute maximum (`90d`) reached
- Genuine refresh token reuse outside the 20s grace window

## 6. Troubleshooting Checklist ("Asked to log in again")
1. **DevTools -> Application -> Cookies**: Verify `slotly_refresh` has a future `Expires/Max-Age` (not `Session` unless "Remember me" was unchecked), `HttpOnly=true`, and `SameSite=Lax` (or `None; Secure` for cross-site prod).
2. **DevTools -> Network**: Check `POST /auth/refresh` status. `200` should set 3 `Set-Cookie` headers; `401 REFRESH_REUSE_DETECTED` indicates concurrent calls outside the grace window.
3. **Env secrets**: Ensure `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are fixed across API restarts/deploys.
