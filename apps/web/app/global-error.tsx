'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#101113',
          color: '#f3f0ea',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: 24,
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: 420,
            width: '100%',
            padding: 24,
            borderRadius: 18,
            background: '#17191c',
            border: '1px solid rgba(243, 240, 234, 0.1)',
            display: 'grid',
            gap: 12,
          }}
        >
          <p style={{ margin: 0, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#d9b87b', fontWeight: 700 }}>
            Error inesperado
          </p>
          <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.2 }}>
            No pudimos cargar Maximus Kratos
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#b8bac0', lineHeight: 1.5 }}>
            Intenta recargar esta pantalla. Si el problema persiste, vuelve a tu inicio.
          </p>
          <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: 46,
                borderRadius: 12,
                border: 0,
                background: '#be202d',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reintentar
            </button>
            <a
              href="/panel"
              style={{
                minHeight: 44,
                display: 'grid',
                placeItems: 'center',
                color: '#f3f0ea',
                textDecoration: 'none',
                fontSize: 14,
              }}
            >
              Ir a mi inicio
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
