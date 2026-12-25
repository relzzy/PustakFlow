'use client';
import '@xyflow/react/dist/style.css';
import { useMemo, useState } from 'react';
import {
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import type { VerifiedLesson, VerifiedLessonDiagramNode } from '@/lib/lesson';
import type { Citation } from '@/lib/source';
import { ShowSource } from '../show-source';
import { layoutDiagram, NODE_HEIGHT, NODE_WIDTH } from './layout';

type ConceptNodeData = {
  label: string;
  selected: boolean;
  onSelect: () => void;
};

function LessonNode({ data }: NodeProps<Node<ConceptNodeData>>) {
  return (
    <div className="pf-node-shell">
      <Handle type="target" position={Position.Top} isConnectable={false} className="pf-handle" />
      <button
        type="button"
        dir="auto"
        aria-pressed={data.selected}
        className={'pf-node nodrag nopan' + (data.selected ? ' selected' : '')}
        onClick={(e) => {
          e.stopPropagation();
          data.onSelect();
        }}
      >
        <span>{data.label}</span>
      </button>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="pf-handle"
      />
    </div>
  );
}

const nodeTypes = { lesson: LessonNode };

export function LessonDiagram({
  diagram,
  page,
  revision,
  jump,
}: {
  diagram: VerifiedLesson['diagram'];
  page?: number;
  revision: string;
  jump: (citation: Citation) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(diagram.nodes[0]?.id ?? '');
  const selectedNode: VerifiedLessonDiagramNode | undefined =
    diagram.nodes.find((n) => n.id === selectedId) ?? diagram.nodes[0];

  const layout = useMemo(
    () => layoutDiagram(diagram.kind, diagram.nodes, diagram.edges),
    [diagram.kind, diagram.nodes, diagram.edges],
  );

  const flowNodes: Node<ConceptNodeData>[] = useMemo(
    () =>
      layout.nodes.map((node) => ({
        id: node.id,
        type: 'lesson',
        position: { x: node.x, y: node.y },
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        draggable: false,
        selectable: false,
        data: {
          label: node.label,
          selected: selectedNode?.id === node.id,
          onSelect: () => setSelectedId(node.id),
        },
      })),
    [layout.nodes, selectedNode?.id],
  );

  const flowEdges: Edge[] = useMemo(
    () =>
      layout.edges.map((edge) => ({
        id: edge.id,
        source: edge.from,
        target: edge.to,
        label: edge.label ?? undefined,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: 'var(--muted)',
          width: 16,
          height: 16,
        },
        style: {
          stroke: 'var(--outline)',
          strokeWidth: 1.6,
        },
        labelStyle: {
          fill: 'var(--ink)',
          fontSize: 12,
          fontFamily: 'var(--tools)',
          fontWeight: 500,
        },
        labelBgStyle: {
          fill: 'var(--sheet)',
          stroke: 'var(--line)',
          strokeWidth: 1,
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
      })),
    [layout.edges],
  );

  const canvasHeight = Math.min(440, Math.max(250, layout.height + 24));
  const heading = diagram.kind === 'flowchart' ? 'Concept flow' : 'Concept map';

  return (
    <section className="lesson-block" aria-label={heading}>
      <div className="lesson-section-head">
        <h4>{heading}</h4>
        <span className="lesson-hint">Select a step to view its source</span>
      </div>

      <div className="lesson-canvas" style={{ height: canvasHeight }}>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodeClick={(_, node) => setSelectedId(node.id)}
          fitView
          fitViewOptions={{ padding: 0.28, minZoom: 0.55, maxZoom: 1 }}
          minZoom={0.45}
          maxZoom={1.35}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          zoomOnDoubleClick={false}
          panOnScroll
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        />
      </div>

      <div className="lesson-node-chips" role="tablist" aria-label="Diagram steps">
        {diagram.nodes.map((node) => (
          <button
            key={node.id}
            type="button"
            role="tab"
            dir="auto"
            aria-selected={selectedNode?.id === node.id}
            className={'lesson-chip' + (selectedNode?.id === node.id ? ' active' : '')}
            onClick={() => setSelectedId(node.id)}
          >
            {node.label}
          </button>
        ))}
      </div>

      {selectedNode && (
        <div className="lesson-node-detail" role="tabpanel" aria-label={selectedNode.label}>
          <div className="lesson-detail-head">
            <h5 dir="auto">{selectedNode.label}</h5>
            <ShowSource
              source={{
                quote: selectedNode.citation.quote,
                start: selectedNode.citation.start,
                end: selectedNode.citation.end,
                page,
                revision,
              }}
              jump={jump}
            />
          </div>
          <p dir="auto">{selectedNode.summary}</p>
          <blockquote dir="auto">{selectedNode.citation.quote}</blockquote>
        </div>
      )}
    </section>
  );
}
