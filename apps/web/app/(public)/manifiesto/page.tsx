import { ManifiestoContent } from '@/features/marketing/pages/manifiesto-content';
import { faqJsonLd } from '@/lib/faq';
import { MANIFIESTO_FAQ_ITEMS } from '@/features/marketing/copy/manifiesto-faq';
import { breadcrumbJsonLd, serializeJsonLd } from '@/lib/schema';
import { buildPageMetadata } from '@/lib/seo';

export const metadata = buildPageMetadata({
  title: 'Manifiesto',
  description:
    'El manifiesto de Maximus Kratos: el nombre, el fundamento clásico, las creencias y la decisión de construir un sistema de coherencia entre identidad, propósito, estándares y conducta, bajo una misma dirección.',
  path: '/manifiesto',
});

export default function ManifiestoPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(
            faqJsonLd(MANIFIESTO_FAQ_ITEMS),
            breadcrumbJsonLd([
              { name: 'Inicio', path: '/' },
              { name: 'Manifiesto', path: '/manifiesto' },
            ]),
          ),
        }}
      />
      <ManifiestoContent />
    </>
  );
}
