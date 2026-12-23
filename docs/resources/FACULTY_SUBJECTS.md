# Faculty–Subject Qualification Architecture (Single Source of Truth)

## 1. Canonical Relationship Model
- **Single Source of Truth**: `FacultyResource.qualifiedSubjectIds` (stored on the faculty record, keyed per `institutionId`) is the canonical source of truth for which subjects a faculty member can teach.
- **Derived Reverse View**: `SubjectResource.eligibleFacultyIds` is **never** edited independently; it is derived/synchronized transactionally from `FacultyResource.qualifiedSubjectIds` on every faculty or subject qualification write (and via the `ResourceQualificationService` domain/application service) so both sides always agree.
- **Invariants**:
  1. Only active (`archivedAt === null`), same-institution subjects can be added to `qualifiedSubjectIds`.
  2. Duplicate subject IDs are deduplicated/rejected.
  3. Existing links to subjects that are later archived remain on the faculty record and are flagged (`archived: true`) in read models.
  4. **Qualified ≠ Assigned**: Qualification makes a faculty member eligible; actual section assignment happens only in Blueprint.
  5. Removing a qualification used in a draft project is allowed after impact confirmation (returns affected draft projects, sections, and periods; marks draft projects for review; never edits published timetables).
  6. A faculty member with zero qualified subjects can be saved, flagged with a warning (`"Cannot be auto-assigned until subjects are added"`).

## 2. Caching & Events
- Entity-per-key cache (`IResourceCache`) updates both the faculty entity and every affected subject entity in place with version bumps (`syncAfterWrite`).
- Every qualification change records an audit entry (`FACULTY_QUALIFICATIONS_UPDATED` / `FACULTY_CREATED` with `addedSubjectIds` and `removedSubjectIds`) and emits a domain event via `IEventBus`.
