'use client';

import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';

export function HierarchyEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps) {
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 10,
  });

  const isOptional = Boolean((data as { optional?: boolean } | undefined)?.optional);

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      style={{
        stroke: isOptional ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.38)',
        strokeWidth: 1.5,
        strokeDasharray: isOptional ? '5 4' : undefined,
      }}
    />
  );
}
