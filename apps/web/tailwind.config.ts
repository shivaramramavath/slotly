import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        slotly: {
          bg: '#090909',
          surface: '#111214',
          elevated: '#17181B',
          surfaceHover: '#17181B',
          border: '#27282C',
          yellow: '#FFD21F',
          yellowHover: '#F0C000',
          success: '#32C995',
          warning: '#F0AE45',
          error: '#F16D6D',
          textPrimary: '#F5F5F5',
          textSecondary: '#92949C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
