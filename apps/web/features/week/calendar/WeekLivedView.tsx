'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, Contrast, Minus, X } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { journeyCalendar, type CalendarPayload } from '@/lib/journey-api';
import {
  fetchActionLinks,
  fetchDailyReflections,
  fetchLifeActivityLogs,
  type DailyReflectionDto,
  type LifeActivityLogDto,
  type PlanActionActivityLinkDto,
} from '@/lib/life/life-records-api';
import { isoFromWeekday, longCivilDay } from '@/lib/life/life-week';

type Props = {
  weekStart: string;
  focusDay: number;
  period: 'day' | 'span' | 'week';
};

function StatusBadge({ status }: { status: string }) {
  if (status === 'DONE') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#8ec8aa', fontSize: 12, fontWeight: 600 }}>
        <Check size={14} strokeWidth={2.5} aria-hidden="true" />
        Realizada
      </span>
    );
  }
  if (status === 'PARTIAL') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#ddb878', fontSize: 12, fontWeight: 600 }}>
        <Contrast size={14} aria-hidden="true" />
        Parcial
      </span>
    );
  }
  if (status === 'SKIPPED') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--mk-status-skipped, #d46565)', fontSize: 12, fontWeight: 600 }}>
        <X size={14} aria-hidden="true" />
        No realizada
      </span>
    );
  }
  if (status === 'NOT_APPLICABLE') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--mk-status-na, #8aa4b8)', fontSize: 12, fontWeight: 600 }}>
        <Minus size={14} aria-hidden="true" />
        No correspondía
      </span>
    );
  }
  return null;
}

function shortDayEs(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const dt = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' }).format(dt);
}

export function WeekLivedView({ weekStart, focusDay, period }: Props) {
  const [logs, setLogs] = useState<LifeActivityLogDto[]>([]);
  const [reflections, setReflections] = useState<DailyReflectionDto[]>([]);
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [loading, setLoading] = useState(true);

  const weekEnd = useMemo(() => (weekStart ? isoFromWeekday(weekStart, 7) : ''), [weekStart]);
  const focusIso = useMemo(() => (weekStart ? isoFromWeekday(weekStart, focusDay) : ''), [weekStart, focusDay]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !weekStart || !weekEnd) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchLifeActivityLogs(token, { from: weekStart, to: weekEnd }).catch(() => [] as LifeActivityLogDto[]),
      fetchDailyReflections(token, { from: weekStart, to: weekEnd }).catch(() => [] as DailyReflectionDto[]),
      journeyCalendar(token).catch(() => null),
      fetchActionLinks(token).catch(() => [] as PlanActionActivityLinkDto[]),
    ]).then(([l, r, c, lk]) => {
      if (cancelled) return;
      setLogs(l);
      setReflections(r);
      setCalendar(c);
      setLinks(lk);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [weekStart, weekEnd]);

  const inScope = (day: string) => (period === 'day' ? day === focusIso : day >= weekStart && day <= weekEnd);

  const scopedLogs = useMemo(() => logs.filter((l) => inScope(l.day)), [logs, period, focusIso, weekStart, weekEnd]);
  const scopedReflections = useMemo(
    () => reflections.filter((r) => inScope(r.day)),
    [reflections, period, focusIso, weekStart, weekEnd],
  );

  const actionTitleMap = useMemo(() => {
    const map = new Map<string, { title: string; planId: string; planTitle: string }>();
    for (const plan of calendar?.plans ?? []) {
      for (const act of plan.actions ?? []) {
        map.set(act.id, { title: act.title, planId: plan.id, planTitle: plan.title });
      }
    }
    return map;
  }, [calendar?.plans]);

  const scopedRecords = useMemo(
    () =>
      (calendar?.records ?? []).filter(
        (r) => r.status !== 'PENDING' && inScope(r.day) && actionTitleMap.has(r.actionId),
      ),
    [calendar?.records, actionTitleMap, period, focusIso, weekStart, weekEnd],
  );

  // Avoid showing a duplicate row when a habitual LifeActivityLog has an active link to a PlanAction already recorded on the same day
  const deduplicatedLogs = useMemo(() => {
    const recordedActivityDays = new Set<string>();
    const activityByActionId = new Map<string, string>();
    for (const lk of links) activityByActionId.set(lk.planActionId, lk.lifeActivityId);
    for (const rec of scopedRecords) {
      const actId = activityByActionId.get(rec.actionId);
      if (actId) recordedActivityDays.add(`${actId}|${rec.day}`);
    }
    return scopedLogs.filter((log) => !(log.lifeActivityId && recordedActivityDays.has(`${log.lifeActivityId}|${log.day}`)));
  }, [scopedLogs, scopedRecords, links]);

  if (loading) {
    return (
      <p style={{ color: 'var(--color-text-secondary)', fontSize: 14, padding: '16px 0' }}>
        Cargando experiencias registradas…
      </p>
    );
  }

  const hasEntries = deduplicatedLogs.length > 0 || scopedRecords.length > 0 || scopedReflections.length > 0;

  return (
    <section aria-label="Semana vivida" style={{ display: 'grid', gap: 14, marginTop: 8 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: 'var(--color-text)' }}>
        {period === 'day' ? `Lo que viviste el ${longCivilDay(focusIso).toLowerCase()}` : 'Lo que viviste esta semana'}
      </h2>

      {!hasEntries ? (
        <div
          style={{
            padding: 18,
            borderRadius: 16,
            border: '1px solid rgba(255,255,255,0.08)',
            background: '#14161a',
            display: 'grid',
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 15, color: 'var(--color-text)' }}>Todavía no hay registros en esta fecha.</strong>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
            Solo aparecen experiencias que decidiste registrar. Lo que no anotaste no cuenta como incumplimiento.
          </p>
        </div>
      ) : null}

      {scopedRecords.length > 0 || deduplicatedLogs.length > 0 ? (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            borderRadius: 16,
            border: '1px solid rgba(255,255,255,0.08)',
            background: '#14161a',
            overflow: 'hidden',
          }}
        >
          {scopedRecords.map((rec) => {
            const info = actionTitleMap.get(rec.actionId)!;
            return (
              <li
                key={`rec-${rec.id}`}
                style={{
                  padding: '13px 15px',
                  borderBottom: '1px solid rgba(255,255,255,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
                  <strong style={{ fontSize: 14.5, color: 'var(--color-text)' }}>{info.title}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                    {period !== 'day' ? `${shortDayEs(rec.day)}, ` : ''}
                    Acción de{' '}
                    <Link href={`/planes/${info.planId}`} style={{ color: '#ddb878', textDecoration: 'none' }}>
                      {info.planTitle}
                    </Link>
                  </span>
                  {rec.note ? (
                    <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
                      “{rec.note}”
                    </span>
                  ) : null}
                </div>
                <StatusBadge status={rec.status} />
              </li>
            );
          })}
          {deduplicatedLogs.map((log) => (
            <li
              key={`log-${log.id}`}
              style={{
                padding: '13px 15px',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
                <strong style={{ fontSize: 14.5, color: 'var(--color-text)' }}>{log.title}</strong>
                <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                  {period !== 'day' ? `${shortDayEs(log.day)}, ` : ''}
                  {log.source === 'HABITUAL' ? 'Actividad habitual' : 'Espontánea'}
                  {log.actualMinutes ? `, ${log.actualMinutes} min` : ', sin hora'}
                </span>
                {log.note ? (
                  <span style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
                    “{log.note}”
                  </span>
                ) : null}
              </div>
              <StatusBadge status={log.status} />
            </li>
          ))}
        </ul>
      ) : null}

      {scopedReflections.map((ref) => (
        <article
          key={ref.id}
          style={{
            padding: 16,
            borderRadius: 16,
            border: '1px solid rgba(221, 184, 120, 0.24)',
            background: 'linear-gradient(135deg, rgba(221, 184, 120, 0.08), #14161a 82%)',
            display: 'grid',
            gap: 8,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#ddb878',
            }}
          >
            <BookOpen size={13} aria-hidden="true" />
            {`Tu reflexión, ${shortDayEs(ref.day)}`}
          </span>
          {ref.note ? (
            <p style={{ margin: 0, fontFamily: 'var(--font-editorial)', fontSize: 17, lineHeight: 1.48, color: '#f4f1ea' }}>
              «{ref.note}»
            </p>
          ) : null}
          {ref.deepNote ? (
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-text-secondary)' }}>
              {ref.deepNote}
            </p>
          ) : null}
          <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Escrito por ti</span>
        </article>
      ))}

      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
        Solo aparecen experiencias que decidiste registrar. Lo que no anotaste no cuenta como incumplimiento.
      </p>
    </section>
  );
}
