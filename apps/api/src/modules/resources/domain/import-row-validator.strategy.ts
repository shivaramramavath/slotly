import type { ImportRowStatus, ResourceKind } from '@slotly/contracts';

export interface RowValidationContext {
  readonly seenFacIds: Set<string>;
  readonly seenSubCodes: Set<string>;
  readonly archivedSubCodes?: Set<string>;
  readonly seenRooms: Set<string>;
}

export interface RowValidationResult {
  status: ImportRowStatus;
  messages: string[];
}

export interface RowValidator {
  validate(raw: Record<string, string>, ctx: RowValidationContext): RowValidationResult;
}

class FacultyRowValidator implements RowValidator {
  validate(raw: Record<string, string>, ctx: RowValidationContext): RowValidationResult {
    const facId = (raw['Faculty ID'] ?? raw['facultyId'] ?? '').trim();
    const name = (raw['Name'] ?? raw['name'] ?? '').trim();
    const email = (raw['Email'] ?? raw['email'] ?? '').trim();
    const dept = (raw['Department'] ?? raw['department'] ?? '').trim();
    const qualRaw = (raw['Qualified subjects'] ?? raw['qualifiedSubjects'] ?? '').trim();

    if (!facId || !name) {
      return { status: 'error', messages: ['Missing Faculty ID or Name'] };
    }
    if (!dept) {
      return { status: 'error', messages: ['Missing Department'] };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { status: 'error', messages: ['Invalid email address'] };
    }
    if (ctx.seenFacIds.has(facId.toLowerCase())) {
      return { status: 'duplicate', messages: [`Duplicate Faculty ID ${facId}`] };
    }

    ctx.seenFacIds.add(facId.toLowerCase());
    if (qualRaw) {
      const codes = qualRaw
        .split(/[;|]/)
        .map((c) => c.trim())
        .filter(Boolean);
      const archived = codes.filter((c) => ctx.archivedSubCodes?.has(c.toLowerCase()));
      if (archived.length > 0) {
        return {
          status: 'error',
          messages: [`Archived subject code(s) cannot be added: ${archived.join(', ')}`],
        };
      }
      const unknown = codes.filter((c) => !ctx.seenSubCodes.has(c.toLowerCase()));
      if (unknown.length > 0) {
        return {
          status: 'warning',
          messages: [`Unknown subject code(s): ${unknown.join(', ')}`],
        };
      }
    }
    return { status: 'ready', messages: [] };
  }
}

class SubjectRowValidator implements RowValidator {
  validate(raw: Record<string, string>, ctx: RowValidationContext): RowValidationResult {
    const code = (raw['Code'] ?? raw['code'] ?? '').trim();
    const name = (raw['Name'] ?? raw['name'] ?? '').trim();
    const dept = (raw['Department'] ?? raw['department'] ?? '').trim();
    if (!code || !name || !dept) {
      return { status: 'error', messages: ['Missing Code, Name, or Department'] };
    }
    if (ctx.seenSubCodes.has(code.toLowerCase())) {
      return { status: 'duplicate', messages: [`Duplicate Subject code ${code}`] };
    }
    ctx.seenSubCodes.add(code.toLowerCase());
    return { status: 'ready', messages: [] };
  }
}

class RoomRowValidator implements RowValidator {
  validate(raw: Record<string, string>, ctx: RowValidationContext): RowValidationResult {
    const name = (raw['Name'] ?? raw['name'] ?? '').trim();
    const building = (raw['Building'] ?? raw['building'] ?? 'Main').trim();
    const number = (raw['Number'] ?? raw['number'] ?? '').trim();
    if (!name || !number) {
      return { status: 'error', messages: ['Missing Room Name or Number'] };
    }
    const key = `${building.toLowerCase()}::${number.toLowerCase()}`;
    if (ctx.seenRooms.has(key)) {
      return { status: 'duplicate', messages: [`Duplicate room ${building} ${number}`] };
    }
    ctx.seenRooms.add(key);
    return { status: 'ready', messages: [] };
  }
}

export const ROW_VALIDATOR_REGISTRY: Record<ResourceKind, RowValidator> = {
  faculty: new FacultyRowValidator(),
  subject: new SubjectRowValidator(),
  room: new RoomRowValidator(),
};
