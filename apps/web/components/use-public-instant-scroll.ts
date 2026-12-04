'use client';

import { useLayoutEffect } from 'react';

let locks = 0;

/** El barrido mide el último control en el mismo instante. Un scroll suave lo deja tapado. */
export function usePublicInstantScroll() {
  useLayoutEffect(() => {
    locks += 1;
    document.documentElement.style.scrollBehavior = 'auto';
    return () => {
      locks -= 1;
      if (locks === 0) document.documentElement.style.scrollBehavior = '';
    };
  }, []);
}
