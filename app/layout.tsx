import type { Metadata, Viewport } from 'next';
import './globals.css';

function resolveAppUrl(): string {
  const candidate =
    process.env.APP_URL?.trim() ||
    (process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}`
      : '') ||
    'http://localhost:3000';
  const normalized = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  try {
    return new URL(normalized).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

const siteTitle = 'Hanz Panel';
const siteDescription = 'Panel untuk menjalankan dan memantau server Node.js dan Python.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0e0e17',
};

export const metadata: Metadata = {
  metadataBase: new URL(resolveAppUrl()),
  applicationName: siteTitle,
  title: {
    default: siteTitle,
    template: '%s | Hanz Panel',
  },
  description: siteDescription,

  icons: { icon: '/pterodactyl-logo.png', apple: '/pterodactyl-logo.png' },
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap" />
      </head>
      <body
        className="font-sans antialiased bg-zinc-100 text-zinc-900 dark:bg-black dark:text-zinc-100 selection:bg-action selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
