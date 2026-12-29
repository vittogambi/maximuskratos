'use client';

import type { AuditCloseDto } from '@/lib/api';
import { AppIcon } from '@/components/app-icon';
import { moduleIntroIcon } from './module-intro-icon';
import read from './QuestionnaireRead.module.css';

type Props = {
  close: AuditCloseDto;
};

export function AuditCloseScreen({ close }: Props) {
  return (
    <div className={read.audit}>
      {close.incompleteNote ? (
        <p className={read.auditNote}>{close.incompleteNote}</p>
      ) : null}
      {close.diagnostic ? (
        <h1 className={read.auditHeadline}>{close.diagnostic}</h1>
      ) : null}
      {close.total != null ? (
        <p className={read.auditNote}>
          Suma {close.total} de {close.totalMax}
        </p>
      ) : null}
      <ul className={read.auditList}>
        {close.sections.map((section) => {
          const icon = moduleIntroIcon(section.slug, null);
          return (
            <li key={section.slug} className={read.auditItem}>
              {icon ? <AppIcon name={icon} size={20} aria-hidden /> : <span aria-hidden />}
              <div>
                <p className={read.auditTitle}>
                  {section.titleEs}: {section.sum} de {section.max}
                </p>
                <p className={read.auditMark}>{section.markLabel}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className={read.auditNote}>{close.senseNote}</p>
    </div>
  );
}
