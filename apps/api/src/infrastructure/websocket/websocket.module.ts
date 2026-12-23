import { Global, Module } from '@nestjs/common';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { SocketIoBroadcaster } from './realtime-broadcaster.adapter.js';

@Global()
@Module({
  providers: [{ provide: CORE_TOKENS.REALTIME_BROADCASTER, useClass: SocketIoBroadcaster }],
  exports: [CORE_TOKENS.REALTIME_BROADCASTER],
})
export class WebsocketModule {}
