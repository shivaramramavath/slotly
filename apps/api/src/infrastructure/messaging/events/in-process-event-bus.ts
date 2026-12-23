import { EventEmitter } from 'node:events';
import type {
  DomainEvent,
  DomainEventHandler,
  IEventBus,
} from '../../../shared/application/interfaces/event-bus.port.js';

export {
  DOMAIN_EVENTS,
  EVENT_BUS_PORT,
  type DomainEvent,
  type DomainEventHandler,
  type IEventBus,
} from '../../../shared/application/interfaces/event-bus.port.js';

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
