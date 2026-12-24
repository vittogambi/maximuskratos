'use client';

import { useEffect, type ReactNode, type Ref } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import styles from './PlayerStage.module.css';

type Action = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
};

type Props = {
  header: ReactNode;
  desktopAside?: ReactNode;
  children: ReactNode;
  primary: Action;
  back?: Action | null;
  /** Section progress row above the primary button. */
  sectionsRail?: ReactNode;
  /** Id of the help that explains a blocked primary action. */
  describedBy?: string;
  /** One line under the button. The same slot exists on every screen. */
  note?: string | null;
  bodyRef?: Ref<HTMLDivElement>;
};

/** Header, scrolling body, stable bottom bar. Adapts to intentional 2-col layout on desktop (>=1024px). */
export function PlayerStage({
  header,
  desktopAside,
  children,
  primary,
  back = null,
  sectionsRail,
  describedBy,
  note,
  bodyRef,
}: Props) {
  // Keep CTA reachable above mobile virtual keyboard without breaking desktop height.
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const root = document.documentElement;
    const sync = () => {
      const keyboardOpen = vv.height < window.innerHeight - 90;
      if (keyboardOpen) {
        root.style.setProperty('--dk-vv-height', `${Math.round(vv.height)}px`);
      } else {
        root.style.removeProperty('--dk-vv-height');
      }
    };
    sync();
    vv.addEventListener('resize', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      root.style.removeProperty('--dk-vv-height');
    };
  }, []);

  return (
    <main className={cn('dk-stage', styles.stage, desktopAside && styles.stageWithAside)}>
      {desktopAside ? <aside className={styles.desktopAside} aria-label="Contexto del cuestionario">{desktopAside}</aside> : null}
      <div className={cn('dk-stage__header', styles.mobileHeader)}>{header}</div>
      <div className={styles.mainColumn}>
        <div className={cn('dk-stage__body', styles.body)} ref={bodyRef}>
          <div className={styles.bodyInner}>{children}</div>
        </div>
        <div className={cn('dk-stage__nav', styles.nav)}>
          <div className={styles.navInner}>
            {sectionsRail}
            {back ? (
              <div className={styles.navActions}>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={back.onClick}
                  disabled={back.disabled}
                >
                  Anterior
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={primary.onClick}
                  disabled={primary.disabled}
                  loading={primary.loading}
                  aria-describedby={describedBy}
                >
                  {primary.label}
                  {!primary.loading ? <ArrowRight size={18} aria-hidden="true" /> : null}
                </Button>
              </div>
            ) : (
              <Button
                variant="primary"
                size="lg"
                block
                onClick={primary.onClick}
                disabled={primary.disabled}
                loading={primary.loading}
                aria-describedby={describedBy}
              >
                {primary.label}
                {!primary.loading ? <ArrowRight size={18} aria-hidden="true" /> : null}
              </Button>
            )}
            <p className="dk-stage__note">{note ?? ''}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
