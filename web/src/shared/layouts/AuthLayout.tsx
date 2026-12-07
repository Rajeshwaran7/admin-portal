import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { env } from '@/config/env';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5 text-foreground">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="text-xl font-bold tracking-tight">{env.VITE_APP_NAME}</span>
      </div>
      <main className="w-full max-w-md">{children}</main>
    </div>
  );
}
