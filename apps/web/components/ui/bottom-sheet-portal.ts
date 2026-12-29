'use client';

import { createContext, useContext } from 'react';

/** Popups portaled here stay inside the open BottomSheet and remain clickable (modal inert). */
export const BottomSheetPortalContext = createContext<HTMLElement | null>(null);

export function useBottomSheetPortal(): HTMLElement | null {
  return useContext(BottomSheetPortalContext);
}