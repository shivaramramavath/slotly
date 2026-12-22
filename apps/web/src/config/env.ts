import {
  parseWebClientConfig,
  parseWebServerConfig,
  type WebClientConfig,
  type WebServerConfig,
} from '@slotly/config';

export const clientEnv: WebClientConfig = parseWebClientConfig({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH: process.env.NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH,
  NEXT_PUBLIC_FEATURE_AI_ASSISTANT: process.env.NEXT_PUBLIC_FEATURE_AI_ASSISTANT,
});

export function getServerEnv(): WebServerConfig {
  return parseWebServerConfig({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH: process.env.NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH,
    NEXT_PUBLIC_FEATURE_AI_ASSISTANT: process.env.NEXT_PUBLIC_FEATURE_AI_ASSISTANT,
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
    SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME ?? process.env.COOKIE_NAME,
    SESSION_CHECK_TIMEOUT_MS: process.env.SESSION_CHECK_TIMEOUT_MS,
  });
}
