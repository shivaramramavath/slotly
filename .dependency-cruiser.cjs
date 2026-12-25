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
    {
      name: 'domain-no-framework-imports',
      severity: 'error',
      comment: 'Domain layer must remain framework-agnostic (no @nestjs/*).',
      from: {
        path: '^apps/api/src/modules/[^/]+/domain/',
      },
      to: {
        path: 'node_modules/@nestjs/',
      },
    },
    {
      name: 'modules-only-via-public-index',
      severity: 'error',
      comment: 'Feature modules must import other modules only via their index.ts public API.',
      from: {
        path: '^apps/api/src/modules/([^/]+)/',
      },
      to: {
        path: '^apps/api/src/modules/(?!$1/)[^/]+/.+',
        pathNot: '^apps/api/src/modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'shared-no-feature-imports',
      severity: 'error',
      comment: 'Shared layer must not import feature modules.',
      from: {
        path: '^apps/api/src/shared/',
      },
      to: {
        path: '^apps/api/src/modules/',
      },
    },
    {
      name: 'infrastructure-no-feature-imports',
      severity: 'error',
      comment: 'Infrastructure layer must not import feature modules.',
      from: {
        path: '^apps/api/src/infrastructure/',
      },
      to: {
        path: '^apps/api/src/modules/',
      },
    },
    {
      name: 'no-circular-dependencies',
      severity: 'warn',
      comment: 'No circular dependencies in API source.',
      from: {
        path: '^apps/api/src/',
      },
      to: {
        circular: true,
      },
    },
    {
      name: 'web-features-only-via-index',
      severity: 'warn',
      comment: 'Web features must import other features only via index.ts.',
      from: {
        path: '^apps/web/src/features/([^/]+)/',
      },
      to: {
        path: '^apps/web/src/features/(?!$1/)[^/]+/.+',
        pathNot: '^apps/web/src/features/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'web-shared-no-feature-imports',
      severity: 'warn',
      comment: 'Web shared layer must not import feature modules.',
      from: {
        path: '^apps/web/src/shared/',
      },
      to: {
        path: '^apps/web/src/features/',
      },
    },
    {
      name: 'web-app-no-deep-feature-imports',
      severity: 'warn',
      comment: 'App Router pages/layouts must import features via index.ts.',
      from: {
        path: '^apps/web/src/app/',
      },
      to: {
        path: '^apps/web/src/features/[^/]+/.+',
        pathNot: '^apps/web/src/features/[^/]+/index\\.ts$',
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
