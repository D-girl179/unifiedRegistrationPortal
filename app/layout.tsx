import './globals.css';
import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { AuthProvider } from '@/lib/auth-context';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta' });

export const metadata: Metadata = {
  title: 'UniReg — UNICAL Campus Registration Portal',
  description:
    'Unified Campus Registration Ecosystem for the University of Calabar. Pay all departmental dues, faculty fees, and borrowed course registrations in one place.',
  metadataBase: new URL('https://unireg.app'),
  openGraph: {
    title: 'UniReg — UNICAL Campus Registration Portal',
    description:
      'Pay all your UNICAL fees — departmental dues, faculty fees, and borrowed courses — in a single transaction.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <head>
        <script src="https://js.paystack.co/v2/inline.js" async />
      </head>
      <body className="font-sans antialiased min-h-screen flex flex-col">
        <AuthProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}
