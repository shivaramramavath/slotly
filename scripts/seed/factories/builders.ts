export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SubjectBuilder {
  private code = 'SUB-101';
  private name = 'Subject';
  private department = 'General';
  private periodsPerWeek = 4;

  withCode(code: string) {
    this.code = code;
    return this;
  }
  withName(name: string) {
    this.name = name;
    return this;
  }
  withDepartment(department: string) {
    this.department = department;
    return this;
  }
  withPeriodsPerWeek(periodsPerWeek: number) {
    this.periodsPerWeek = periodsPerWeek;
    return this;
  }
  build() {
    return {
      code: this.code,
      name: this.name,
      department: this.department,
      type: 'THEORY' as const,
      periodsPerWeek: this.periodsPerWeek,
      sessionsPerWeek: this.periodsPerWeek,
      consecutivePeriods: 1,
      requiredRoomType: 'CLASSROOM' as const,
      requiredEquipment: [],
    };
  }
}

export class FacultyBuilder {
  private facultyId = 'FAC-001';
  private name = 'Faculty Member';
  private email = 'faculty@institution.edu';
  private department = 'General';
  private qualifiedSubjectIds: string[] = [];

  withFacultyId(facultyId: string) {
    this.facultyId = facultyId;
    return this;
  }
  withName(name: string) {
    this.name = name;
    return this;
  }
  withEmail(email: string) {
    this.email = email;
    return this;
  }
  withDepartment(department: string) {
    this.department = department;
    return this;
  }
  withQualifiedSubjectIds(ids: string[]) {
    this.qualifiedSubjectIds = ids;
    return this;
  }
  build() {
    return {
      facultyId: this.facultyId,
      name: this.name,
      email: this.email,
      department: this.department,
      designation: 'Faculty',
      qualifiedSubjectIds: this.qualifiedSubjectIds,
      workload: { minPeriods: 8, maxPeriods: 20 },
    };
  }
}

export class RoomBuilder {
  private name = 'Room 101';
  private number = '101';
  private building = 'Main Block';
  private capacity = 60;
  private ownerDepartment = 'General';

  withName(name: string) {
    this.name = name;
    return this;
  }
  withNumber(number: string) {
    this.number = number;
    return this;
  }
  withCapacity(capacity: number) {
    this.capacity = capacity;
    return this;
  }
  withOwnerDepartment(dept: string) {
    this.ownerDepartment = dept;
    return this;
  }
  build() {
    return {
      name: this.name,
      number: this.number,
      building: this.building,
      floor: '1',
      type: 'CLASSROOM' as const,
      capacity: this.capacity,
      ownerDepartment: this.ownerDepartment,
      equipment: [],
    };
  }
}
