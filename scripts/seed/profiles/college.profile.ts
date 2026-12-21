import { FacultyBuilder, RoomBuilder, SubjectBuilder } from '../factories/builders.js';

export interface SeedProfile {
  readonly key: 'college' | 'school' | 'coaching';
  readonly defaultInstitutionName: string;
  readonly institutionType: 'College' | 'School' | 'Coaching Centre';
  readonly designerName: string;
  readonly designerEmail: string;
  readonly department: string;
  readonly subjects: ReturnType<SubjectBuilder['build']>[];
  readonly rooms: ReturnType<RoomBuilder['build']>[];
  buildFaculty(subjectIds: string[]): ReturnType<FacultyBuilder['build']>[];
}

export const collegeProfile: SeedProfile = {
  key: 'college',
  defaultInstitutionName: 'Aditya Institute',
  institutionType: 'College',
  designerName: 'Priya R.',
  designerEmail: 'priya@aditya.edu',
  department: 'CSE',
  subjects: [
    new SubjectBuilder().withCode('CS-301').withName('Algorithms').withDepartment('CSE').withPeriodsPerWeek(4).build(),
    new SubjectBuilder().withCode('CS-302').withName('Database Systems').withDepartment('CSE').withPeriodsPerWeek(4).build(),
    new SubjectBuilder().withCode('CS-303').withName('Operating Systems').withDepartment('CSE').withPeriodsPerWeek(3).build(),
  ],
  rooms: [
    new RoomBuilder().withName('Room 101').withNumber('101').withCapacity(64).withOwnerDepartment('CSE').build(),
    new RoomBuilder().withName('Room 102').withNumber('102').withCapacity(64).withOwnerDepartment('CSE').build(),
  ],
  buildFaculty(subjectIds) {
    return [
      new FacultyBuilder()
        .withFacultyId('FAC-0112')
        .withName('Dr. Anand Rao')
        .withEmail('rao@aditya.edu')
        .withDepartment('CSE')
        .withQualifiedSubjectIds(subjectIds)
        .build(),
      new FacultyBuilder()
        .withFacultyId('FAC-0113')
        .withName('Meena S.')
        .withEmail('meena@aditya.edu')
        .withDepartment('CSE')
        .withQualifiedSubjectIds(subjectIds)
        .build(),
    ];
  },
};
