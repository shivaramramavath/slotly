/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-infra-pkgs-in-domain-or-application',
      severity: 'error',
      comment:
        'Domain and application layers must depend only on ports/interfaces, never infrastructure packages.',
      from: {
        path: '^(apps/api|apps/worker)/src/.+/(domain|application)/',
      },
      to: {
        path: 'node_modules/(mongoose|mongodb|ioredis|bullmq|socket\\.io|@getbrevo|langchain|@langchain|groq)',
      },
    },
    {
      name: 'no-infrastructure-import-in-domain',
      severity: 'error',
      comment: 'Domain layer must not import infrastructure or presentation.',
      from: {
        path: '^(apps/api|apps/worker)/src/.+/domain/',
      },
      to: {
        path: '^(apps/api|apps/worker)/src/.+/(infrastructure|presentation)/',
      },
    },
    {
      name: 'no-infrastructure-import-in-application',
      severity: 'error',
      comment: 'Application layer must not import infrastructure or presentation.',
      from: {
        path: '^(apps/api|apps/worker)/src/.+/application/',
      },
      to: {
        path: '^(apps/api|apps/worker)/src/.+/(infrastructure|presentation)/',
      },
    },
    {
      name: 'web-shared-cannot-import-features',
      severity: 'error',
      comment: 'Web shared layer must not depend on feature slices.',
      from: {
        path: '^apps/web/src/shared/',
      },
      to: {
        path: '^apps/web/src/features/',
      },
    },
    {
      name: 'web-cannot-import-api-or-worker',
      severity: 'error',
      comment: 'Web app must never import API or Worker source.',
      from: {
        path: '^apps/web/src/',
      },
      to: {
        path: '^(apps/api|apps/worker)/src/',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.base.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'default'],
    },
  },
};
