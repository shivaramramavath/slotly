'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { BlueprintDocumentState } from '@slotly/ops';
import { evaluateBlueprint, type ValidationSnapshot } from '@slotly/validation';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusChip } from '@/components/ui/status-chip';
import { apiFetch } from '@/lib/api-client';
import { useBlueprintStore } from '@/stores/blueprint-store';

export default function BlueprintCanvasPage() {
  const params = useParams<{ id: string }>();
  const store = useBlueprintStore();

  const [project, setProject] = React.useState<{
    _id: string;
    name: string;
    blueprintId: string;
  } | null>(null);
  const [snapshot, setSnapshot] = React.useState<ValidationSnapshot | null>(null);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(null);
  const [panelMode, setPanelMode] = React.useState<'inspector' | 'ai' | 'collapsed'>('inspector');
  const [inspectorTab, setInspectorTab] = React.useState<
    'General' | 'Resources' | 'Constraints' | 'Checks'
  >('Resources');
  const [aiInput, setAiInput] = React.useState('Create three sections under CSE 2nd Year, 3rd Semester.');
  const [aiAvailable, setAiAvailable] = React.useState(true);
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [aiAcceptedOnce, setAiAcceptedOnce] = React.useState(false);

  React.useEffect(() => {
    apiFetch<{ available: boolean }>('/ai/status')
      .then((s) => setAiAvailable(s.available))
      .catch(() => setAiAvailable(false));
    apiFetch<{
      project: { _id: string; name: string; blueprintId: string };
      snapshot: { resources: ValidationSnapshot };
    }>(`/projects/${params.id}`)
      .then((res) => {
        setProject(res.project);
        setSnapshot(res.snapshot.resources);
        return apiFetch<{ rev: number; state: BlueprintDocumentState }>(
          `/blueprints/${res.project.blueprintId}`,
        ).then((bp) => {
          useBlueprintStore.getState().init(res.project.blueprintId, bp.state, bp.rev);
          useBlueprintStore.getState().connectSocket(res.project.blueprintId);
        });
      })
      .catch(() => undefined);

    return () => {
      useBlueprintStore.getState().disconnectSocket();
    };
  }, [params.id]);

  const report =
    store.validation ??
    (snapshot ? evaluateBlueprint(snapshot, store.state) : null);

  const nodes: Node[] = React.useMemo(() => {
    const list: Node[] = [
      {
        id: 'inst',
        position: { x: 260, y: 20 },
        data: { label: 'INSTITUTION' },
        style: {
          background: '#111113',
          color: '#f4f4f5',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 12,
          padding: 12,
          width: 210,
        },
      },
      {
        id: 'sem',
        position: { x: 260, y: 130 },
        data: {
          label: `SEMESTER · ${store.state.scope.semester} (${store.state.sections.length} sections)`,
        },
        style: {
          background: '#111113',
          color: '#f4f4f5',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 12,
          padding: 12,
          width: 230,
        },
      },
    ];

    store.state.sections.forEach((sec, idx) => {
      const savedPos = store.state.layoutPositions[sec.sectionId];
      list.push({
        id: sec.sectionId,
        position: savedPos ?? { x: 80 + idx * 200, y: 260 },
        data: { label: `SECTION · ${sec.name} (${sec.strength} students)` },
        style: {
          background: '#111113',
          color: '#f4f4f5',
          border:
            selectedNodeId === sec.sectionId
              ? '2px solid #facc15'
              : '1px solid rgba(255,255,255,0.15)',
          borderRadius: 12,
          padding: 12,
          width: 180,
        },
      });
    });

    if (store.proposal && store.previewEnabled) {
      store.proposal.ops.forEach((op, idx) => {
        if (op.type === 'addSection') {
          list.push({
            id: `ghost_${op.sectionId}`,
            position: { x: 80 + (store.state.sections.length + idx) * 190, y: 260 },
            data: { label: `SECTION · ${op.name} (New)` },
            style: {
              background: '#111113',
              color: '#a1a1aa',
              border: '1px dashed rgba(250,204,21,0.6)',
              borderRadius: 12,
              padding: 12,
              width: 170,
            },
          });
        }
      });
    }

    return list;
  }, [store.state, store.proposal, store.previewEnabled, selectedNodeId]);

  const edges: Edge[] = React.useMemo(() => {
    const e: Edge[] = [{ id: 'e_inst_sem', source: 'inst', target: 'sem', animated: false }];
    store.state.sections.forEach((sec) => {
      e.push({ id: `e_sem_${sec.sectionId}`, source: 'sem', target: sec.sectionId });
    });
    if (store.proposal && store.previewEnabled) {
      store.proposal.ops.forEach((op) => {
        if (op.type === 'addSection') {
          e.push({
            id: `e_ghost_${op.sectionId}`,
            source: 'sem',
            target: `ghost_${op.sectionId}`,
            style: { strokeDasharray: '5 5', stroke: '#facc15' },
          });
        }
      });
    }
    return e;
  }, [store.state.sections, store.proposal, store.previewEnabled]);

  return (
    <div className="flex h-screen flex-col bg-slotly-bg text-zinc-100">
      <header className="flex h-14 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-4">
          <Link href="/projects" className="text-base font-bold text-white">
            slot<span className="text-slotly-yellow">ly</span>
          </Link>
          <span className="text-sm font-medium text-zinc-200">
            {project?.name ?? 'Blueprint Canvas'}
          </span>
          <StatusChip tone="info" label={`rev ${store.rev} · ${store.syncStatus}`} />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/15 p-0.5 text-xs">
            <Link
              href={`/projects/${params.id}/blueprint`}
              className="px-2.5 py-1 text-zinc-400 hover:text-zinc-100"
            >
              Guided
            </Link>
            <span className="rounded-md bg-white/10 px-2.5 py-1 text-zinc-100">Canvas</span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPanelMode((m) => (m === 'ai' ? 'inspector' : 'ai'))}
          >
            <Sparkles className="h-3.5 w-3.5 text-slotly-yellow" /> Slotly AI
          </Button>
          <Link href={`/projects/${params.id}/validate`}>
            <Button size="sm" variant="primary">
              Validate Blueprint
            </Button>
          </Link>
        </div>
      </header>

      <div className="relative flex flex-1 overflow-hidden">
        <div className="relative flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            onNodeClick={(_e, node) => {
              setSelectedNodeId(node.id);
              store.selectNode(node.id);
            }}
          >
            <Background color="rgba(255,255,255,0.04)" gap={24} />
            <Controls />
            <MiniMap
              style={{ background: '#111113', border: '1px solid rgba(255,255,255,0.1)' }}
            />
          </ReactFlow>

          {/* Top-left legend & palette */}
          <div className="pointer-events-auto absolute left-4 top-4 space-y-3">
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-slotly-surface/95 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-300">● Complete</span>
              <span className="flex items-center gap-1.5 text-amber-300">● Attention</span>
              <span className="flex items-center gap-1.5 text-zinc-400">● Blocked</span>
            </div>
            <div className="w-44 space-y-1.5 rounded-xl border border-white/10 bg-slotly-surface/95 p-3 text-xs">
              <p className="mono-label">ADD NODE</p>
              <Button
                size="sm"
                variant="secondary"
                className="w-full justify-start"
                onClick={() =>
                  store.enqueueOp({
                    type: 'addSection',
                    sectionId: `sec_${Date.now()}`,
                    name: `CSE-${String.fromCharCode(65 + store.state.sections.length)}`,
                    strength: 60,
                  })
                }
              >
                + Section ({store.state.sections.length})
              </Button>
            </div>
          </div>

          {/* Top-right readiness card */}
          {report ? (
            <Card className="absolute right-4 top-4 w-56 bg-slotly-surface/95">
              <CardContent className="space-y-1.5 p-3">
                <div className="flex items-center justify-between">
                  <span className="mono-label">READINESS</span>
                  <span className="text-sm font-semibold text-zinc-100">
                    {report.readinessPercent}%
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-red-400">{report.blockingCount} blocking</span>
                  <span className="text-amber-400">{report.warningCount} warnings</span>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Right Panel */}
        {panelMode === 'collapsed' ? (
          <aside className="flex w-12 flex-col items-center gap-3 border-l border-white/10 bg-slotly-surface py-3">
            <button
              type="button"
              aria-label="Expand panel"
              onClick={() => setPanelMode('inspector')}
              className="rounded p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </aside>
        ) : (
          <aside className="flex w-96 flex-col border-l border-white/10 bg-slotly-surface">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="mono-label">
                {panelMode === 'ai' ? 'SLOTLY AI' : 'NODE INSPECTOR'}
              </span>
              <button
                type="button"
                aria-label="Collapse panel"
                onClick={() => setPanelMode('collapsed')}
                className="rounded p-1 text-zinc-400 hover:bg-white/5"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {panelMode === 'inspector' ? (
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
                <div className="flex gap-1 border-b border-white/10 pb-2 text-xs">
                  {(['General', 'Resources', 'Constraints', 'Checks'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setInspectorTab(t)}
                      className={`rounded px-2.5 py-1 ${
                        inspectorTab === t ? 'bg-white/10 text-zinc-100' : 'text-zinc-400'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {inspectorTab === 'Resources' && (
                  <div className="space-y-2">
                    <p className="mono-label">SUBJECTS · {store.state.subjects.length}</p>
                    {store.state.subjects.map((s) => (
                      <div
                        key={s.subjectId}
                        className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-2 text-xs"
                      >
                        <span>{s.name}</span>
                        <span className="font-mono text-zinc-400">{s.periodsPerWeek} h/wk</span>
                      </div>
                    ))}
                  </div>
                )}

                {inspectorTab === 'Checks' && (
                  <div className="space-y-2">
                    {report?.issues.map((i, idx) => (
                      <div key={idx} className="rounded-lg border border-white/10 p-2.5 text-xs">
                        {i.message}
                      </div>
                    ))}
                  </div>
                )}

                {inspectorTab === 'General' && (
                  <p className="text-xs text-zinc-400">
                    Sections: {store.state.sections.map((s) => `${s.name} (${s.strength})`).join(', ')}
                  </p>
                )}

                {inspectorTab === 'Constraints' && (
                  <p className="text-xs text-zinc-400">
                    Inherits from {store.state.scope.semester} defaults.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between p-4">
                <div className="space-y-3 overflow-y-auto text-sm">
                  {!aiAvailable ? (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                      Assistant unavailable. All manual Blueprint and Canvas editing features
                      continue to work normally.
                    </div>
                  ) : null}

                  {aiError ? (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                      {aiError}
                    </div>
                  ) : null}

                  {aiBusy ? (
                    <div className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                      <span>Planning &amp; dry-run validating...</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setAiBusy(false);
                          store.rejectAiProposal();
                        }}
                      >
                        Stop
                      </Button>
                    </div>
                  ) : null}

                  {store.proposal ? (
                    <div className="space-y-3 rounded-xl border border-white/15 bg-zinc-950/60 p-4">
                      <div className="flex items-center justify-between">
                        <span className="mono-label">
                          PROPOSED CHANGES · {store.proposal.ops.length}
                        </span>
                        <StatusChip tone="neutral" label="Not applied" />
                      </div>
                      <p className="text-xs text-zinc-300">{store.proposal.summary}</p>
                      {store.proposal.checks.length > 0 ? (
                        <div className="space-y-1 border-t border-white/10 pt-2">
                          <p className="mono-label text-[10px] text-zinc-500">
                            CHECKS BEFORE PROPOSING
                          </p>
                          {store.proposal.checks.map((chk, idx) => (
                            <p key={idx} className="text-xs text-emerald-400">
                              ● {chk}
                            </p>
                          ))}
                        </div>
                      ) : null}
                      <label className="flex items-center justify-between text-xs text-zinc-300">
                        <span>Preview on canvas</span>
                        <input
                          type="checkbox"
                          checked={store.previewEnabled}
                          onChange={(e) => store.setPreviewEnabled(e.target.checked)}
                          className="accent-yellow-400"
                        />
                      </label>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => store.rejectAiProposal()}
                        >
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            store.acceptAiProposal();
                            setAiAcceptedOnce(true);
                          }}
                        >
                          Accept all
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-zinc-400">
                        Ask Slotly AI to propose blueprint changes. Nothing is saved until you
                        accept.
                      </p>
                      <div className="space-y-1.5">
                        {[
                          'Create three sections under 3rd Semester',
                          'Set section strength to 65',
                        ].map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setAiInput(sug)}
                            className="block w-full rounded border border-white/10 px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:border-white/25"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {aiAcceptedOnce && project ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={async () => {
                        const undone = await apiFetch<{
                          state: BlueprintDocumentState;
                          rev: number;
                        }>(`/blueprints/${project.blueprintId}/undo`, { method: 'POST' });
                        store.init(project.blueprintId, undone.state, undone.rev);
                        setAiAcceptedOnce(false);
                      }}
                    >
                      Undo last accepted AI change
                    </Button>
                  ) : null}
                </div>

                <div className="flex gap-2 border-t border-white/10 pt-3">
                  <input
                    value={aiInput}
                    disabled={!aiAvailable || aiBusy}
                    onChange={(e) => setAiInput(e.target.value)}
                    className="flex-1 rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 disabled:opacity-50"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!aiAvailable || aiBusy || !aiInput.trim()}
                    onClick={() => {
                      setAiError(null);
                      setAiBusy(true);
                      store.sendAiPrompt(aiInput, selectedNodeId ?? undefined);
                      setTimeout(() => setAiBusy(false), 600);
                    }}
                  >
                    Send
                  </Button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
