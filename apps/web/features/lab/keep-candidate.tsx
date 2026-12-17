import { Button } from '@/components/ui';
export function KeepCandidateButton({
  blocked,
  worsensWithoutVerdict,
  onKeep,
}: {
  blocked: boolean;
  worsensWithoutVerdict: number;
  onKeep: () => void;
}) {
  return (
    <span>
      {blocked ? <span>Hay {worsensWithoutVerdict} casos que empeoran sin veredicto.</span> : null}
      <Button variant="primary" disabled={blocked} onClick={onKeep}>
        Sí, mantener este cambio
      </Button>
    </span>
  );
}
