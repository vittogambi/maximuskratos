'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchMemberIntelligence, type MemberIntelligenceView } from '@/lib/journey-api';
import { TERRITORIES, territoryHref } from '@/lib/welcome';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { MkMotionProvider, RevealBlock } from '@/components/motion/MkMotion';
import { LifeMandala, type TerritoryCode } from '@/components/member/visuals/MasteryArt';
import styles from './Explorar.module.css';

const TERRITORY_META: Record<
  TerritoryCode,
  {
    cardClass: string;
    subtitle: string;
  }
> = {
  MENTALIDAD: {
    cardClass: styles.territoryMentalidad,
    subtitle: 'Forma de pensar, sentir y decidir.',
  },
  RELACIONES: {
    cardClass: styles.territoryRelaciones,
    subtitle: 'Vínculos que construyes y cuidas.',
  },
  FINANZAS: {
    cardClass: styles.territoryFinanzas,
    subtitle: 'Tu relación con el dinero y tus recursos.',
  },
  SALUD_FISICA: {
    cardClass: styles.territorySalud,
    subtitle: 'Cuerpo, descanso y bienestar físico.',
  },
};

export function ExplorarClient() {
  const router = useRouter();
  const [intel, setIntel] = useState<MemberIntelligenceView | null>(null);
  const [hovered, setHovered] = useState<TerritoryCode | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    fetchMemberIntelligence(token)
      .then((view) => {
        if (active) setIntel(view);
      })
      .catch(() => {
        // Optional enrichment: page remains fully usable without intelligence hydration
      });
    return () => {
      active = false;
    };
  }, []);

  const territoryStats = new Map(
    (intel?.territories ?? []).map((row) => [row.territory.toUpperCase(), row]),
  );

  const exploredMap: Partial<Record<TerritoryCode, boolean>> = {
    MENTALIDAD: (territoryStats.get('MENTALIDAD')?.coverage.settled ?? 0) > 0,
    RELACIONES: (territoryStats.get('RELACIONES')?.coverage.settled ?? 0) > 0,
    FINANZAS: (territoryStats.get('FINANZAS')?.coverage.settled ?? 0) > 0,
    SALUD_FISICA: (territoryStats.get('SALUD_FISICA')?.coverage.settled ?? 0) > 0,
  };

  return (
    <MkMotionProvider>
      <div className={`mk-mx-wrap ${styles.page}`}>
        <RevealBlock delay={0}>
          <header className={styles.header}>
            <p className={styles.kicker}>Mi vida</p>
            <h1 className={styles.title}>Compréndete mejor.</h1>
            <p className={styles.lead}>
              Cuatro perspectivas conectadas. Explora las dimensiones de tu realidad y conecta lo que descubres con las decisiones que quieres construir.
            </p>
          </header>
        </RevealBlock>

        {/* Top Composition: Conceptual Mandala + 2x2 Territory Cards */}
        <div className={styles.topComposition}>
          <RevealBlock delay={0.05} className={styles.mandalaCard}>
            <p className={styles.mandalaEyebrow}>Una vida integral</p>
            <LifeMandala
              explored={exploredMap}
              activeTerritory={hovered}
              onHover={setHovered}
              onSelect={(code) => router.push(territoryHref(code))}
            />
            <div className={styles.mandalaFoot}>
              <strong className={styles.mandalaTitle}>Cuatro perspectivas, una misma vida.</strong>
              <p className={styles.mandalaSub}>
                Explora cada ámbito a tu ritmo. Tu perfil reúne las respuestas y reflexiones que registras.
              </p>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.1} className={styles.territoriesWrap}>
            <h2 className={styles.sectionTitleMobile}>Explora tus ámbitos</h2>
            <ul className={styles.territoryGrid} aria-label="Los cuatro ámbitos">
              {TERRITORIES.map((area) => {
                const code = area.slug as TerritoryCode;
                const meta = TERRITORY_META[code] ?? TERRITORY_META.MENTALIDAD;
                const identity = territoryIdentity(code);
                const stat = territoryStats.get(code);
                const settled = stat?.coverage.settled ?? 0;
                const required = stat?.coverage.required ?? 0;
                const statusText =
                  settled > 0 && required > 0
                    ? settled >= required
                      ? `${settled} respuestas registradas`
                      : `${settled} de ${required} exploradas`
                    : 'Comenzar exploración';

                return (
                  <li key={area.slug}>
                    <Link
                      href={territoryHref(area.slug)}
                      className={`${styles.territoryCard} ${meta.cardClass}`}
                      style={hovered === code ? { borderColor: identity.color } : undefined}
                      onMouseEnter={() => setHovered(code)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(code)}
                      onBlur={() => setHovered(null)}
                    >
                      <div className={styles.cardTop}>
                        <span className={styles.cardIcon} style={{ color: identity.color, background: identity.bg }} aria-hidden="true">
                          <MkIcon concept={identity.concept} size={20} />
                        </span>
                        <ArrowUpRight size={16} style={{ color: identity.color }} aria-hidden="true" />
                      </div>
                      <div className={styles.cardBody}>
                        <span className={styles.cardTitle}>{area.label}</span>
                        <span className={styles.cardLine}>{meta.subtitle}</span>
                      </div>
                      <span className={styles.cardStatus} style={{ color: identity.color }}>
                        {statusText}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </RevealBlock>
        </div>

        {/* Bottom Editorial Bridges: Tu Perfil Maestro & De comprender a construir */}
        <div className={styles.bottomGrid}>
          <RevealBlock delay={0.15} className={styles.bridgeCard}>
            <div className={styles.bridgeHead}>
              <h2 className={styles.sectionTitle}>Tu Perfil Maestro</h2>
              <p className={styles.bridgeSub}>Lo que has descubierto sobre ti.</p>
            </div>
            <ul className={styles.journeyList}>
              <li>
                <Link href="/perfil" className={styles.journeyLink}>
                  <span className={styles.journeyIcon} style={{ background: 'rgba(171, 165, 228, 0.14)', color: 'var(--mk-lavender)' }}>
                    <MkIcon concept="tool.perfil" size={18} />
                  </span>
                  <span>
                    <span className={styles.journeyTitle}>Consultar mi perfil</span>
                    <span className={styles.journeyHint}>Explora tus respuestas y resultados reales.</span>
                  </span>
                  <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link href="/memoria" className={styles.journeyLink}>
                  <span className={styles.journeyIcon} style={{ background: 'rgba(217, 184, 123, 0.14)', color: 'var(--mk-gold)' }}>
                    <MkIcon concept="nav.recorrido" size={18} />
                  </span>
                  <span>
                    <span className={styles.journeyTitle}>Mi recorrido</span>
                    <span className={styles.journeyHint}>Consulta tu historia y reflexiones guardadas.</span>
                  </span>
                  <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </RevealBlock>

          <RevealBlock delay={0.2} className={styles.bridgeCard}>
            <div className={styles.bridgeHead}>
              <h2 className={styles.sectionTitle}>De comprender a construir</h2>
              <p className={styles.bridgeSub}>Una dirección personal puede nacer de lo que descubres.</p>
            </div>
            <ul className={styles.journeyList}>
              <li>
                <Link href="/proposito" className={styles.journeyLink}>
                  <span className={styles.journeyIcon} style={{ background: 'rgba(217, 184, 123, 0.14)', color: 'var(--mk-gold)' }}>
                    <MkIcon concept="tool.direccion" size={18} />
                  </span>
                  <span>
                    <span className={styles.journeyTitle}>Mi dirección</span>
                    <span className={styles.journeyHint}>Reflexiona sobre lo que realmente importa.</span>
                  </span>
                  <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link href="/disenar" className={styles.journeyLink}>
                  <span className={styles.journeyIcon} style={{ background: 'rgba(128, 197, 165, 0.14)', color: 'var(--color-success)' }}>
                    <MkIcon concept="tool.disenar" size={18} />
                  </span>
                  <span>
                    <span className={styles.journeyTitle}>Diseñar un cambio</span>
                    <span className={styles.journeyHint}>Crea un plan concreto desde tu realidad.</span>
                  </span>
                  <ChevronRight size={16} color="var(--color-text-secondary, #b8bac0)" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </RevealBlock>
        </div>
      </div>
    </MkMotionProvider>
  );
}
