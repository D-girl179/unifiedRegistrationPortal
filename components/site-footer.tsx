import Link from 'next/link';
import { GraduationCap, Mail, MapPin, Phone } from 'lucide-react';

export function SiteFooter() {
  return (
    <footer className="bg-primary text-white">
      <div className="container mx-auto px-4 lg:px-6 py-12">
        <div className="grid gap-8 md:grid-cols-4">
          {/* Brand */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
                <GraduationCap className="h-5 w-5 text-white" />
              </div>
              <span className="text-base font-bold">UniReg</span>
            </div>
            <p className="text-sm text-white/60 max-w-xs">
              The Unified Campus Registration Ecosystem for the University of Calabar.
              Pay all your fees in one place.
            </p>
          </div>

          {/* Platform */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-secondary uppercase tracking-wide">Platform</h3>
            <ul className="space-y-2 text-sm text-white/70">
              <li><Link href="/" className="hover:text-secondary transition-colors">Home</Link></li>
              <li><Link href="/dashboard" className="hover:text-secondary transition-colors">Dashboard</Link></li>
              <li><Link href="/receipts" className="hover:text-secondary transition-colors">Receipts</Link></li>
              <li><Link href="/admin" className="hover:text-secondary transition-colors">Staff Portal</Link></li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-secondary uppercase tracking-wide">Resources</h3>
            <ul className="space-y-2 text-sm text-white/70">
              <li><Link href="/contact" className="hover:text-secondary transition-colors">Help Center</Link></li>
              <li><Link href="/contact" className="hover:text-secondary transition-colors">Contact Us</Link></li>
              <li><span className="cursor-default hover:text-secondary transition-colors">Fee Guidelines</span></li>
              <li><span className="cursor-default hover:text-secondary transition-colors">FAQ</span></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-secondary uppercase tracking-wide">Contact</h3>
            <ul className="space-y-2 text-sm text-white/70">
              <li className="flex items-start gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-secondary mt-0.5" />
                University of Calabar, Calabar, Cross River State
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-secondary" />
                unireg@unical.edu.ng
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-secondary" />
                +234 800 000 0000
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-white/15 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-white/50">
            © {new Date().getFullYear()} UniReg — University of Calabar. All rights reserved.
          </p>
          <p className="text-xs text-white/50">
            Knowledge for Service
          </p>
        </div>
      </div>
    </footer>
  );
}
