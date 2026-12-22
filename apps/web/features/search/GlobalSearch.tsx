'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { readFoundationAccess } from '@/lib/foundation-access';
import { fetchPlansList } from '@/lib/plans-cache';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import {
  HELP_TOPICS,
  filterCommands,
  groupCommands,
  resolveCommandHref,
  type SearchCommand,
  type SearchContext,
} from './command-registry';
import styles from './GlobalSearch.module.css';

export const OPEN_SEARCH_EVENT = 'mk-open-search';

export function openGlobalSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

export function GlobalSearch() {
  const router = useRouter();
  const { user } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [helpId, setHelpId] = useState<string | null>(null);
  const [ctx, setCtx] = useState<SearchContext>({ foundationAllowed: false, draftPlanHref: null });
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActive(0);
    setHelpId(null);
  }, []);

  const loadContext = useCallback(async () => {
    const token = getAccessToken();
    const access = await readFoundationAccess(token);
    let draftPlanHref: string | null = null;
    if (access.allowed && token) {
      const plans = await fetchPlansList(token, { userId: user?.id ?? null }).catch(() => []);
      const draft = plans.find((plan) => (plan.stage ?? plan.status) === 'PREPARING' || plan.status === 'DRAFT');
      if (draft) draftPlanHref = `/disenar/${draft.id}`;
    }
    setCtx({ foundationAllowed: access.allowed, draftPlanHref });
  }, [user?.id]);

  useEffect(() => {
    function onOpen() {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
      void loadContext();
    }
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      onOpen();
    }
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, [loadContext]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open, helpId]);

  const results = useMemo(() => filterCommands(query, ctx), [query, ctx]);
  const grouped = useMemo(() => groupCommands(results), [results]);
  const flat = results;

  useEffect(() => {
    setActive(0);
  }, [query, ctx.foundationAllowed, ctx.draftPlanHref]);

  function run(command: SearchCommand) {
    if (command.helpId) {
      setHelpId(command.helpId);
      return;
    }
    const href = resolveCommandHref(command, ctx);
    if (!href) return;
    close();
    router.push(href);
  }

  const help = helpId ? HELP_TOPICS[helpId] : null;

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          close();
          triggerRef.current?.focus();
        }
      }}
      title={help ? help.title : 'Buscar'}
      description={help ? undefined : 'Acciones, secciones y ayuda. No incluye notas privadas.'}
      size="full"
      finalFocus={triggerRef}
    >
      {help ? (
        <div className={styles.helpBody}>
          <p>{help.body}</p>
          <Button variant="secondary" onClick={() => setHelpId(null)}>
            Volver a la búsqueda
          </Button>
        </div>
      ) : (
        <div className={styles.panel}>
          <label className={styles.searchLabel}>
            <Search size={16} aria-hidden="true" />
            <input
              ref={inputRef}
              className={styles.searchInput}
              value={query}
              placeholder="Buscar una acción o una sección"
              aria-label="Buscar una acción o una sección"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setActive((index) => Math.min(flat.length - 1, index + 1));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActive((index) => Math.max(0, index - 1));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  const command = flat[active];
                  if (command) run(command);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  close();
                }
              }}
            />
          </label>

          {flat.length === 0 ? (
            <p className={styles.empty} role="status">
              {query.trim() ? 'No hay resultados para esa búsqueda.' : 'Escribe para buscar, o elige una opción.'}
            </p>
          ) : (
            <div className={styles.groups} role="listbox" aria-label="Resultados">
              {grouped.map((entry) => (
                <section key={entry.group} className={styles.group}>
                  <h3 className={styles.groupTitle}>{entry.group}</h3>
                  <ul className={styles.list}>
                    {entry.items.map((command) => {
                      const index = flat.findIndex((item) => item.id === command.id);
                      return (
                        <li key={command.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={index === active}
                            className={`${styles.item} ${index === active ? styles.itemActive : ''}`}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => run(command)}
                          >
                            <strong>{command.title}</strong>
                            <span>{command.hint}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
