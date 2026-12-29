'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import {
  HELP_CATEGORY_LABEL,
  HELP_CATEGORY_ORDER,
  HELP_SURFACE_LABEL,
  availableHelpTopics,
  searchableHelpTopics,
  type HelpContext,
  type HelpTopic,
} from './help-catalog';
import { SEARCH_COMMANDS, resolveCommandHref, type SearchCommand } from './command-registry';
import { matchesSearch, searchScore } from './search-match';
import styles from './HelpPanel.module.css';

function relatedAction(topic: HelpTopic, ctx: HelpContext): SearchCommand | null {
  for (const id of topic.relatedCommandIds ?? []) {
    const command = SEARCH_COMMANDS.find((item) => item.id === id);
    if (!command || !command.available(ctx)) continue;
    const href = resolveCommandHref(command, ctx);
    if (!href) continue;
    if (ctx.surface === 'explore' && command.id === 'explore-life') continue;
    return command;
  }
  return null;
}

export function HelpPanel({
  ctx,
  initialTopicId = null,
  onNavigate,
}: {
  ctx: HelpContext;
  initialTopicId?: string | null;
  onNavigate: () => void;
}) {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(initialTopicId);
  const searching = Boolean(query.trim());
  const topics = useMemo(
    () => (searching ? searchableHelpTopics(ctx) : availableHelpTopics(ctx)),
    [ctx, searching],
  );
  const filtered = useMemo(() => {
    if (!searching) return topics;
    return topics
      .filter((topic) => matchesSearch(query, [topic.question, topic.answer, ...topic.terms]))
      .sort((a, b) => searchScore(query, b.question, b.terms, [b.answer]) - searchScore(query, a.question, a.terms, [a.answer]));
  }, [query, searching, topics]);

  useEffect(() => {
    setOpenId(initialTopicId);
  }, [initialTopicId]);

  useEffect(() => {
    if (openId && !filtered.some((topic) => topic.id === openId)) setOpenId(null);
  }, [filtered, openId]);

  const surfaceLabel = HELP_SURFACE_LABEL[ctx.surface];
  const groups = searching
    ? [{ category: 'results', title: null as string | null, items: filtered }]
    : HELP_CATEGORY_ORDER[ctx.surface]
        .map((category) => ({
          category,
          title: surfaceLabel && HELP_CATEGORY_ORDER[ctx.surface].length === 1 ? surfaceLabel : HELP_CATEGORY_LABEL[category],
          items: filtered.filter((topic) => topic.category === category),
        }))
        .filter((group) => group.items.length > 0);

  return (
    <div className={styles.panel}>
      <label className={styles.searchLabel}>
        <Search size={16} aria-hidden="true" />
        <input
          className={styles.searchInput}
          value={query}
          placeholder="Buscar en la ayuda"
          aria-label="Buscar en la ayuda"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div className={styles.scroll}>
        {groups.length === 0 || groups.every((group) => group.items.length === 0) ? (
          <p className={styles.empty} role="status">
            No hay una respuesta para esa búsqueda.
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.category} className={styles.group}>
              {group.title ? <h3 className={styles.groupTitle}>{group.title}</h3> : null}
              <ul className={styles.list}>
                {group.items.map((topic) => {
                  const expanded = openId === topic.id;
                  const action = relatedAction(topic, ctx);
                  const lines = topic.answer.split('\n').filter(Boolean);
                  const answerId = `help-answer-${topic.id}`;
                  return (
                    <li key={topic.id} className={styles.item} data-open={expanded ? 'true' : 'false'}>
                      <button
                        type="button"
                        className={styles.question}
                        aria-expanded={expanded}
                        aria-controls={answerId}
                        onClick={() => setOpenId(expanded ? null : topic.id)}
                      >
                        <span className={styles.questionText}>{topic.question}</span>
                        <ChevronDown className={styles.chevron} size={18} aria-hidden="true" />
                      </button>
                      <div
                        id={answerId}
                        className={styles.answerWrap}
                        aria-hidden={!expanded}
                        inert={expanded ? undefined : true}
                      >
                        <div className={styles.answerInner}>
                          <div className={styles.answer}>
                            {lines.map((line, index) => (
                              <p key={`${topic.id}-${index}`}>{line}</p>
                            ))}
                            {action ? (
                              <div className={styles.actions}>
                                <ButtonLink variant="ghost" href={resolveCommandHref(action, ctx)!} onClick={onNavigate}>
                                  {action.title}
                                </ButtonLink>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}