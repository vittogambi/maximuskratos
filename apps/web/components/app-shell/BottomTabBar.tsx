'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ComponentType, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Menu, X, type LucideProps } from 'lucide-react';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { useSurfaceContainer } from '@/components/ui/surface';
import { cn } from '@/lib/utils/cn';
import { handleMemberNavClick, isMemberNavActive } from '@/lib/member-nav';
import { MEMBER_NAV_MORE, MEMBER_NAV_PRIMARY } from './member-nav-items';
import styles from './BottomTabBar.module.css';

type Icon = ComponentType<LucideProps>;

type TabSpec = { href: string; label: string; concept?: MkIconConcept; icon?: Icon; externalNote?: string };

const TABS: TabSpec[] = [...MEMBER_NAV_PRIMARY];

const MORE_LINKS: TabSpec[] = [...MEMBER_NAV_MORE];

export function BottomTabBar({
  tabs = TABS,
  moreLinks = MORE_LINKS,
  activePath,
  pendingHref,
  onMemberNavigate,
  onSelect,
}: {
  tabs?: TabSpec[];
  moreLinks?: TabSpec[];
  activePath?: string;
  pendingHref?: string | null;
  onMemberNavigate?: (href: string) => void;
  onSelect?: (href: string) => boolean;
} = {}) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const pendingPath = pendingHref ? pendingHref.split('?')[0] : null;
  const reduced = useReducedMotion();
  const container = useSurfaceContainer();
  const panelId = useId();
  const navRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const lastScrollY = useRef(0);
  const moreActive = moreLinks.some(
    (link) => link.href !== '/disenar' && isMemberNavActive(currentPath, link.href),
  );

  // Subtle scroll compaction with hysteresis (never on micro-scroll, drag, or reduced motion)
  useEffect(() => {
    if (reduced) {
      setCompact(false);
      return;
    }
    const onScroll = () => {
      if (document.querySelector('[data-dragging="1"]')) return;
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      if (Math.abs(delta) < 28) return;
      if (y > 96 && delta > 0) setCompact(true);
      else if (delta < -20 || y <= 40) setCompact(false);
      lastScrollY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reduced]);

  // Visually hide & disable focus/interaction (inert) while a modal dialog / BottomSheet is open
  useEffect(() => {
    const syncDialog = () => {
      const hasDialog = Boolean(document.querySelector('[role="dialog"]'));
      setModalOpen(hasDialog);
      const nav = navRef.current;
      if (nav) {
        (nav as HTMLElement & { inert: boolean }).inert = hasDialog;
        if (hasDialog && document.activeElement && nav.contains(document.activeElement)) {
          (document.activeElement as HTMLElement).blur();
        }
      }
    };
    syncDialog();
    const obs = new MutationObserver(syncDialog);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role', 'data-open'] });
    return () => obs.disconnect();
  }, []);

  function close(focusButton = true) {
    setOpen(false);
    document.documentElement.classList.remove('mk-more-open');
    if (focusButton) buttonRef.current?.focus({ preventScroll: true });
  }

  const navClick = (href: string, beforeNavigate?: () => void) => (event: MouseEvent<HTMLAnchorElement>) => {
    handleMemberNavClick(event, href, {
      onSelect,
      onNavigate: onMemberNavigate,
      beforeNavigate,
    });
  };

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    function syncKeyboard() {
      const keyboard = viewport!.height < window.innerHeight - 80;
      root.classList.toggle('mk-keyboard', keyboard);
    }
    syncKeyboard();
    viewport.addEventListener('resize', syncKeyboard);
    viewport.addEventListener('scroll', syncKeyboard);
    return () => {
      root.classList.remove('mk-keyboard');
      viewport.removeEventListener('resize', syncKeyboard);
      viewport.removeEventListener('scroll', syncKeyboard);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('mk-more-open');
    panelRef.current?.querySelector('a')?.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', onKey);
    return () => {
      root.classList.remove('mk-more-open');
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const MoreIcon = open ? X : Menu;

  return (
    <nav
      ref={navRef}
      className={cn('mk-bottom-tabs', styles.dock, compact && styles.dockCompact, modalOpen && styles.dockHidden)}
      aria-label="Navegación principal"
      aria-hidden={modalOpen || undefined}
      data-dock-compact={compact ? '1' : '0'}
      data-dock-hidden={modalOpen ? '1' : '0'}
    >
      {tabs.map((tab) => {
        const active = isMemberNavActive(currentPath, tab.href);
        const pending = Boolean(pendingPath && isMemberNavActive(pendingPath, tab.href) && !active);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            tabIndex={modalOpen ? -1 : undefined}
            className={cn(styles.tab, active && styles.active, pending && styles.pending)}
            aria-current={active ? 'page' : undefined}
            aria-busy={pending || undefined}
            aria-label={tab.externalNote ? `${tab.label}. ${tab.externalNote}` : undefined}
            onClick={navClick(tab.href, () => setOpen(false))}
          >
            {active || pending ? <span className={styles.indicator} aria-hidden="true" /> : null}
            {tab.concept ? (
              <MkIcon concept={tab.concept} size={22} strokeWidth={active || pending ? 2 : 1.5} />
            ) : tab.icon ? (
              <tab.icon size={22} strokeWidth={active || pending ? 2 : 1.5} aria-hidden="true" />
            ) : null}
            <span className={styles.label}>{tab.label}</span>
          </Link>
        );
      })}
      <div className={styles.more}>
        <button
          ref={buttonRef}
          type="button"
          tabIndex={modalOpen ? -1 : undefined}
          className={cn(styles.tab, (open || moreActive) && styles.active)}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => (open ? close(false) : setOpen(true))}
        >
          {moreActive && !open ? <span className={styles.indicator} aria-hidden="true" /> : null}
          <MoreIcon size={22} strokeWidth={open || moreActive ? 2 : 1.5} aria-hidden="true" />
          <span className={styles.label}>Más</span>
        </button>
        {open && typeof document !== 'undefined' ? createPortal(
          <>
            <button type="button" className={styles.backdrop} aria-label="Cerrar menú" onClick={() => close(true)} />
            <motion.nav
              ref={panelRef}
              id={panelId}
              className={styles.sheet}
              aria-label="Otras secciones"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reduced ? 0 : 0.24,
                ease: [0.32, 0.72, 0, 1],
              }}
            >
              {moreLinks.map((link) => {
                const active = isMemberNavActive(currentPath, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={styles.sheetLink}
                    aria-current={active ? 'page' : undefined}
                    aria-label={link.externalNote ? `${link.label}. ${link.externalNote}` : undefined}
                    onClick={navClick(link.href, () => close(false))}
                  >
                    {link.concept ? (
                      <MkIcon concept={link.concept} size={20} />
                    ) : link.icon ? (
                      <link.icon size={20} aria-hidden="true" />
                    ) : null}
                    <span>{link.label}{link.externalNote ? <small className={styles.note}>{link.externalNote}</small> : null}</span>
                  </Link>
                );
              })}
            </motion.nav>
          </>,
          container ?? document.body,
        ) : null}
      </div>
    </nav>
  );
}
