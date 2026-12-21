import { FacultyBuilder, RoomBuilder, SubjectBuilder } from '../factories/builders.js';
import type { SeedProfile } from './college.profile.js';

export const schoolProfile: SeedProfile = {
  key: 'school',
  defaultInstitutionName: 'Aditya School',
  institutionType: 'School',
  designerName: 'Suresh B.',
  designerEmail: 'suresh@adityaschool.edu',
  department: 'Science',
  subjects: [
    new SubjectBuilder().withCode('SCI-10').withName('Physics').withDepartment('Science').withPeriodsPerWeek(5).build(),
    new SubjectBuilder().withCode('MAT-10').withName('Mathematics').withDepartment('Science').withPeriodsPerWeek(6).build(),
  ],
  rooms: [
    new RoomBuilder().withName('Classroom 10A').withNumber('10A').withCapacity(40).withOwnerDepartment('Science').build(),
  ],
  buildFaculty(subjectIds) {
    return [
      new FacultyBuilder()
        .withFacultyId('FAC-2001')
        .withName('Karthik N.')
        .withEmail('karthik@adityaschool.edu')
        .withDepartment('Science')
        .withQualifiedSubjectIds(subjectIds)
        .build(),
    ];
  },
};
