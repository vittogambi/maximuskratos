'use client';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { HELP_TOPICS } from './command-registry';
import styles from './GlobalSearch.module.css';

const HOME_TOPICS = ['routine-week', 'log-schedule', 'prepare-week', 'design', 'profile', 'memory'] as const;

export function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Ayuda"
      description="Consultas breves. Puedes volver cuando lo necesites."
    >
      <div className={styles.groups}>
        {HOME_TOPICS.map((id) => {
          const topic = HELP_TOPICS[id];
          if (!topic) return null;
          return (
            <section key={id} className={styles.helpBody}>
              <strong>{topic.title}</strong>
              <p>{topic.body}</p>
            </section>
          );
        })}
      </div>
    </BottomSheet>
  );
}
