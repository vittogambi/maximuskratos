import { buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Invitación',
  description: 'Activa tu invitación a Maximus Kratos.',
  path: '/invitar',
  noIndex: true,
});

export default function InviteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
