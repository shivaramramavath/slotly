import { describe, expect, it } from 'vitest';
import {
  classifyAiIntent,
  isInstitutionResourceRequest,
  isSubjectRoomAssignmentRequest,
  parseStructuredAttachment,
  stripPiiFromText,
} from '../../../../src/modules/ai/domain/intent.js';

describe('AI intent classification and attachment safety', () => {
  it('classifies greetings, questions, and planning prompts accurately', () => {
    expect(classifyAiIntent('hi')).toBe('greeting');
    expect(classifyAiIntent('Hello!')).toBe('greeting');
    expect(classifyAiIntent('thanks')).toBe('greeting');
    expect(classifyAiIntent('What is missing in this blueprint?')).toBe('question');
    expect(classifyAiIntent('Explain the blocking errors')).toBe('question');
    expect(classifyAiIntent('Add 2 sections (Sec A, Sec B)')).toBe('plan');
    expect(classifyAiIntent('Assign qualified faculty to subjects')).toBe('plan');
  });

  it('strips personal emails and phone numbers from text', () => {
    const out = stripPiiFromText('Contact priya@aditya.edu or +91 98765-43210 for details.');
    expect(out).not.toContain('priya@aditya.edu');
    expect(out).not.toContain('98765-43210');
    expect(out).toContain('[redacted-email]');
    expect(out).toContain('[redacted-phone]');
  });

  it('parses CSV attachments into structured rows and redacts PII', () => {
    const csv = 'code,name,periodsPerWeek,email\nCS101,Algorithms,4,prof@aditya.edu\nCS102,OS,3,rao@aditya.edu';
    const parsed = parseStructuredAttachment('subjects.csv', csv);
    expect(parsed.detectedKind).toBe('subjects');
    expect(parsed.totalRows).toBe(2);
    expect(parsed.rows[0]?.code).toBe('CS101');
    expect(parsed.rows[0]?.email).toBe('[redacted-email]');
  });

  it('rejects subject and semester room assignment prompts while allowing Section and Batch room prompts', () => {
    expect(isSubjectRoomAssignmentRequest('Assign Room 201 to DBMS subject')).toBe(true);
    expect(isSubjectRoomAssignmentRequest('Assign rooms to subjects')).toBe(true);
    expect(isSubjectRoomAssignmentRequest('Assign Room 201 and Room 202 to Semester 2')).toBe(true);
    expect(isSubjectRoomAssignmentRequest('Assign Room 201 and 202 to Section 1')).toBe(false);
    expect(isSubjectRoomAssignmentRequest('Assign Room 301 to Batch 1')).toBe(false);
    expect(isInstitutionResourceRequest('Add Room 201 to Institution')).toBe(true);
    expect(isInstitutionResourceRequest('Assign Dr. Rao to Institution')).toBe(true);
    expect(isInstitutionResourceRequest('Add Room 201 to CSE Department')).toBe(false);
  });
});
