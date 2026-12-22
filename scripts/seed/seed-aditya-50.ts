/* eslint-disable no-console */
const BASE = process.env.API_URL ?? 'http://localhost:3001';
const EMAIL = 'priya@aditya.edu';
const PASSWORD = 'SlotlyDemo!2026';

const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'IT', 'AI&DS'] as const;
const BUILDINGS = ['Main Block', 'Tech Park', 'Science Block', 'Innovation Wing'] as const;

const SUBJECT_TITLES = [
  'Data Structures',
  'Operating Systems',
  'Database Systems',
  'Computer Networks',
  'Algorithms',
  'Software Engineering',
  'Compiler Design',
  'Machine Learning',
  'Discrete Mathematics',
  'Digital Logic',
  'Computer Architecture',
  'Artificial Intelligence',
  'Cloud Computing',
  'Cyber Security',
  'Web Technologies',
  'Mobile App Dev',
  'Embedded Systems',
  'Signal Processing',
  'Control Systems',
  'Microprocessors',
  'Power Electronics',
  'Thermodynamics',
  'Fluid Mechanics',
  'Engineering Mechanics',
  'Linear Algebra',
];

async function login(): Promise<{ cookie: string; csrf: string }> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${await res.text()}`);
  }
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  const csrfPair = cookies.find((c) => c.startsWith('slotly_csrf='));
  const csrf = csrfPair ? decodeURIComponent(csrfPair.split('=')[1]!.split(';')[0]!) : '';
  return { cookie, csrf };
}

async function api<T>(
  session: { cookie: string; csrf: string },
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    cookie: session.cookie,
  };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = session.csrf;
    headers['Idempotency-Key'] = `seed-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

async function main() {
  const session = await login();
  console.log(`[seed] Logged in as ${EMAIL}`);

  // 1. Seed up to 50 subjects
  const existingSubjects = await api<
    Array<{
      _id: string;
      code: string;
      name: string;
      department: string;
      periodsPerWeek: number;
      consecutivePeriods: number;
      requiredRoomType: string;
      requiredEquipment: string[];
    }>
  >(session, '/resources/subject');
  const subjectByDept = new Map<string, typeof existingSubjects>();
  const allSubjectIds: string[] = [];
  const allSubjects = [...existingSubjects];
  for (const s of existingSubjects) {
    allSubjectIds.push(s._id);
    const list = subjectByDept.get(s.department) ?? [];
    list.push(s);
    subjectByDept.set(s.department, list);
  }

  let subjectsCreated = 0;
  for (let i = 1; i <= 50; i += 1) {
    if (allSubjectIds.length >= 50) break;
    const dept = DEPARTMENTS[(i - 1) % DEPARTMENTS.length]!;
    const code = `${dept.replace('&', '')}-${300 + i}`;
    if (existingSubjects.some((s) => s.code === code)) continue;
    const isLab = i % 4 === 0;
    const created = await api<(typeof existingSubjects)[number]>(
      session,
      '/resources/subject',
      'POST',
      {
        name: `${SUBJECT_TITLES[(i - 1) % SUBJECT_TITLES.length]} ${Math.ceil(i / 25) > 1 ? 'II' : 'I'}`.trim(),
        code,
        department: dept,
        programScope: 'B.Tech',
        yearOfStudy: `${((i - 1) % 4) + 1}`,
        semester: `${((i - 1) % 8) + 1}`,
        type: isLab ? 'laboratory' : i % 5 === 0 ? 'tutorial' : 'theory',
        periodsPerWeek: isLab ? 2 : 3,
        consecutivePeriods: isLab ? 2 : 1,
        sessionsPerWeek: isLab ? 1 : 3,
        requiredRoomType: isLab ? 'computer_lab' : 'classroom',
        requiredEquipment: isLab ? ['Computers', 'Projector'] : ['Projector'],
        minCapacity: isLab ? 30 : 60,
        eligibleFacultyIds: [],
      },
    );
    subjectsCreated += 1;
    allSubjectIds.push(created._id);
    allSubjects.push(created);
    const list = subjectByDept.get(dept) ?? [];
    list.push(created);
    subjectByDept.set(dept, list);
  }
  console.log(`[seed] Subjects: created ${subjectsCreated}, total ${allSubjectIds.length}`);

  // 2. Seed up to 50 faculty
  const existingFaculty = await api<Array<{ _id: string; facultyId: string }>>(
    session,
    '/resources/faculty',
  );
  const existingFacIds = new Set(existingFaculty.map((f) => f.facultyId));
  let totalFaculty = existingFaculty.length;
  let facultyCreated = 0;

  const firstNames = ['Ananya', 'Rohan', 'Kavitha', 'Vikram', 'Sneha', 'Arjun', 'Divya', 'Nikhil', 'Pooja', 'Sandeep'];
  const lastNames = ['Sharma', 'Reddy', 'Nair', 'Patel', 'Kulkarni', 'Verma', 'Iyer', 'Gupta', 'Menon', 'Joshi'];
  const designations = ['Professor', 'Associate Professor', 'Assistant Professor'];

  for (let i = 1; i <= 50; i += 1) {
    if (totalFaculty >= 50) break;
    const facCode = `FAC-${String(200 + i).padStart(4, '0')}`;
    if (existingFacIds.has(facCode)) continue;
    const dept = DEPARTMENTS[(i - 1) % DEPARTMENTS.length]!;
    const deptSubs = (subjectByDept.get(dept) ?? allSubjects).map((s) => s._id);
    const qualified = [
      deptSubs[(i - 1) % deptSubs.length],
      deptSubs[i % deptSubs.length],
    ].filter((x): x is string => Boolean(x));

    await api(session, '/resources/faculty', 'POST', {
      facultyId: facCode,
      name: `Dr. ${firstNames[(i - 1) % firstNames.length]} ${lastNames[Math.floor((i - 1) / 5) % lastNames.length]}`,
      email: `faculty.${200 + i}@aditya.edu`,
      phone: `+9198765${String(10000 + i).slice(-5)}`,
      department: dept,
      designation: designations[(i - 1) % designations.length],
      qualifiedSubjectIds: Array.from(new Set(qualified)),
      workload: {
        minPeriods: 8,
        maxPeriods: 18 + (i % 5),
        maxConsecutive: 3,
      },
      unavailableCells: [],
    });
    facultyCreated += 1;
    totalFaculty += 1;
  }
  console.log(`[seed] Faculty: created ${facultyCreated}, total ${totalFaculty}`);

  // 3. Seed up to 50 rooms
  const existingRooms = await api<Array<{ _id: string; building: string; number: string }>>(
    session,
    '/resources/room',
  );
  const existingRoomKeys = new Set(existingRooms.map((r) => `${r.building}::${r.number}`));
  let totalRooms = existingRooms.length;
  let roomsCreated = 0;

  for (let i = 1; i <= 50; i += 1) {
    if (totalRooms >= 50) break;
    const building = BUILDINGS[(i - 1) % BUILDINGS.length]!;
    const floorNum = ((i - 1) % 4) + 1;
    const num = `${floorNum}${String(i).padStart(2, '0')}`;
    if (existingRoomKeys.has(`${building}::${num}`)) continue;

    const isLab = i % 4 === 0;
    const isSeminar = i % 10 === 0;
    await api(session, '/resources/room', 'POST', {
      name: isLab ? `Lab ${num}` : isSeminar ? `Seminar Hall ${num}` : `Room ${num}`,
      number: num,
      building,
      floor: `${floorNum}`,
      capacity: isSeminar ? 120 : isLab ? 36 : 64,
      ownerDepartment: DEPARTMENTS[(i - 1) % DEPARTMENTS.length],
      type: isLab ? 'computer_lab' : isSeminar ? 'seminar_hall' : 'classroom',
      equipment: isLab ? ['Computers', 'Projector', 'AC'] : ['Projector', 'Whiteboard'],
      unavailableCells: [],
    });
    roomsCreated += 1;
    totalRooms += 1;
  }
  console.log(`[seed] Rooms: created ${roomsCreated}, total ${totalRooms}`);

  // 4. Seed 3 timetable projects with blueprints & generation runs
  const existingProjects = await api<Array<{ _id: string; name: string; blueprintId: string }>>(
    session,
    '/projects',
  );
  const targetProjects = [
    { name: 'CSE Semester 3 — Autumn 2026', term: 'Autumn 2026', department: 'CSE', deptIdx: 0 },
    { name: 'ECE Semester 5 — Autumn 2026', term: 'Autumn 2026', department: 'ECE', deptIdx: 1 },
    { name: 'IT Semester 4 — Spring 2027', term: 'Spring 2027', department: 'IT', deptIdx: 4 },
  ];

  for (const tp of targetProjects) {
    let proj = existingProjects.find((p) => p.name === tp.name);
    if (!proj) {
      proj = await api<{ _id: string; name: string; blueprintId: string }>(
        session,
        '/projects',
        'POST',
        {
          name: tp.name,
          term: tp.term,
          academicYear: '2026–2027',
          department: tp.department,
          startFrom: 'structure',
        },
      );
    }

    const bp = await api<{ rev: number; state?: { sections?: unknown[] } }>(
      session,
      `/blueprints/${proj.blueprintId}`,
    );
    if ((bp.state?.sections?.length ?? 0) > 0) {
      console.log(`[seed] Project "${tp.name}" already has blueprint sections, skipping`);
      continue;
    }

    const deptSubs = (subjectByDept.get(tp.department) ?? allSubjects).slice(0, 4);
    const secA = `sec_${tp.department.toLowerCase()}_a_${Date.now()}`;
    const secB = `sec_${tp.department.toLowerCase()}_b_${Date.now()}`;
    const nowIso = new Date().toISOString();

    const ops: Array<Record<string, unknown>> = [
      {
        opId: `op_${Date.now()}_1`,
        actorId: 'seed',
        timestamp: nowIso,
        type: 'addSection',
        sectionId: secA,
        name: `${tp.department}-A`,
        strength: 60,
      },
      {
        opId: `op_${Date.now()}_2`,
        actorId: 'seed',
        timestamp: nowIso,
        type: 'addSection',
        sectionId: secB,
        name: `${tp.department}-B`,
        strength: 58,
      },
      ...deptSubs.map((sub, idx) => ({
        opId: `op_${Date.now()}_sub_${idx}`,
        actorId: 'seed',
        timestamp: nowIso,
        type: 'addSubject',
        subjectId: sub._id,
        code: sub.code,
        name: sub.name,
        periodsPerWeek: sub.periodsPerWeek,
        consecutivePeriods: sub.consecutivePeriods,
        requiredRoomType: sub.requiredRoomType,
        requiredEquipment: sub.requiredEquipment,
        isRequired: true,
      })),
    ];

    try {
      await api(session, `/blueprints/${proj.blueprintId}/ops`, 'POST', {
        baseRev: bp.rev,
        ops,
      });
      await api(session, `/blueprints/${proj.blueprintId}/auto-assign`, 'POST', {});
      await api(session, `/projects/${proj._id}/generation-runs`, 'POST', {
        alternativesRequested: 2,
        seed: 42 + tp.deptIdx,
        timeLimitMinutes: 1,
      });
      console.log(`[seed] Configured blueprint + queued generation for "${tp.name}"`);
    } catch (err) {
      console.warn(`[seed] Project "${tp.name}" note: ${String(err)}`);
    }
  }

  console.log('[seed] Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
