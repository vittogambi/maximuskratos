'use client';

import { useEffect } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { HelpPanel } from './HelpPanel';
import type { HelpSurface } from './help-catalog';
import { useSearchContext } from './use-search-context';

export function HelpSheet({
  open,
  onClose,
  surface = 'home',
  weekForecast = false,
  weekNeedsPrepare = false,
  initialTopicId = null,
}: {
  open: boolean;
  onClose: () => void;
  surface?: HelpSurface;
  weekForecast?: boolean;
  weekNeedsPrepare?: boolean;
  initialTopicId?: string | null;
}) {
  const { ctx, loadContext, ready } = useSearchContext();

  useEffect(() => {
    if (open) void loadContext();
  }, [open, loadContext]);

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Ayuda"
      layout="help"
      contentInset="panel"
    >
      {ready ? (
        <HelpPanel
          key={`${surface}:${initialTopicId ?? ''}:${open ? '1' : '0'}`}
          ctx={{ ...ctx, surface, weekForecast, weekNeedsPrepare }}
          initialTopicId={initialTopicId}
          onNavigate={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}
