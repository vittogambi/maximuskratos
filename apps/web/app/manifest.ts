import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Maximus Kratos',
    short_name: 'MK',
    description: 'Organiza tu semana, define tus prioridades y sostén tu ejecución en un solo sistema.',
    start_url: '/panel',
    display: 'standalone',
    background_color: '#0c0d10',
    theme_color: '#0c0d10',
    orientation: 'portrait',
    scope: '/',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
