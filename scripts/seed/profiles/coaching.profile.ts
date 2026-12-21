import { FacultyBuilder, RoomBuilder, SubjectBuilder } from '../factories/builders.js';
import type { SeedProfile } from './college.profile.js';

export const coachingProfile: SeedProfile = {
  key: 'coaching',
  defaultInstitutionName: 'Apex Coaching Centre',
  institutionType: 'Coaching Centre',
  designerName: 'Coordinator',
  designerEmail: 'coord@apexcoaching.edu',
  department: 'Batch A',
  subjects: [
    new SubjectBuilder().withCode('PHY-ADV').withName('Mechanics').withDepartment('Batch A').withPeriodsPerWeek(6).build(),
    new SubjectBuilder().withCode('CHE-ADV').withName('Organic Chemistry').withDepartment('Batch A').withPeriodsPerWeek(5).build(),
  ],
  rooms: [
    new RoomBuilder().withName('Hall Alpha').withNumber('H-1').withCapacity(80).withOwnerDepartment('Batch A').build(),
  ],
  buildFaculty(subjectIds) {
    return [
      new FacultyBuilder()
        .withFacultyId('FAC-3001')
        .withName('A. Verma')
        .withEmail('verma@apexcoaching.edu')
        .withDepartment('Batch A')
        .withQualifiedSubjectIds(subjectIds)
        .build(),
    ];
  },
};
