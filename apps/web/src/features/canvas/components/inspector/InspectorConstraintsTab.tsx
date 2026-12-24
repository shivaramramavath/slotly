'use client';

import * as React from 'react';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import { AlertTriangle, Minus, Plus, RotateCcw } from 'lucide-react';
import { CONSTRAINT_DEFINITIONS, evaluateConstraintConflicts } from '../../model/inspector-models';

type EnqueueOpFn = (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'>) => void;

export interface InspectorConstraintsTabProps {
  nodeId: string;
  state: BlueprintDocumentState;
  onEnqueueOp: EnqueueOpFn;
}

export function InspectorConstraintsTab({
  nodeId,
  state,
  onEnqueueOp,
}: InspectorConstraintsTabProps) {
  const constraintConflicts = evaluateConstraintConflicts(state, nodeId);

  return (
    <div className="space-y-2.5">
      {constraintConflicts.length > 0 ? (
        <div
          role="alert"
          className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-300"
        >
          {constraintConflicts.map((msg, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      ) : null}

      {CONSTRAINT_DEFINITIONS.map((def) => {
        const value = def.getValue(state, nodeId);
        const overridden = def.isOverridden(state, nodeId);
        const updateValue = (nextVal: number) => {
          const clamped = Math.min(def.max, Math.max(def.min, nextVal));
          if (nodeId !== 'inst') {
            const prevMap =
              (state.overrides[`nodeConstraints:${nodeId}`] as Record<string, unknown>) ?? {};
            onEnqueueOp({
              type: 'setProjectOverride',
              key: `nodeConstraints:${nodeId}`,
              value: { ...prevMap, [def.key]: clamped },
            } as never);
          } else {
            onEnqueueOp({
              type: 'setAdvanced',
              patch: { [def.key]: clamped },
            } as never);
          }
        };

        const resetValue = () => {
          if (nodeId !== 'inst') {
            const prevMap = {
              ...((state.overrides[`nodeConstraints:${nodeId}`] as Record<string, unknown>) ?? {}),
            };
            delete prevMap[def.key];
            onEnqueueOp({
              type: 'setProjectOverride',
              key: `nodeConstraints:${nodeId}`,
              value: prevMap,
            } as never);
          } else {
            onEnqueueOp({
              type: 'setAdvanced',
              patch: { [def.key]: def.defaultValue },
            } as never);
          }
        };

        return (
          <div
            key={def.key}
            className="space-y-2 rounded-lg border border-white/10 bg-zinc-950 p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-100">{def.label}</div>
                <p className="mt-0.5 text-[11px] text-zinc-400">{def.description}</p>
              </div>
              <span className="shrink-0 rounded border border-white/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-zinc-400">
                {overridden ? 'Overridden' : 'Inherited'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Decrease ${def.label}`}
                  disabled={value <= def.min}
                  onClick={() => updateValue(value - def.step)}
                  className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-40"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[64px] text-center font-mono text-xs text-zinc-100">
                  {value} <span className="text-[10px] text-zinc-500">{def.unit}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Increase ${def.label}`}
                  disabled={value >= def.max}
                  onClick={() => updateValue(value + def.step)}
                  className="flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {overridden ? (
                <button
                  type="button"
                  onClick={resetValue}
                  className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[10px] text-zinc-300 hover:border-white/30 hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset to inherited
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
