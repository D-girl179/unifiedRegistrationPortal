'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  GraduationCap,
  CreditCard,
  QrCode,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  Clock,
  ArrowRight,
  Users,
  Building2,
  BookOpen,
} from 'lucide-react';

const features = [
  {
    icon: CreditCard,
    title: 'One-Click Checkout',
    description: 'Pay all your fees — departmental dues, faculty charges, and borrowed courses — in a single transaction.',
  },
  {
    icon: QrCode,
    title: 'Digital Clearance Slips',
    description: 'Get downloadable, QR-verifiable e-receipts instantly. No more hunting for physical stamps.',
  },
  {
    icon: TrendingUp,
    title: 'Progress Tracker',
    description: 'See exactly what percentage of your registration is complete, with a live visual indicator.',
  },
  {
    icon: ShieldCheck,
    title: 'Paystack Secured',
    description: 'Every transaction is processed through Paystack — Nigeria\'s most trusted payment gateway.',
  },
  {
    icon: Clock,
    title: 'Save Hours',
    description: 'Eliminate queues at banks, departments, and faculty offices. Register in minutes, not days.',
  },
  {
    icon: Building2,
    title: 'Official Portal',
    description: 'Built for the University of Calabar. Digitizes records and guarantees transparent fee collection.',
  },
];

const steps = [
  {
    icon: Users,
    title: 'Create Your Account',
    description: 'Sign up with your matriculation number, department, and faculty.',
  },
  {
    icon: BookOpen,
    title: 'View Your Checklist',
    description: 'Your dashboard auto-generates all required fees — core courses, faculty dues, and borrowed courses.',
  },
  {
    icon: CreditCard,
    title: 'Pay via Paystack',
    description: 'One transaction splits automatically across all department and faculty accounts.',
  },
  {
    icon: QrCode,
    title: 'Get Your Clearance',
    description: 'Download your QR-verifiable e-receipt. Receipts are instantly routed to your lecturers.',
  },
];

export default function Home() {
  return (
    <div className="flex flex-col">

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-primary">
        <div className="absolute inset-0 bg-grid opacity-[0.06]" />
        {/* Decorative navy-blue card block — mirrors the site's card tiles */}
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
        <div className="container relative mx-auto px-4 lg:px-6 py-24 lg:py-32">
          <div className="mx-auto max-w-3xl text-center">
            <Badge className="mb-6 bg-secondary/20 text-secondary border-secondary/30 hover:bg-secondary/20 animate-fade-in">
              <GraduationCap className="mr-1.5 h-3.5 w-3.5" />
              University of Calabar — Official Registration Portal
            </Badge>
            <h1 className="text-balance text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl animate-slide-up">
              Campus Registration,
              <span className="block text-secondary mt-2">Unified.</span>
            </h1>
            <p className="mt-6 text-balance text-lg text-white/75 max-w-2xl mx-auto animate-slide-up" style={{ animationDelay: '0.1s' }}>
              No more bank queues. No more department-hopping. UniReg consolidates every fee —
              departmental dues, faculty charges, and borrowed courses — into a single, seamless payment.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 animate-slide-up" style={{ animationDelay: '0.2s' }}>
              <Button size="lg" className="bg-secondary text-white hover:bg-secondary/90 font-semibold shadow-lg" asChild>
                <Link href="/signup">
                  Get Started Free
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="border-white/30 text-white bg-white/10 hover:bg-white/20 hover:text-white" asChild>
                <Link href="/login">Sign In</Link>
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-sm text-white/60 animate-fade-in" style={{ animationDelay: '0.3s' }}>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-secondary" />
                Paystack Secured
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-secondary" />
                Instant Receipts
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-secondary" />
                24/7 Access
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats ────────────────────────────────────────────────────── */}
      <section className="border-b bg-white">
        <div className="container mx-auto px-4 lg:px-6 py-10">
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {[
              { label: 'Fee Types Supported', value: '3' },
              { label: 'Departments', value: '7+' },
              { label: 'Avg. Time Saved', value: '4 hrs' },
              { label: 'Uptime Guarantee', value: '100%' },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-3xl font-bold text-primary">{stat.value}</div>
                <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ─────────────────────────────────────────────────── */}
      <section className="container mx-auto px-4 lg:px-6 py-20">
        <div className="mx-auto max-w-2xl text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
            Everything You Need to Register
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            A complete digital ecosystem designed to eliminate the physical payment queue.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, i) => {
            const Icon = feature.icon;
            return (
              <Card
                key={feature.title}
                className="border border-border shadow-sm hover:shadow-md hover:border-primary/20 transition-all animate-slide-up group"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <CardContent className="pt-6">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white group-hover:bg-secondary transition-colors">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">{feature.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* ── How It Works ─────────────────────────────────────────────── */}
      <section className="bg-muted/40">
        <div className="container mx-auto px-4 lg:px-6 py-20">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
              How It Works
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              From sign-up to clearance in four simple steps.
            </p>
          </div>
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="relative text-center animate-slide-up" style={{ animationDelay: `${i * 0.1}s` }}>
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-white shadow-md">
                    <Icon className="h-8 w-8" />
                  </div>
                  <div className="mb-2 text-xs font-bold text-secondary uppercase tracking-widest">
                    Step {i + 1}
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{step.description}</p>
                  {i < steps.length - 1 && (
                    <ArrowRight className="hidden lg:block absolute top-8 -right-4 h-5 w-5 text-muted-foreground/40" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────── */}
      <section className="container mx-auto px-4 lg:px-6 py-20">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-8 py-16 text-center shadow-xl">
          <div className="absolute inset-0 bg-grid opacity-[0.06]" />
          <div className="absolute -right-24 -bottom-24 h-64 w-64 rounded-full bg-secondary/10 blur-3xl" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Ready to Skip the Queue?
            </h2>
            <p className="mt-4 text-lg text-white/75">
              Join the unified campus registration ecosystem. Create your account and complete
              your semester registration in minutes.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                className="bg-secondary text-white hover:bg-secondary/90 font-semibold shadow-lg"
                asChild
              >
                <Link href="/signup">
                  Create Your Account
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/30 text-white bg-white/10 hover:bg-white/20 hover:text-white"
                asChild
              >
                <Link href="/contact">Contact Support</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
