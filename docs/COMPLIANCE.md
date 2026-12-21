# Slotly Compliance & Data Protection Notes

> **Status**: Draft for legal review.

## 1. India Digital Personal Data Protection (DPDP) Act Considerations
- **Purpose Limitation & Data Minimisation**: Slotly collects only institutional academic scheduling data (faculty names, institutional emails, subject qualifications, room capacities, and section enrollments). Student timetable access uses section membership rather than storing sensitive personal profiles where unnecessary.
- **Data Principal Rights**:
  - **Export**: Designers can export institutional data via `GET /compliance/export`.
  - **Erasure / Anonymisation**: Designers can anonymise student user records via `POST /compliance/students/:userId/anonymise`, replacing PII (`email`, `fullName`) with anonymised placeholders while preserving audit integrity.
- **Consent for Minors (Schools)**:
  - For K-12 / school institutions where students are under 18, verifiable parental/guardian consent must be obtained by the institution prior to inviting student accounts.
  - Recommended consent notice: *"By activating a student account, the institution confirms that verifiable parent or guardian consent has been obtained in accordance with the Digital Personal Data Protection Act."*

## 2. Support Access & Tenant Isolation
- Super Admins operate strictly at platform scope and **cannot** access timetable content or academic records unless an institution Designer explicitly issues a time-boxed, revocable, and audited `SupportAccessGrant`.
- All Super Admin support-access reads and institution lifecycle actions (`SUSPEND`, `REACTIVATE`, `DEACTIVATE`) are recorded in the platform audit log.

## 3. Institution Time Zone
- Institution `timezone` (default `Asia/Kolkata`) is stored on `InstitutionStructure` and used for "NOW" indicators, timestamps, and daily digest scheduling.
