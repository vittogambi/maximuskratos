'use client';

import { useEffect, useState } from 'react';
import {
  Bell,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  LogOut,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { fullRoleLabel } from '@/lib/auth/roles';
import { Button, ButtonLink } from '@/components/ui/Button';
import { PwaInstallCard } from '@/components/pwa/PwaInstallCard';
import styles from './CuentaContent.module.css';
import { AppReveal, useAppEntranceOnce } from '@/components/motion/app-reveal';
import { MOTION_SESSION } from '@/components/motion/tokens';
import { formatAdminDate } from '@/lib/admin-format';
import { fetchMyMembership, type MembershipView } from '@/features/account/billing-api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { canUseMemberProduct, isMemberPreview } from '@/lib/member-access';
import { isEarlyAccessMode } from '@/lib/product-phase';

const STATUS_LABEL: Record<string, string> = {
  TRIAL: 'Período de prueba',
  ACTIVE: 'Activa',
  EXPIRED: 'Expirada',
  CANCELLED: 'Cancelada',
};

export function CuentaContent() {
  const { user, logout } = useAuthSession();
  const subscription = user?.subscription;
  const status = subscription?.status;
  const [commercial, setCommercial] = useState<MembershipView | null>(null);
  const [commercialReady, setCommercialReady] = useState(false);
  const [buildInfo, setBuildInfo] = useState<{
    webCommit: string;
    buildId: string;
    apiCommit: string | null;
    clockMode: string | null;
    civilToday: string | null;
  } | null>(null);
  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setCommercialReady(true);
      return;
    }
    let cancelled = false;
    void fetchMyMembership(token)
      .then((view) => {
        if (!cancelled) setCommercial(view);
      })
      .catch(() => {
        if (!cancelled) setCommercial(null);
      })
      .finally(() => {
        if (!cancelled) setCommercialReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  useEffect(() => {
    const isLocalAcceptance =
      typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');
    if (!isLocalAcceptance) return;
    let cancelled = false;
    void Promise.all([
      fetch('/api/build-info', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/v1/health/build', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([web, api]) => {
      if (cancelled || !web) return;
      setBuildInfo({
        webCommit: String(web.commit ?? 'unknown'),
        buildId: String(web.buildId ?? 'dev'),
        apiCommit: api ? String(api.commit ?? '') : null,
        clockMode: api ? String(api.clockMode ?? '') : null,
        civilToday: api ? String(api.civilToday ?? '') : null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const earlyAccess = commercial ? commercial.entitlement.state === 'EARLY_ACCESS' : isEarlyAccessMode();
  /** Trial clock only runs after launch; until then there is no end date to show. */
  const trialPending = status === 'TRIAL' && (earlyAccess || !subscription?.trialEnd);
  const { shouldAnimate: entrance } = useAppEntranceOnce(`${MOTION_SESSION.dashboardEntrance}:cuenta`);

  return (
    <div className="mk-dashboard mk-cuenta" data-route-loading={commercialReady ? undefined : '1'}>
      <AppReveal className="mk-cuenta-stack" active={entrance}>
      {/* User info */}
      <div className="mk-cuenta-avatar-row">
        <div className="mk-cuenta-avatar">
          {((user as { name?: string | null } | null)?.name?.trim() || user?.email || 'M')[0]?.toUpperCase() ?? 'M'}
        </div>
        <div className={styles.identity}>
          {(user as { name?: string | null } | null)?.name?.trim() ? (
            <p className={styles.memberName}>{(user as { name?: string | null }).name?.trim()}</p>
          ) : null}
          <p className="mk-cuenta-email">{(user?.email ?? '—').replace('@', '\u200b@')}</p>
          <p className="mk-cuenta-role">
            {fullRoleLabel(user?.role)}
          </p>
        </div>
      </div>

      {/* Subscription */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Suscripción</p>
        <div className="mk-cuenta-info-card">
          <div className="mk-cuenta-info-row">
            <span>Estado</span>
            <span data-status={status ?? 'none'}>
              {earlyAccess || trialPending
                ? 'Acceso anticipado'
                : status
                  ? (STATUS_LABEL[status] ?? status)
                  : 'Sin plan en marcha'}
            </span>
          </div>
          {!earlyAccess && status === 'TRIAL' && !trialPending && subscription?.trialEnd ? (
            <div className="mk-cuenta-info-row">
              <span>Prueba hasta</span>
              <span>{formatAdminDate(subscription.trialEnd)}</span>
            </div>
          ) : null}
          {!earlyAccess && status === 'ACTIVE' && subscription?.currentPeriodEnd && commercial?.display.showNextCharge ? (
            <div className="mk-cuenta-info-row">
              <span>Renovación</span>
              <span>{formatAdminDate(subscription.currentPeriodEnd)}</span>
            </div>
          ) : null}
          {isMemberPreview(user) ? (
            <div className="mk-cuenta-info-row">
              <span>Acceso</span>
              <span>Versión privada de revisión</span>
            </div>
          ) : null}
        </div>
      </div>

      <PwaInstallCard />

      {/* Specialized Account Destinations (Hub) */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Tu cuenta</p>
        <nav className={styles.links} aria-label="Gestión de cuenta">
          <ButtonLink href="/cuenta/membresia" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <CreditCard size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Membresía y pagos</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/cuenta/notificaciones" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <Bell size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Notificaciones y horario de silencio</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
        </nav>
      </div>

      {/* Links */}
      <div className="mk-cuenta-section">
        <p className="mk-section-eyebrow">Accesos</p>
        <nav className={styles.links} aria-label="Accesos">
          <ButtonLink href="/precios" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <Sparkles size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Ver planes y precios</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          {canUseMemberProduct(user) ? (
            <ButtonLink href="/diagnostico/resultado?vista=respuestas" variant="ghost" className={styles.link}>
              <span className={styles.linkLead}>
                <ClipboardList size={18} className={styles.linkIcon} aria-hidden="true" />
                <span>Qué quedó guardado del cuestionario</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </ButtonLink>
          ) : null}
          <ButtonLink href="/" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <Globe size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Sitio público</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/terminos" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <FileText size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Términos de Servicio</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/privacidad" variant="ghost" className={styles.link}>
            <span className={styles.linkLead}>
              <Shield size={18} className={styles.linkIcon} aria-hidden="true" />
              <span>Política de Privacidad</span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </ButtonLink>
        </nav>
      </div>

      {/* Logout */}
      <div className="mk-cuenta-foot">
        <Button variant="danger" block onClick={() => void logout()}>
          <LogOut size={18} aria-hidden="true" />
          Cerrar sesión
        </Button>
        <p className="mk-cuenta-note">Maximus Kratos · {new Date().getFullYear()}</p>
        {buildInfo ? (
          <p className="mk-cuenta-note" data-testid="local-build-identity" style={{ fontSize: 11, opacity: 0.7 }}>
            {`Build local · Web ${buildInfo.webCommit} (${buildInfo.buildId.slice(0, 8)})${buildInfo.apiCommit ? ` · API ${buildInfo.apiCommit}` : ''}${buildInfo.civilToday ? ` · ${buildInfo.clockMode === 'deterministic' ? 'Reloj pruebas' : 'Reloj real'} ${buildInfo.civilToday}` : ''}`}
          </p>
        ) : null}
      </div>
      </AppReveal>
    </div>
  );
}
