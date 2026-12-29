'use client';

import { ExplorarClient } from './ExplorarClient';
import styles from './MiVidaShell.module.css';

export function MiVidaShell() {
  return (
    <div className={`mk-mx-wrap ${styles.shell}`} data-mk-page="mi-vida">
      <header className={styles.header}>
        <h1 className={styles.title}>Mi vida</h1>
      </header>
      <div className={styles.content}>
        <ExplorarClient active />
      </div>
    </div>
  );
}