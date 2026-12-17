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
      comment: 'Fundación y Semana todavía importan app/prototipos. No agregues otro import de producción hacia esa carpeta.',
      from: {
        path: '^apps/web/',
        pathNot: '^apps/web/(app/prototipos/|test/)',
      },
      to: { path: '^apps/web/app/prototipos/' },
    },
    {
      name: 'no-life-to-matrix',
      severity: 'error',
      comment: 'El ciclo de vida no depende del motor de la Matriz.',
      from: { path: '^apps/(web/components/life|web/app/fundacion|api/src/journey/life)/' },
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
