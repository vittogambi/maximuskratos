'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { apiDiagnosticDeclaredResponses, type DeclaredResponseModule } from '@/lib/api';
import { countDeclaredAnswers, filterDeclaredModules } from '@/lib/declared-response-search';
import { knownTerritoryIdentity } from '@/components/ui/MkIcon';
import { AppIcon } from '@/components/app-icon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DeclaredAnswerRead } from './DeclaredAnswerRead';
import { DeclaredModulesToolbar } from './DeclaredModulesToolbar';
import { moduleIntroIcon } from './module-intro-icon';
import styles from './DeclaredAnswersReview.module.css';

function reviewHref(territory: string | null, moduleSlug?: string | null) {
  const params = new URLSearchParams();
  if (territory) params.set('territorio', territory);
  params.set('vista', 'respuestas');
  if (moduleSlug) params.set('modulo', moduleSlug);
  return `/diagnostico/resultado?${params.toString()}`;
}

function countLabel(count: number) {
  return count === 1 ? '1 respuesta' : `${count} respuestas`;
}

function reviewLead(total: number, parts: number) {
  if (parts <= 1) {
    return total === 1 ? '1 respuesta, tal como la escribiste.' : `${total} respuestas, tal como las escribiste.`;
  }
  return `${countLabel(total)} en ${parts} temas, tal como las escribiste.`;
}

export function DeclaredAnswersReview() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const territoryFilter = searchParams.get('territorio')?.trim() || null;
  const moduleParam = searchParams.get('modulo')?.trim() || null;
  const territory = knownTerritoryIdentity(territoryFilter);
  const [modules, setModules] = useState<DeclaredResponseModule[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousModule = useRef<string | null>(moduleParam);
  const previousScroll = useRef(0);
  const searching = query.trim().length > 0;

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    setLoadError(false);
    apiDiagnosticDeclaredResponses(token, territoryFilter ?? undefined)
      .then((resp) => {
        if (!active) return;
        setModules(resp.modules ?? []);
        setRetrying(false);
      })
      .catch(() => {
        if (!active) return;
        setModules(null);
        setLoadError(true);
        setRetrying(false);
      });
    return () => {
      active = false;
    };
  }, [territoryFilter, reloadKey]);

  const loaded = modules ?? [];
  const total = useMemo(() => countDeclaredAnswers(loaded), [loaded]);
  const visibleModules = useMemo(() => filterDeclaredModules(loaded, query), [loaded, query]);
  const visibleCount = useMemo(() => countDeclaredAnswers(visibleModules), [visibleModules]);

  const selectedSlug = useMemo(() => {
    if (moduleParam && loaded.some((mod) => mod.moduleSlug === moduleParam)) return moduleParam;
    return loaded[0]?.moduleSlug ?? null;
  }, [loaded, moduleParam]);

  const selected = loaded.find((mod) => mod.moduleSlug === selectedSlug) ?? null;
  const mobileIndexOnly = !moduleParam && !searching;
  const originHref = territoryFilter ? `/ambito/${encodeURIComponent(territoryFilter)}` : '/explorar';
  const originLabel = territory?.label ?? 'Mi vida';

  useEffect(() => {
    if (searching) return;
    if (previousModule.current && previousModule.current !== selectedSlug) {
      bodyRef.current?.scrollTo({ top: 0 });
    }
    previousModule.current = selectedSlug;
  }, [searching, selectedSlug]);

  function openModule(slug: string) {
    setSheetOpen(false);
    router.replace(reviewHref(territoryFilter, slug), { scroll: false });
  }

  function retryLoad() {
    setRetrying(true);
    setReloadKey((value) => value + 1);
  }

  function onQueryChange(value: string) {
    const nextQuery = value.trim();
    if (!searching && nextQuery) {
      previousScroll.current = bodyRef.current?.scrollTop ?? 0;
      previousModule.current = selectedSlug;
    }
    setQuery(value);
    if (searching && !nextQuery) {
      requestAnimationFrame(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = previousScroll.current;
      });
    }
  }

  return (
    <main className={styles.stage}>
      <header className={styles.header}>
        <ButtonLink href={originHref} variant="secondary" className={styles.backBtn}>
          <ChevronLeft size={18} aria-hidden="true" />
          {territory ? territory.label : 'Mi vida'}
        </ButtonLink>
      </header>

      <div className={styles.body} ref={bodyRef}>
        <div className={styles.intro}>
          <div>
            <p className={styles.kicker}>Cuestionario</p>
            <h1 className={styles.title}>Lo que respondiste</h1>
            {modules && total > 0 ? <p className={styles.meta}>{reviewLead(total, loaded.length)}</p> : null}
          </div>
          {loadError ? null : (
            <div className={styles.search}>
              <DeclaredModulesToolbar
                query={query}
                onQueryChange={onQueryChange}
                matchCount={visibleCount}
                totalCount={total}
                variant="review"
                inputId="review-declared-search"
              />
            </div>
          )}
        </div>

        {loadError ? (
          <div className={styles.empty} role="alert">
            <p>No pudimos cargar tus respuestas.</p>
            <Button type="button" variant="secondary" loading={retrying} loadingLabel="Reintentando" onClick={retryLoad}>
              Reintentar
            </Button>
          </div>
        ) : modules == null ? null : searching ? (
          visibleModules.length === 0 ? (
            <div className={styles.empty} role="status">
              <p>Ninguna respuesta coincide con esta búsqueda.</p>
              <Button type="button" variant="secondary" onClick={() => onQueryChange('')}>
                Limpiar búsqueda
              </Button>
            </div>
          ) : (
            <div className={styles.results}>
              {visibleModules.map((mod) => (
                <section key={mod.moduleSlug} className={styles.resultGroup}>
                  <h2 className={styles.groupTitle}>{mod.moduleTitle}</h2>
                  {mod.items.map((item) => (
                    <DeclaredAnswerRead key={item.questionId} item={item} />
                  ))}
                </section>
              ))}
            </div>
          )
        ) : (
          <div className={mobileIndexOnly ? styles.layoutIndexOnly : styles.layout}>
            <nav className={styles.index} aria-label="Temas">
              <ul className={styles.indexList}>
                {loaded.map((mod) => {
                  const active = mod.moduleSlug === selectedSlug;
                  const icon = moduleIntroIcon(mod.moduleSlug, null);
                  return (
                    <li key={mod.moduleSlug}>
                      <Link
                        href={reviewHref(territoryFilter, mod.moduleSlug)}
                        className={active && !mobileIndexOnly ? styles.indexRowActive : styles.indexRow}
                        aria-current={active && !mobileIndexOnly ? 'page' : undefined}
                        scroll={false}
                      >
                        <span className={styles.rowIcon} aria-hidden="true">
                          {icon ? <AppIcon name={icon} size={20} /> : null}
                        </span>
                        <span className={styles.rowCopy}>
                          <span className={styles.rowTitle}>{mod.moduleTitle}</span>
                          <span className={styles.rowMeta}>{countLabel(mod.items.length)}</span>
                        </span>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className={styles.detail}>
              {selected ? (
                <>
                  <div className={styles.mobilePicker}>
                    <Button
                      type="button"
                      variant="secondary"
                      block
                      className={styles.picker}
                      onClick={() => setSheetOpen(true)}
                    >
                      <span className={styles.rowCopy}>
                        <span className={styles.rowTitle}>{selected.moduleTitle}</span>
                        <span className={styles.rowMeta}>{countLabel(selected.items.length)}</span>
                      </span>
                      <ChevronDown size={18} aria-hidden="true" />
                    </Button>
                  </div>
                  <div className={styles.desktopHead}>
                    <h2 className={styles.moduleTitle}>{selected.moduleTitle}</h2>
                    <p className={styles.meta}>{countLabel(selected.items.length)}</p>
                  </div>
                  <div className={styles.answers} key={selected.moduleSlug}>
                    {selected.items.map((item) => (
                      <DeclaredAnswerRead key={item.questionId} item={item} />
                    ))}
                  </div>
                </>
              ) : loaded.length === 0 ? (
                <p className={styles.meta}>Todavía no hay respuestas guardadas en {originLabel}.</p>
              ) : null}
            </div>
          </div>
        )}
      </div>

      <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Temas">
        <ul className={styles.sheetList}>
          {loaded.map((mod) => {
            const active = mod.moduleSlug === selectedSlug;
            const icon = moduleIntroIcon(mod.moduleSlug, null);
            return (
              <li key={mod.moduleSlug}>
                <Button
                  type="button"
                  variant={active ? 'secondary' : 'ghost'}
                  block
                  className={styles.sheetRow}
                  onClick={() => openModule(mod.moduleSlug)}
                >
                  <span className={styles.rowIcon} aria-hidden="true">
                    {icon ? <AppIcon name={icon} size={20} /> : null}
                  </span>
                  <span className={styles.rowCopy}>
                    <span className={styles.rowTitle}>{mod.moduleTitle}</span>
                    <span className={styles.rowMeta}>{countLabel(mod.items.length)}</span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      </BottomSheet>
    </main>
  );
}
