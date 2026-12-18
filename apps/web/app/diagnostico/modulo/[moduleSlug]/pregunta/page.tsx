import { DiagnosticPlayer } from '@/features/diagnostic/DiagnosticPlayer';

export default async function PreguntaPage({
  params,
}: {
  params: Promise<{ moduleSlug: string }>;
}) {
  const { moduleSlug } = await params;
  return <DiagnosticPlayer moduleSlug={moduleSlug} />;
}
