# Faculty–Subject Qualification: Current State

## 1. Storage Today (Split & Unsynced)
- `FacultyResource` (`apps/api/src/modules/resources/domain/entities.ts`): stores `qualifiedSubjectIds: string[]`.
- `SubjectResource` (`apps/api/src/modules/resources/domain/entities.ts`): stores `eligibleFacultyIds: string[]`.
- **Gap**: `ResourceService.createFaculty`, `updateFaculty`, `createSubject`, and `updateSubject` write only to their own collection's array without synchronizing the other side. The two sides can disagree.

## 2. Eligibility Consumers
- **Blueprint Auto-Assign** (`apps/api/src/modules/blueprint/domain/auto-assign.service.ts`): filters `snapshot.faculty` by `f.qualifiedSubjectIds.includes(sub.subjectId)` and `!f.archived`.
- **Validation** (`@slotly/validation`): checks `faculty.qualifiedSubjectIds` for `HARD_FACULTY_QUALIFIED`.
- **Solver** (`@slotly/solver`): schedules only assignments already validated by `@slotly/validation`.

## 3. UI & Contract Gaps
- `packages/contracts/src/phase3.ts`: `CreateFacultySchema` already includes `qualifiedSubjectIds`, `phone`, `facultyRoom`, `workload.maxConsecutive`, `unavailableCells`, `loginUserId`.
- `apps/web/src/features/resources/components/new-resource-view.tsx`:
  - Only captures `facultyId`, `name`, `email`, `department` (prefilled `'CSE'`), `designation` (prefilled `'Associate Professor'`), `minPeriods`, `maxPeriods`.
  - No subject picker, no phone, no faculty room, no `maxConsecutive`, no availability matrix, no login invitation toggle, no "Save and add another".
  - Uses yellow primary button styling for the `faculty / subject / room` switcher.
  - Contains mojibake: `"20 periods â‰ˆ 17 hours at 50 min"`.
- `apps/web/src/features/resources/components/resource-detail-view.tsx`:
  - Edit mode does not display or edit `qualifiedSubjectIds` or warn about draft impact.
