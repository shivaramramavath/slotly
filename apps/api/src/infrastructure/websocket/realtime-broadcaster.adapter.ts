import type { SocketEvent } from '@slotly/contracts';
import type { Server } from 'socket.io';
import type { IRealtimeBroadcaster } from '../../shared/application/interfaces/realtime-broadcaster.port.js';

export interface RecordedBroadcast {
  target: string;
  event: SocketEvent;
}

export class RecordingBroadcaster implements IRealtimeBroadcaster {
  public readonly events: RecordedBroadcast[] = [];

  async emitToRoom(room: string, event: SocketEvent): Promise<void> {
    this.events.push({ target: `room:${room}`, event });
  }

  async emitToUser(userId: string, event: SocketEvent): Promise<void> {
    this.events.push({ target: `user:${userId}`, event });
  }
}

export class SocketIoBroadcaster implements IRealtimeBroadcaster {
  private io: Server | null = null;

  attachServer(io: Server): void {
    this.io = io;
  }

  async emitToRoom(room: string, event: SocketEvent): Promise<void> {
    if (!this.io) return;
    this.io.to(room).emit(event.type, event);
  }

  async emitToUser(userId: string, event: SocketEvent): Promise<void> {
    if (!this.io) return;
    this.io.to(`user:${userId}`).emit(event.type, event);
  }
}
