'use client';

import { createContext, useContext, type ReactNode } from 'react';

const MemberRouteMotionContext = createContext(false);

export function MemberRouteMotionProvider({ children }: { children: ReactNode }) {
  return <MemberRouteMotionContext.Provider value={true}>{children}</MemberRouteMotionContext.Provider>;
}

export function useMemberRouteMotion() {
  return useContext(MemberRouteMotionContext);
}
