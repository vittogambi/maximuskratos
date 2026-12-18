'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BarChart3, ChevronDown, ChevronRight, Link2, Target } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { journeyCalendar, journeyWeeks, type CalendarPayload } from '@/lib/journey-api';
import { fetchActionLinks, type PlanActionActivityLinkDto } from '@/lib/life/life-records-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { formatMinutes } from '@/lib/life/time';
import { ButtonLink } from '@/components/ui/Button';
import { CollapseMotion } from '@/components/motion/MkMotion';
import { ActionRecordSheet, type RecordTargetAction } from '@/features/week/records/ActionRecordSheet';
import { expectedRevisionOf, occurrenceKeyOf } from '@/features/week/records/record-identity';
import { actionsForDay, executionStatusLabel, type DayRecordRef } from './plan-day';
import styles from './WeekPlanPanel.module.css';

export function WeekPlanPanel({
  weekStart,
  selectedDayIso,
  timeAnalysisNode,
}: {
  weekStart: string;
  selectedDayIso: string;
  timeAnalysisNode: React.ReactNode;
}) {
  const requestRef = useRef(0);
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [closed, setClosed] = useState(false);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [showTimeAnalysis, setShowTimeAnalysis] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token || !weekStart) return () => undefined;
    const request = requestRef.current + 1;
    requestRef.current = request;
    const controller = new AbortController();
    Promise.all([
      journeyCalendar(token, { signal: controller.signal }, weekStart).catch(() => null),
      journeyWeeks(token).catch(() => [] as { weekStart: string }[]),
      fetchActionLinks(token).catch(() => [] as PlanActionActivityLinkDto[]),
    ]).then(([cal, weeks, actionLinks]) => {
      if (request !== requestRef.current) return;
      if (cal && cal.weekStart !== weekStart) return;
      setCalendar(cal);
      setClosed(weeks.some((week) => week.weekStart === weekStart));
      setLinks(actionLinks);
      setRecordTarget((current) => {
        if (!current || !cal) return current;
        const match = cal.records.find(
          (row) =>
            row.actionId === current.actionId &&
            row.day === current.day &&
            occurrenceKeyOf(row) === occurrenceKeyOf(current),
        );
        if (!match) return current;
        return {
          ...current,
          currentStatus: match.status,
          currentNote: match.note,
          currentRevision: expectedRevisionOf(match),
        };
      });
    });
    return () => controller.abort();
  }, [weekStart]);

  useEffect(() => {
    const cancel = load();
    return cancel;
  }, [load]);

  useEffect(() => {
    setRecordTarget(null);
  }, [weekStart, selectedDayIso]);

  const linkByActionId = useMemo(() => {
    const map = new Map<string, PlanActionActivityLinkDto>();
    for (const row of links) map.set(row.planActionId, row);
    return map;
  }, [links]);

  const dayToRecord = selectedDayIso || calendar?.today || '';
  const today = calendar?.today ?? '';
  const futureDay = Boolean(today && dayToRecord > today);

  const rows = useMemo(() => {
    const actions = (calendar?.plans ?? []).flatMap((plan) =>
      (plan.actions ?? []).map((action) => ({
        id: action.id,
        title: action.title,
        planId: plan.id,
        planTitle: plan.title,
        active: action.active,
        doneWhen: action.doneWhen,
        minutesPerOccasion: (action as { minutesPerOccasion?: number | null }).minutesPerOccasion ?? null,
      })),
    );
    const records: DayRecordRef[] = (calendar?.records ?? []).map((row) => ({
      id: row.id,
      actionId: row.actionId,
      day: row.day,
      status: row.status,
      occurrenceKey: row.occurrenceKey,
      revision: row.revision,
      note: row.note,
    }));
    return actionsForDay(actions, calendar?.occasions, records, dayToRecord);
  }, [calendar, dayToRecord]);

  function openRecord(action: (typeof rows)[number]['action'], record: DayRecordRef | null) {
    setRecordTarget({
      actionId: action.id,
      planId: action.planId,
      title: briefActionTitle(action.title),
      day: dayToRecord,
      occurrenceKey: record ? occurrenceKeyOf(record) : 'default',
      doneWhen: action.doneWhen,
      currentStatus: record?.status,
      currentNote: record?.note,
      currentRevision: expectedRevisionOf(record),
    });
  }

  return (
    <div className={styles.stack}>
      {rows.length > 0 ? (
        <section className={styles.card} aria-label="Acciones de tus planes">
          <div className={styles.head}>
            <span className={styles.headTitle}>
              <Target size={15} color="#7ac99c" aria-hidden="true" />
              <h2>Acciones de tus planes</h2>
            </span>
            <Link href="/planes" className={styles.goldLink}>
              Planes
            </Link>
          </div>
          {futureDay ? <p className={styles.meta}>Podrás registrarla cuando llegue el día.</p> : null}
          {closed ? <p className={styles.meta}>Esta semana ya está cerrada. Puedes ver sus registros.</p> : null}
          <ul className={styles.list}>
            {rows.map((row) => {
              const link = linkByActionId.get(row.action.id);
              const entries = row.records.length > 0 ? row.records : [null];
              return entries.map((record) => {
                const status = record?.status;
                const label = record
                  ? executionStatusLabel(status)
                  : futureDay
                    ? 'Prevista'
                    : closed
                      ? 'Sin registro'
                      : 'Registrar';
                const canWrite = !futureDay && !closed;
                return (
                  <li key={`${row.action.id}:${record ? occurrenceKeyOf(record) : 'new'}`} className={styles.row}>
                    <div className={styles.rowBody}>
                      <strong className={styles.title}>{briefActionTitle(row.action.title)}</strong>
                      <span className={styles.meta}>
                        {link ? (
                          <span className={styles.linkTag}>
                            <Link2 size={12} aria-hidden="true" />
                            Vinculada con {link.lifeActivityTitle}
                          </span>
                        ) : row.action.minutesPerOccasion ? (
                          `${formatMinutes(row.action.minutesPerOccasion)} por sesión`
                        ) : row.flexible ? (
                          'Sin día fijo'
                        ) : record ? (
                          'Registro guardado'
                        ) : (
                          'Sin registro'
                        )}
                      </span>
                    </div>
                    {canWrite ? (
                      <button
                        type="button"
                        className={status === 'DONE' ? styles.doneBtn : styles.recBtn}
                        onClick={() => openRecord(row.action, record)}
                      >
                        {label}
                      </button>
                    ) : (
                      <span className={styles.meta}>{label}</span>
                    )}
                  </li>
                );
              });
            })}
          </ul>
        </section>
      ) : null}

      <section className={styles.card} aria-label="Tu tiempo">
        <button
          type="button"
          className={styles.disclosureBtn}
          aria-expanded={showTimeAnalysis}
          onClick={() => setShowTimeAnalysis((open) => !open)}
        >
          <span className={styles.disclosureLeft}>
            <span className={styles.iconBox} aria-hidden="true">
              <BarChart3 size={16} />
            </span>
            <span>
              <strong className={styles.title}>Tu tiempo</strong>
              <span className={styles.meta}>Cómo se reparte la semana</span>
            </span>
          </span>
          {showTimeAnalysis ? (
            <ChevronDown size={16} color="var(--color-text-secondary)" aria-hidden="true" />
          ) : (
            <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
          )}
        </button>
        <CollapseMotion open={showTimeAnalysis}>
          <div className={styles.analysisInner}>{timeAnalysisNode}</div>
        </CollapseMotion>
      </section>

      <ButtonLink variant="secondary" block href={`/semana/revision?semana=${encodeURIComponent(weekStart)}`}>
        Revisar la semana
      </ButtonLink>

      <ActionRecordSheet
        open={Boolean(recordTarget)}
        target={recordTarget}
        todayIso={today || undefined}
        onClose={() => setRecordTarget(null)}
        onSaved={() => load()}
        onConflict={() => load()}
      />
    </div>
  );
}
