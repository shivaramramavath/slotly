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
});

export function getServerEnv(): WebServerConfig {
  return parseWebServerConfig({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
  });
}
