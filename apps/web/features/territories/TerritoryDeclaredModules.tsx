'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { DeclaredResponseModule } from '@/lib/api';
import { ButtonLink } from '@/components/ui/Button';
import { readTerritoryScroll } from './territory-ficha';
import styles from './TerritoryDeclaredModules.module.css';

type Props = {
  modules: DeclaredResponseModule[];
  territory: string;
  embedded?: boolean;
};

function answeredItems(modules: DeclaredResponseModule[]) {
  return modules
    .map((module) => ({
      ...module,
      items: module.items.filter((item) => !item.skipped && !item.exceptionKind),
    }))
    .filter((module) => module.items.length > 0);
}

function reviewHref(territory: string, moduleSlug?: string) {
  const params = new URLSearchParams({
    territorio: territory,
    vista: 'respuestas',
  });
  if (moduleSlug) params.set('modulo', moduleSlug);
  return `/diagnostico/resultado?${params.toString()}`;
}

function rememberScroll(territory: string) {
  try {
    sessionStorage.setItem(`mk-ambito-scroll:${territory}`, String(readTerritoryScroll()));
  } catch {
    /* ignore quota or private mode */
  }
}

function countLabel(count: number) {
  return count === 1 ? '1 respuesta declarada' : `${count} respuestas declaradas`;
}

export function TerritoryDeclaredModules({ modules, territory, embedded = false }: Props) {
  const groups = answeredItems(modules);
  const total = groups.reduce((sum, mod) => sum + mod.items.length, 0);

  if (total === 0) return null;

  const single = groups.length === 1;

  return (
    <div className={`${styles.wrap} ${embedded ? styles.embedded : ''}`}>
      <header className={styles.head}>
        <h3 className={styles.title}>Tus respuestas</h3>
        <p className={styles.meta}>
          {countLabel(total)}
          {groups.length > 1 ? ` · ${groups.length} módulos` : ''}
        </p>
      </header>

      <ul className={styles.list}>
        {groups.map((mod) => (
          <li key={mod.moduleSlug}>
            <Link
              href={reviewHref(territory, mod.moduleSlug)}
              className={styles.row}
              onClick={() => rememberScroll(territory)}
            >
              <span className={styles.rowCopy}>
                <span className={styles.rowTitle}>{mod.moduleTitle}</span>
                <span className={styles.rowMeta}>{countLabel(mod.items.length)}</span>
              </span>
              <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>

      {single ? null : (
        <ButtonLink
          href={reviewHref(territory)}
          variant="secondary"
          size="lg"
          block
          onClick={() => rememberScroll(territory)}
        >
          Revisar todas las respuestas
        </ButtonLink>
      )}
    </div>
  );
}
