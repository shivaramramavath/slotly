import { Inject, Injectable } from '@nestjs/common';
import type { TimetableGridCell } from '@slotly/ops';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../../../infrastructure/cache/cache.module.js';
import type {
  IOccupancyIndex,
  OccupancyMoveCheck,
  OccupancyMoveResult,
} from '../../application/interfaces/timetables.ports.js';

const MOVE_LUA = `
local revKey = KEYS[1]
local facKey = KEYS[2]
local roomKey = KEYS[3]
local secKey = KEYS[4]

local expectedRev = ARGV[1]
local facField = ARGV[2]
local roomField = ARGV[3]
local secField = ARGV[4]
local oldFacField = ARGV[5]
local oldRoomField = ARGV[6]
local oldSecField = ARGV[7]
local secId = ARGV[8]

local curRev = redis.call('GET', revKey)
if not curRev then
  return {0, 'NOT_SEEDED', ''}
end
if tostring(curRev) ~= tostring(expectedRev) then
  return {0, 'STALE_REV', tostring(curRev)}
end

local facHolder = redis.call('HGET', facKey, facField)
if facHolder and facHolder ~= secId then
  return {0, 'FACULTY_CONFLICT', facHolder}
end

local roomHolder = redis.call('HGET', roomKey, roomField)
if roomHolder and roomHolder ~= secId then
  return {0, 'ROOM_CONFLICT', roomHolder}
end

local secHolder = redis.call('HGET', secKey, secField)
if secHolder then
  return {0, 'SECTION_CONFLICT', secHolder}
end

redis.call('HDEL', facKey, oldFacField)
redis.call('HDEL', roomKey, oldRoomField)
redis.call('HDEL', secKey, oldSecField)

redis.call('HSET', facKey, facField, secId)
redis.call('HSET', roomKey, roomField, secId)
redis.call('HSET', secKey, secField, '1')

local nextRev = redis.call('INCR', revKey)
return {1, 'OK', tostring(nextRev)}
`;

@Injectable()
export class RedisLuaOccupancyIndex implements IOccupancyIndex {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private keys(draftId: string) {
    return {
      rev: `occ:{${draftId}}:rev`,
      fac: `occ:{${draftId}}:fac`,
      room: `occ:{${draftId}}:room`,
      sec: `occ:{${draftId}}:sec`,
    };
  }

  async seedFromGrid(
    draftId: string,
    rev: number,
    cells: readonly TimetableGridCell[],
  ): Promise<void> {
    const k = this.keys(draftId);
    const pipeline = this.redis.pipeline();
    pipeline.del(k.rev, k.fac, k.room, k.sec);
    pipeline.set(k.rev, String(rev ?? 0), 'EX', 7200);
    for (const c of cells) {
      const slot = `${c.day}::${c.period}`;
      pipeline.hset(k.fac, `${c.facultyId}::${slot}`, c.sectionId);
      pipeline.hset(k.room, `${c.roomId}::${slot}`, c.sectionId);
      pipeline.hset(k.sec, `${c.sectionId}::${slot}`, '1');
    }
    pipeline.expire(k.fac, 7200);
    pipeline.expire(k.room, 7200);
    pipeline.expire(k.sec, 7200);
    await pipeline.exec();
  }

  async atomicMoveCheckAndCommit(
    draftId: string,
    expectedRev: number,
    move: OccupancyMoveCheck,
  ): Promise<OccupancyMoveResult> {
    const k = this.keys(draftId);
    const res = (await this.redis.eval(
      MOVE_LUA,
      4,
      k.rev,
      k.fac,
      k.room,
      k.sec,
      String(expectedRev),
      `${move.facultyId}::${move.toSlot}`,
      `${move.roomId}::${move.toSlot}`,
      `${move.sectionId}::${move.toSlot}`,
      `${move.facultyId}::${move.fromSlot}`,
      `${move.roomId}::${move.fromSlot}`,
      `${move.sectionId}::${move.fromSlot}`,
      move.sectionId,
    )) as [number, string, string];

    if (res[0] === 1) {
      return { ok: true, nextRev: Number(res[2]) };
    }
    return {
      ok: false,
      code: res[1] as Exclude<OccupancyMoveResult, { ok: true }>['code'],
      holder: res[2] || undefined,
    };
  }

  async clearDraft(draftId: string): Promise<void> {
    const k = this.keys(draftId);
    await this.redis.del(k.rev, k.fac, k.room, k.sec);
  }
}
