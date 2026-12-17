/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'warn',
      comment: 'Los ciclos que ya existen están en la línea base. Un ciclo nuevo se corrige, no se hereda.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-prod-import-from-prototipos',
      severity: 'warn',
      comment: 'El producto no importa app/prototipos. Un import nuevo hacia esa carpeta es una violación.',
      from: {
        path: '^apps/web/',
        pathNot: '^apps/web/(app/prototipos/|test/)',
      },
      to: { path: '^apps/web/app/prototipos/' },
    },
    {
      name: 'no-ui-to-features',
      severity: 'error',
      comment: 'Las primitivas, los iconos, los gráficos, el motion y la PWA no importan una funcionalidad ni una página.',
      from: { path: '^apps/web/components/(ui|icons|charts|motion|pwa)/' },
      to: { path: '^apps/web/(features|app)/' },
    },
    {
      name: 'no-lib-to-screens',
      severity: 'error',
      comment: 'lib no importa pantallas ni funcionalidades. AppShell sí puede integrar sesión, notificaciones y gates.',
      from: { path: '^apps/web/lib/' },
      to: { path: '^apps/web/(features|app)/' },
    },
    {
      name: 'no-life-to-matrix',
      severity: 'error',
      comment: 'El ciclo de vida no depende del motor de la Matriz.',
      from: { path: '^apps/(web/components/time|web/features/week|web/app/fundacion|web/features/foundation|api/src/journey/life)/' },
      to: { path: 'matrix-engine' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: ['(^|/)\\.next', '(^|/)dist', '(^|/)coverage', '\\.d\\.ts$'],
    },
    tsConfig: { fileName: 'apps/web/tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['module', 'main'],
    },
  },
};
