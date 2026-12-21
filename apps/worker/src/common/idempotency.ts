export const jobIds = {
  generation: (runId: string) => `generation_${runId}`,
  email: (emailLogId: string) => `email_${emailLogId}`,
  outbox: (eventId: string) => `outbox_${eventId}`,
  importJob: (importId: string) => `import_${importId}`,
  exportJob: (exportId: string) => `export_${exportId}`,
  publish: (projectId: string, versionId: string) => `publish_${projectId}_${versionId}`,
  rollup: (institutionId: string, dateKey: string) => `rollup_${institutionId}_${dateKey}`,
};
