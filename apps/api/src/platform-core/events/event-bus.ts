import { EventEmitter } from 'node:events';

export const EVENT_BUS_PORT = Symbol('EVENT_BUS_PORT');

export interface DomainEvent<TPayload = Record<string, unknown>> {
  readonly type: string;
  readonly institutionId: string | null;
  readonly occurredAt: Date;
  readonly payload: TPayload;
}

export type DomainEventHandler<TPayload = Record<string, unknown>> = (
  event: DomainEvent<TPayload>,
) => Promise<void> | void;

export interface IEventBus {
  publish<TPayload = Record<string, unknown>>(event: DomainEvent<TPayload>): Promise<void>;
  subscribe<TPayload = Record<string, unknown>>(
    eventType: string,
    handler: DomainEventHandler<TPayload>,
  ): () => void;
}

export const DOMAIN_EVENTS = {
  PROJECT_PUBLISHED: 'project.published',
  GENERATION_FINISHED: 'generation.finished',
  USER_SUSPENDED: 'user.suspended',
  DEFAULTS_CHANGED: 'institution.defaults_changed',
  RESOURCE_ARCHIVED: 'resource.archived',
  AVAILABILITY_REQUEST_DECIDED: 'availability_request.decided',
} as const;

export class InProcessEventBus implements IEventBus {
  private readonly emitter = new EventEmitter();

  async publish<TPayload = Record<string, unknown>>(event: DomainEvent<TPayload>): Promise<void> {
    const listeners = this.emitter.listeners(event.type) as Array<DomainEventHandler<TPayload>>;
    for (const listener of listeners) {
      await listener(event);
    }
  }

  subscribe<TPayload = Record<string, unknown>>(
    eventType: string,
    handler: DomainEventHandler<TPayload>,
  ): () => void {
    this.emitter.on(eventType, handler as DomainEventHandler);
    return () => {
      this.emitter.off(eventType, handler as DomainEventHandler);
    };
  }
}
