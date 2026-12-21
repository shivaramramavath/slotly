import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        slotly: {
          bg: '#09090b',
          surface: '#111113',
          surfaceHover: '#18181b',
          border: 'rgba(255, 255, 255, 0.1)',
          yellow: '#facc15',
          yellowHover: '#fde047',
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
