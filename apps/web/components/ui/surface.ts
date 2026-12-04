'use client';

import { useEffect, useState } from 'react';

/**
 * Member and questionnaire tokens live on their shell, not on :root.
 * Portaled popups mount inside the shell that carries `data-mk-surface` so they keep that palette.
 */
export function useSurfaceContainer(): HTMLElement | undefined {
  const [container, setContainer] = useState<HTMLElement | undefined>(undefined);
  useEffect(() => {
    setContainer(document.querySelector<HTMLElement>('[data-mk-surface]') ?? undefined);
  }, []);
  return container;
}
