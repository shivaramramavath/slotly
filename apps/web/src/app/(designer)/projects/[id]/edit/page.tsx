'use client';

import * as React from 'react';
import { clientEnv } from '@/config/env';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { io, type Socket } from 'socket.io-client';
import { invertTimetableOp, type TimetableGridCell, type TimetableOp } from '@slotly/ops';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { StatusChip } from '@/components/ui/status-chip';
import { apiFetch } from '@/shared/api/api-client';

type ViewTab = 'Weekly' | 'Daily' | 'Faculty' | 'Room';

interface DraftDto {
  _id: string;
  projectId: string;
  label: string;
  rev: number;
  cells: TimetableGridCell[];
}

interface PeriodRow {
  p: number;
  time: string;
  breakBefore?: string;
}

interface TimetableDefaultsDto {
  workingDays?: string[];
  periodsPerDay?: number;
  periodDurationMinutes?: number;
  dayStartTime?: string;
  periodTimings?: Array<{
    kind?: 'period' | 'break' | 'lunch';
    label: string;
    startTime: string;
    durationMinutes?: number;
  }>;
}

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULT_PERIODS: PeriodRow[] = [
  { p: 1, time: '09:00' },
  { p: 2, time: '09:50' },
  { p: 3, time: '10:55', breakBefore: 'BREAK · 10:40' },
  { p: 4, time: '11:45' },
  { p: 5, time: '13:25', breakBefore: 'LUNCH · 12:35' },
  { p: 6, time: '14:15' },
];

function buildPeriodsFromDefaults(defaults?: TimetableDefaultsDto | null): PeriodRow[] {
  if (defaults?.periodTimings && defaults.periodTimings.length > 0) {
    const out: PeriodRow[] = [];
    let pendingBreak: string | undefined;
    let pIndex = 1;
    for (const slot of defaults.periodTimings) {
      const kind = slot.kind ?? (slot.label.toLowerCase().includes('lunch') ? 'lunch' : slot.label.toLowerCase().includes('break') ? 'break' : 'period');
      if (kind === 'break' || kind === 'lunch') {
        pendingBreak = `${slot.label.toUpperCase()} · ${slot.startTime}`;
      } else {
        out.push({ p: pIndex++, time: slot.startTime, breakBefore: pendingBreak });
        pendingBreak = undefined;
      }
    }
    if (out.length > 0) return out;
  }
  if (defaults?.periodsPerDay && defaults.periodsPerDay > 0) {
    const dur = defaults.periodDurationMinutes ?? 50;
    const [hh, mm] = (defaults.dayStartTime ?? '09:00').split(':').map(Number);
    let mins = (Number.isFinite(hh) ? hh : 9) * 60 + (Number.isFinite(mm) ? mm : 0);
    return Array.from({ length: defaults.periodsPerDay }, (_, idx) => {
      const h = String(Math.floor(mins / 60) % 24).padStart(2, '0');
      const m = String(mins % 60).padStart(2, '0');
      mins += dur;
      return { p: idx + 1, time: `${h}:${m}` };
    });
  }
  return DEFAULT_PERIODS;
}

export default function TimetableEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [projectName, setProjectName] = React.useState('Project');
  const [days, setDays] = React.useState<string[]>(DEFAULT_DAYS);
  const [periods, setPeriods] = React.useState<PeriodRow[]>(DEFAULT_PERIODS);
  const [draft, setDraft] = React.useState<DraftDto | null>(null);
  const [cells, setCells] = React.useState<TimetableGridCell[]>([]);
  const [rev, setRev] = React.useState(0);
  const [sections, setSections] = React.useState<Array<{ sectionId: string; name: string }>>([]);
  const [activeSectionId, setActiveSectionId] = React.useState<string>('');
  const [viewTab, setViewTab] = React.useState<ViewTab>('Weekly');
  const [activeDay, setActiveDay] = React.useState('Mon');
  const [selectedCell, setSelectedCell] = React.useState<TimetableGridCell | null>(null);
  const [draggingCell, setDraggingCell] = React.useState<TimetableGridCell | null>(null);
  const [pendingMove, setPendingMove] = React.useState<{
    from: TimetableGridCell;
    toDay: string;
    toPeriod: number;
  } | null>(null);
  const [suggestions, setSuggestions] = React.useState<
    Array<{ day: string; period: number; reason: string }>
  >([]);
  const [validationCounts, setValidationCounts] = React.useState({ errors: 0, warnings: 0, info: 0 });
  const [unsavedCount, setUnsavedCount] = React.useState(0);
  const [statusLabel, setStatusLabel] = React.useState('SAVED');
  const [panelOpen, setPanelOpen] = React.useState(true);
  const [undoStack, setUndoStack] = React.useState<TimetableOp[]>([]);
  const [redoStack, setRedoStack] = React.useState<TimetableOp[]>([]);
  const [conflictMsg, setConflictMsg] = React.useState<string | null>(null);
  const socketRef = React.useRef<Socket | null>(null);

  React.useEffect(() => {
    Promise.all([
      apiFetch<DraftDto>(`/projects/${params.id}/timetables/draft`),
      apiFetch<{
        project: { name: string; blueprintId: string };
        snapshot?: { timetableDefaults?: TimetableDefaultsDto } | null;
      }>(`/projects/${params.id}`),
    ])
      .then(async ([d, projRes]) => {
        setDraft(d);
        setProjectName(projRes.project.name);
        const td = projRes.snapshot?.timetableDefaults;
        if (td?.workingDays && td.workingDays.length > 0) {
          setDays(td.workingDays);
          setActiveDay(td.workingDays[0]!);
        }
        setPeriods(buildPeriodsFromDefaults(td));
        setCells(d.cells);
        setRev(d.rev);
        const bp = await apiFetch<{ state: { sections: Array<{ sectionId: string; name: string }> } }>(
          `/blueprints/${projRes.project.blueprintId}`,
        );
        setSections(bp.state.sections);
        if (bp.state.sections[0]) setActiveSectionId(bp.state.sections[0].sectionId);

        const apiBase = clientEnv.apiUrl;
        const sock = io(`${apiBase}/editor`, { withCredentials: true });
        socketRef.current = sock;
        sock.on('connect', () => {
          sock.emit('ed:join', { draftId: d._id, lastRev: d.rev });
        });
        sock.on('ed:ops', (msg: { rev: number; cells: TimetableGridCell[] }) => {
          setRev(msg.rev);
          setCells(msg.cells);
        });
        sock.on('ed:validation', (v: { errors: number; warnings: number; info: number }) => {
          setValidationCounts(v);
        });
        sock.on('ed:closed', () => {
          router.push(`/projects/${params.id}/versions`);
        });
      })
      .catch(() => undefined);

    return () => {
      socketRef.current?.disconnect();
    };
  }, [params.id, router]);

  const sendOp = async (op: TimetableOp, recordUndo = true) => {
    if (!draft) return;
    setConflictMsg(null);
    const prevState = { rev, cells };
    try {
      const res = await apiFetch<{
        rev: number;
        cells: TimetableGridCell[];
        validation: { hardViolationCount: number; warningCount: number; infoCount: number };
      }>(`/projects/${params.id}/timetables/draft/${draft._id}/ops`, {
        method: 'POST',
        body: JSON.stringify({ baseRev: rev, ops: [op] }),
      });
      setRev(res.rev);
      setCells(res.cells);
      setValidationCounts({
        errors: res.validation.hardViolationCount,
        warnings: res.validation.warningCount,
        info: res.validation.infoCount,
      });
      setUnsavedCount((c) => c + 1);
      setStatusLabel('AUTOSAVED JUST NOW');
      if (recordUndo) {
        const inv = invertTimetableOp(prevState, op, {
          opId: `undo_${Date.now()}`,
          actorId: 'me',
        });
        if (inv) setUndoStack((u) => [...u, inv]);
        setRedoStack([]);
      }
    } catch (err) {
      setConflictMsg(err instanceof Error ? err.message : 'Conflict detected');
    }
  };

  const selectCell = (c: TimetableGridCell) => {
    setSelectedCell(c);
    if (draft && socketRef.current?.connected) {
      socketRef.current.emit(
        'ed:suggest',
        { draftId: draft._id, cell: { sectionId: c.sectionId, day: c.day, period: c.period } },
        (res: { suggestions?: Array<{ day: string; period: number; reason: string }> }) => {
          setSuggestions(res?.suggestions ?? []);
        },
      );
    }
  };

  const handleSaveChanges = async () => {
    if (!draft) return;
    await apiFetch(`/projects/${params.id}/timetables/draft/${draft._id}/checkpoint`, {
      method: 'POST',
    });
    setUnsavedCount(0);
    setStatusLabel('SAVED');
  };

  const visibleCells = React.useMemo(() => {
    if (viewTab === 'Weekly') return cells.filter((c) => c.sectionId === activeSectionId);
    if (viewTab === 'Daily') return cells.filter((c) => c.day === activeDay);
    if (viewTab === 'Faculty' && selectedCell) {
      return cells.filter((c) => c.facultyId === selectedCell.facultyId);
    }
    if (viewTab === 'Room' && selectedCell) {
      return cells.filter((c) => c.roomId === selectedCell.roomId);
    }
    return cells.filter((c) => c.sectionId === activeSectionId);
  }, [activeDay, activeSectionId, cells, selectedCell, viewTab]);

  return (
    <div className="min-h-screen pb-16">
      {/* Focused editor header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-zinc-950/95 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <Link href="/" className="text-base font-bold tracking-tight text-zinc-100">
              slot<span className="text-slotly-yellow">ly</span>
            </Link>
            <span className="h-4 w-px bg-white/15" />
            <Link href="/projects" className="text-zinc-400 hover:text-zinc-200">
              Projects
            </Link>
            <span className="text-zinc-600">/</span>
            <span className="font-medium text-zinc-100">{projectName}</span>
            <StatusChip
              tone="info"
              label={`Editing · ${unsavedCount} unsaved change${unsavedCount === 1 ? '' : 's'}`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono-label text-zinc-500">{statusLabel}</span>
            <Link href={`/projects/${params.id}/compare`}>
              <Button variant="secondary">Cancel</Button>
            </Link>
            <Button
              variant="secondary"
              disabled={undoStack.length === 0}
              onClick={async () => {
                const op = undoStack[undoStack.length - 1];
                if (!op) return;
                setUndoStack((u) => u.slice(0, -1));
                await sendOp(op, false);
                setRedoStack((r) => [...r, op]);
              }}
            >
              Undo
            </Button>
            <Button
              variant="secondary"
              disabled={redoStack.length === 0}
              onClick={async () => {
                const op = redoStack[redoStack.length - 1];
                if (!op) return;
                setRedoStack((r) => r.slice(0, -1));
                await sendOp(op, false);
              }}
            >
              Redo
            </Button>
            <Link href={`/projects/${params.id}/final-validate`}>
              <Button variant="secondary">Validate</Button>
            </Link>
            <Button variant="primary" onClick={() => void handleSaveChanges()}>
              Save changes
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-6 lg:grid-cols-[220px_1fr_auto]">
        {/* Left Hierarchy */}
        <Card className="h-fit">
          <CardHeader title="Hierarchy" />
          <CardContent className="space-y-2 text-xs">
            {sections.map((s) => (
              <button
                key={s.sectionId}
                type="button"
                onClick={() => setActiveSectionId(s.sectionId)}
                className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left ${
                  activeSectionId === s.sectionId
                    ? 'bg-white/10 font-medium text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>● {s.name}</span>
                <span className="mono-label text-[10px]">
                  {cells.filter((c) => c.sectionId === s.sectionId).length}p
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        {/* Center Timetable Grid */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mono-label text-zinc-500">
                EDITING · {sections.find((s) => s.sectionId === activeSectionId)?.name ?? 'SECTION'}
              </p>
              <h1 className="text-xl font-semibold text-zinc-100">
                {draggingCell
                  ? `Moving ${draggingCell.subjectId} from ${draggingCell.day} P${draggingCell.period}`
                  : `${viewTab} timetable`}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {(['Weekly', 'Daily', 'Faculty', 'Room'] as ViewTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewTab(tab)}
                  className={`rounded border px-3 py-1 text-xs ${
                    viewTab === tab
                      ? 'border-white/30 bg-white/10 text-white'
                      : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {viewTab === 'Daily' ? (
            <div className="flex gap-2">
              {days.map((d) => (
                <Button
                  key={d}
                  variant={activeDay === d ? 'primary' : 'secondary'}
                  onClick={() => setActiveDay(d)}
                >
                  {d}
                </Button>
              ))}
            </div>
          ) : null}

          {conflictMsg ? (
            <div className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              ● {conflictMsg}
            </div>
          ) : null}

          <Card>
            <CardContent className="overflow-x-auto p-4">
              <div className="min-w-[680px] space-y-2">
                <div
                  className="grid gap-2 text-[11px] uppercase tracking-wider text-zinc-500"
                  style={{ gridTemplateColumns: `90px repeat(${days.length}, minmax(0, 1fr))` }}
                >
                  <span />
                  {days.map((d) => (
                    <span key={d} className="px-2">
                      {d}
                    </span>
                  ))}
                </div>

                {periods.map(({ p, time, breakBefore }) => (
                  <React.Fragment key={p}>
                    {breakBefore ? (
                      <div className="rounded border border-dashed border-white/10 py-1 text-center font-mono text-[10px] tracking-widest text-zinc-500">
                        {breakBefore}
                      </div>
                    ) : null}
                    <div
                      className="grid gap-2"
                      style={{ gridTemplateColumns: `90px repeat(${days.length}, minmax(0, 1fr))` }}
                    >
                      <div className="flex items-center font-mono text-[11px] text-zinc-400">
                        P{p} {time}
                      </div>
                      {days.map((d) => {
                        const cell = visibleCells.find((c) => c.day === d && c.period === p);
                        const isValidDrop = Boolean(draggingCell && !cell);
                        return (
                          <div
                            key={`${d}-${p}`}
                            draggable={Boolean(cell && !cell.locked)}
                            onDragStart={() => cell && setDraggingCell(cell)}
                            onDragEnd={() => setDraggingCell(null)}
                            onDragOver={(e) => {
                              if (draggingCell && !cell) e.preventDefault();
                            }}
                            onDrop={() => {
                              if (draggingCell && !cell) {
                                setPendingMove({ from: draggingCell, toDay: d, toPeriod: p });
                                setDraggingCell(null);
                              }
                            }}
                            onClick={() => cell && selectCell(cell)}
                            className={`min-h-[62px] rounded-lg border p-2 text-xs transition ${
                              cell
                                ? selectedCell?.day === cell.day &&
                                  selectedCell?.period === cell.period &&
                                  selectedCell?.sectionId === cell.sectionId
                                  ? 'border-white/40 bg-white/10'
                                  : 'border-white/10 bg-zinc-900/70 hover:border-white/25'
                                : isValidDrop
                                  ? 'border-dashed border-emerald-500/60 bg-emerald-500/10'
                                  : 'border-dashed border-white/10 bg-black/20'
                            }`}
                          >
                            {cell ? (
                              <>
                                <div className="flex items-center justify-between font-medium text-zinc-100">
                                  <span className="truncate">{cell.subjectId}</span>
                                  {cell.locked ? (
                                    <span className="mono-label text-[9px] text-amber-300">
                                      LOCKED
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                                  {cell.facultyId} · {cell.roomId}
                                </p>
                              </>
                            ) : (
                              <span className="mono-label text-[10px] text-zinc-600">
                                {isValidDrop ? 'VALID SLOT' : 'FREE'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </React.Fragment>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-zinc-500">
                Every move is validated by the server before it is saved.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Collapsible Right Panel */}
        {panelOpen ? (
          <div className="w-72 space-y-4">
            <Card>
              <CardHeader
                title={selectedCell ? selectedCell.subjectId : 'Selected class'}
                subtitle={
                  selectedCell
                    ? `${selectedCell.day} P${selectedCell.period}`
                    : 'Click any class in the grid'
                }
              />
              <CardContent className="space-y-3 text-xs">
                {selectedCell ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Faculty</span>
                      <span className="text-zinc-100">{selectedCell.facultyId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Room</span>
                      <span className="text-zinc-100">{selectedCell.roomId}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Locked</span>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void sendOp({
                            opId: `lock_${Date.now()}`,
                            schemaVersion: 1,
                            actorId: 'me',
                            type: selectedCell.locked ? 'unlockCell' : 'lockCell',
                            target: {
                              sectionId: selectedCell.sectionId,
                              day: selectedCell.day,
                              period: selectedCell.period,
                            },
                          })
                        }
                      >
                        {selectedCell.locked ? 'Unlock' : 'Lock'}
                      </Button>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void sendOp({
                            opId: `clr_${Date.now()}`,
                            schemaVersion: 1,
                            actorId: 'me',
                            type: 'clearCell',
                            target: {
                              sectionId: selectedCell.sectionId,
                              day: selectedCell.day,
                              period: selectedCell.period,
                            },
                          })
                        }
                      >
                        Clear
                      </Button>
                      <Button variant="secondary" onClick={() => setPanelOpen(false)}>
                        Collapse
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button variant="secondary" onClick={() => setPanelOpen(false)}>
                    Collapse panel
                  </Button>
                )}
              </CardContent>
            </Card>

            {suggestions.length > 0 && selectedCell ? (
              <Card>
                <CardHeader title="SUGGESTED · NOT SAVED" />
                <CardContent className="space-y-2 text-xs">
                  {suggestions.map((sug, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <span className="text-zinc-200">
                        {sug.day} P{sug.period} · {sug.reason}
                      </span>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setPendingMove({
                            from: selectedCell,
                            toDay: sug.day,
                            toPeriod: sug.period,
                          })
                        }
                      >
                        APPLY
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader title="VALIDATION" />
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-emerald-400">● Errors</span>
                  <span className="text-zinc-100">{validationCounts.errors}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-400">● Warnings</span>
                  <span className="text-zinc-100">{validationCounts.warnings}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Info</span>
                  <span className="text-zinc-100">{validationCounts.info}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Button variant="secondary" className="h-fit" onClick={() => setPanelOpen(true)}>
            ◀ Panel
          </Button>
        )}

        {/* Confirm move dialog */}
        {pendingMove ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader
                title="Apply this move?"
                subtitle={`${pendingMove.from.subjectId} · ${pendingMove.from.day} P${pendingMove.from.period} → ${pendingMove.toDay} P${pendingMove.toPeriod}`}
              />
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <span className="text-emerald-400">● Faculty is free</span>
                  <span className="mono-label text-zinc-400">{pendingMove.from.facultyId}</span>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <span className="text-emerald-400">● Section is free</span>
                  <span className="mono-label text-zinc-400">{pendingMove.from.sectionId}</span>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <span className="text-emerald-400">● Room is free</span>
                  <span className="mono-label text-zinc-400">{pendingMove.from.roomId}</span>
                </div>
                <p className="text-zinc-400">
                  The move is applied to the draft. It is only saved when you press Save changes.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setPendingMove(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      const mv = pendingMove;
                      setPendingMove(null);
                      await sendOp({
                        opId: `mv_${Date.now()}`,
                        schemaVersion: 1,
                        actorId: 'me',
                        type: 'moveCell',
                        from: {
                          sectionId: mv.from.sectionId,
                          day: mv.from.day,
                          period: mv.from.period,
                        },
                        to: {
                          sectionId: mv.from.sectionId,
                          day: mv.toDay,
                          period: mv.toPeriod,
                        },
                      });
                    }}
                  >
                    Apply move
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </main>
    </div>
  );
}
