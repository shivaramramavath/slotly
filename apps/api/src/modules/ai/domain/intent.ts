export type AiIntent = 'greeting' | 'question' | 'plan';

const GREETING_RE =
  /^(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening)|thanks?|thank\s+you|help|what\s+can\s+you\s+do)[!.\s?]*$/i;

const ACTION_VERB_RE =
  /\b(add|create|make|assign|allocate|auto-assign|remove|delete|drop|rename|set|update|change|import|apply|split|merge|increase|decrease)\b/i;

const QUESTION_RE =
  /^(what|why|how|which|who|when|where|can\s+you\s+explain|explain|summari[sz]e|list|show|check|tell\s+me)\b|\?$/i;

export function classifyAiIntent(prompt: string): AiIntent {
  const trimmed = prompt.trim();
  if (GREETING_RE.test(trimmed)) return 'greeting';
  if (QUESTION_RE.test(trimmed) && !ACTION_VERB_RE.test(trimmed)) return 'question';
  if (!ACTION_VERB_RE.test(trimmed) && trimmed.split(/\s+/).length <= 4) return 'question';
  return 'plan';
}

const PROHIBITED_ROOM_ASSIGN_RE =
  /\b(assign|allocate|set|link|bind|map)\b.*\b(rooms?|labs?|halls?|classrooms?)\b.*\b(to|for)\b.*\b(subjects?|courses?|semesters?|sem\b|departments?|programs?|years?|institution|dbms|os|cs[-\s]?\d+|it[-\s]?\d+)\b/i;

export function isSubjectRoomAssignmentRequest(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (/\b(section|sec\b|batch)\b/i.test(trimmed)) return false;
  return PROHIBITED_ROOM_ASSIGN_RE.test(trimmed);
}

const INSTITUTION_RESOURCE_RE =
  /\b(add|assign|allocate|remove|link|map)\b.*\b(to|for|from|on)\b.*\binstitution\b/i;

export function isInstitutionResourceRequest(prompt: string): boolean {
  return INSTITUTION_RESOURCE_RE.test(prompt.trim());
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\d{5}[\s.-]?\d{5})/g;

export function stripPiiFromText(text: string): string {
  return text.replace(EMAIL_RE, '[redacted-email]').replace(PHONE_RE, '[redacted-phone]');
}

export interface ParsedAttachmentResult {
  filename: string;
  detectedKind: 'subjects' | 'faculty' | 'rooms' | 'unknown';
  headers: string[];
  rows: Record<string, string>[];
  warnings: string[];
  totalRows: number;
}

export function parseStructuredAttachment(
  filename: string,
  rawContent: string,
  maxRows = 100,
): ParsedAttachmentResult {
  const sanitized = stripPiiFromText(rawContent).replace(/\r\n/g, '\n').trim();
  const warnings: string[] = [];

  if (!sanitized) {
    return {
      filename,
      detectedKind: 'unknown',
      headers: [],
      rows: [],
      warnings: ['File is empty.'],
      totalRows: 0,
    };
  }

  const lines = sanitized.split('\n').filter((l) => l.trim().length > 0);
  const sep = lines[0]?.includes('\t') ? '\t' : ',';
  const headers = (lines[0] ?? '')
    .split(sep)
    .map((h) => h.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);

  const lowerHeaders = headers.map((h) => h.toLowerCase());
  let detectedKind: ParsedAttachmentResult['detectedKind'] = 'unknown';
  if (lowerHeaders.some((h) => h.includes('code') || h.includes('period'))) {
    detectedKind = 'subjects';
  } else if (lowerHeaders.some((h) => h.includes('capacity') || h.includes('room'))) {
    detectedKind = 'rooms';
  } else if (lowerHeaders.some((h) => h.includes('faculty') || h.includes('department'))) {
    detectedKind = 'faculty';
  }

  const dataLines = lines.slice(1);
  if (dataLines.length > maxRows) {
    warnings.push(`Showing first ${maxRows} of ${dataLines.length} rows.`);
  }

  const rows = dataLines.slice(0, maxRows).map((line) => {
    const cells = line.split(sep).map((c) => c.trim().replace(/^["']|["']$/g, ''));
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cells[idx] ?? '';
    });
    return record;
  });

  if (headers.length <= 1) {
    warnings.push('No tabular columns detected; treating as plain text notes.');
  }

  return {
    filename,
    detectedKind,
    headers,
    rows,
    warnings,
    totalRows: dataLines.length,
  };
}
