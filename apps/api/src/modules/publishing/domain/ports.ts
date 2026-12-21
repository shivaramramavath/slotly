export const PUBLISHING_TOKENS = {
  TX_STORE: Symbol('PUBLISHING_TX_STORE'),
  EDITOR_CLOSER: Symbol('PUBLISHING_EDITOR_CLOSER'),
  LIVE_NOTIFIER: Symbol('PUBLISHING_LIVE_NOTIFIER'),
} as const;

export interface IPublishTransactionStore {
  commitPublish(params: {
    institutionId: string;
    projectId: string;
    versionId: string;
    prevPublishedId: string | null;
    actorId: string;
    actorName: string;
    now: Date;
  }): Promise<void>;
}

export interface IEditorCloseNotifier {
  emitClosed(draftId: string, reason: 'published' | 'archived'): void;
}

export interface ILivePublishNotifier {
  emitPublished(institutionId: string, projectId: string, version: number): void;
}
