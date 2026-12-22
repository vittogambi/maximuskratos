import { MemberLoading } from '@/components/member/MemberState';

/** Visible immediately on a real wait. No minimum duration and no fake progress. */
export default function MemberRouteLoading() {
  return <MemberLoading label="Cargando sección" lines={3} />;
}
