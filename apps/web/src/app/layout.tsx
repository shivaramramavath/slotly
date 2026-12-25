import type { Metadata } from 'next';
import { Providers } from '@/shared/providers/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'Slotly — Academic Timetabling SaaS',
  description: 'Multi-tenant academic timetabling for schools and colleges.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
