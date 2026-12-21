import type { SocketEvent } from '@slotly/contracts';

export interface IRealtimeBroadcaster {
  emitToRoom(room: string, event: SocketEvent): Promise<void>;
  emitToUser(userId: string, event: SocketEvent): Promise<void>;
}
