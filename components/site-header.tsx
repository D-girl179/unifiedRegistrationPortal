'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet';
import { GraduationCap, Menu, LogOut, LayoutDashboard, Receipt, Contact, Home as HomeIcon, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';

const navLinks = [
  { href: '/', label: 'Home', icon: HomeIcon, auth: false },
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, auth: true },
  { href: '/receipts', label: 'Receipts', icon: Receipt, auth: true },
  { href: '/admin', label: 'Staff Portal', icon: Bell, auth: true },
  { href: '/contact', label: 'Support', icon: Contact, auth: false },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, signOut, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleLinks = navLinks.filter((l) => !l.auth || user);

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-primary shadow-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 lg:px-6">
        {/* Logo — mirrors UNICAL: crest + name + tagline */}
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/30 shadow-sm">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-base font-bold tracking-tight text-white">
              University of Calabar
            </span>
            <span className="text-[11px] font-semibold tracking-widest uppercase text-secondary">
              UniReg Portal
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {visibleLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'px-3 py-2 text-sm font-medium rounded-md transition-colors',
                  isActive
                    ? 'text-secondary'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Auth */}
        <div className="hidden md:flex items-center gap-2">
          {!loading && !user ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="text-white/80 hover:text-white hover:bg-white/10"
                asChild
              >
                <Link href="/login">Sign In</Link>
              </Button>
              <Button
                size="sm"
                className="bg-secondary text-white hover:bg-secondary/90 font-semibold shadow-sm"
                asChild
              >
                <Link href="/signup">Get Started</Link>
              </Button>
            </>
          ) : user ? (
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-end leading-none">
                <span className="text-sm font-semibold text-white">
                  {profile?.full_name ?? user.email}
                </span>
                {profile && (
                  <span className="text-[11px] text-white/60">{profile.matric_number}</span>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10"
                onClick={handleSignOut}
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </div>

        {/* Mobile Menu */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden text-white hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-72 bg-primary border-l border-white/10">
            <SheetTitle className="text-white mb-6">Navigation</SheetTitle>
            <nav className="flex flex-col gap-1">
              {visibleLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                      pathname === link.href
                        ? 'bg-white/15 text-secondary'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {link.label}
                  </Link>
                );
              })}
              <div className="mt-4 flex flex-col gap-2 border-t border-white/15 pt-4">
                {!loading && !user ? (
                  <>
                    <Button
                      variant="ghost"
                      className="justify-start text-white/80 hover:text-white hover:bg-white/10"
                      asChild
                      onClick={() => setMobileOpen(false)}
                    >
                      <Link href="/login">Sign In</Link>
                    </Button>
                    <Button
                      className="bg-secondary text-white hover:bg-secondary/90 font-semibold"
                      asChild
                      onClick={() => setMobileOpen(false)}
                    >
                      <Link href="/signup">Get Started</Link>
                    </Button>
                  </>
                ) : user ? (
                  <Button
                    variant="ghost"
                    className="justify-start text-white/80 hover:text-white hover:bg-white/10"
                    onClick={() => { setMobileOpen(false); handleSignOut(); }}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </Button>
                ) : null}
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
