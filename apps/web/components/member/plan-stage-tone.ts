export function planStageTone(stage: string): 'success' | 'neutral' | 'warning' | 'muted' {
  const s = stage.toLowerCase();
  if (s === 'active' || s === 'maintenance') return 'success';
  if (s === 'preparing' || s === 'draft') return 'neutral';
  if (s === 'paused') return 'warning';
  return 'muted';
}
