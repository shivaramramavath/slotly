export { PUBLISHING_TOKENS } from '../../publishing.tokens.js';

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
