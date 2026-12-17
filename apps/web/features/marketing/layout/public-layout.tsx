'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { PublicFooter } from '@/features/marketing/layout/public-footer';
import { PublicNav } from '@/features/marketing/layout/public-nav';
import { clearPendingLandingHash } from '@/features/marketing/landing-nav';
import touch from '@/features/marketing/layout/public-touch.module.css';

export function PublicLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/';

  useEffect(() => {
    if (isHome) return;
    clearPendingLandingHash();
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, isHome]);

  if (isHome) {
    return <>{children}</>;
  }

  return (
    <div className={`${touch.mark} public-shell`}>
      <PublicNav />
      <main className="public-main">{children}</main>
      <PublicFooter />
    </div>
  );
}
