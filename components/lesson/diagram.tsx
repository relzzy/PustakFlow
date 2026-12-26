'use client';
import '@xyflow/react/dist/style.css';
import { Maximize2, Minimize2, Plus, Minus, Scan } from 'lucide-react';
import { useMemo, useState, useEffect, useRef } from 'react';
import {
  Handle,
  ReactFlowProvider,
  useReactFlow,
  Background,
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
        <span title={data.label}>{data.label}</span>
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

const fit = { padding: 0.24, minZoom: 0.15, maxZoom: 1 };

function DiagramTools({ expanded }: { expanded: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  useEffect(() => {
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        void fitView(fit);
      });
    });
    const canvas = ref.current?.closest('.diagram-block')?.querySelector('.lesson-canvas');
    if (canvas) observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [fitView]);
  return (
    <div ref={ref} className="diagram-tools" hidden={!expanded}>
      <button aria-label="Zoom out diagram" onClick={() => void zoomOut()}>
        <Minus />
      </button>
      <button aria-label="Fit diagram" onClick={() => void fitView(fit)}>
        <Scan />
      </button>
      <button aria-label="Zoom in diagram" onClick={() => void zoomIn()}>
        <Plus />
      </button>
    </div>
  );
}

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

  const [expanded, expand] = useState(false);
  const section = useRef<HTMLElement>(null);
  function toggle() {
    expand(!expanded);
    requestAnimationFrame(() => {
      const drawer = section.current?.closest('.study-drawer');
      if (drawer) drawer.scrollTop = 0;
    });
  }
  const canvasHeight = Math.min(540, Math.max(260, layout.height + 32));
  const heading = diagram.kind === 'flowchart' ? 'Flowchart' : 'Concept map';

  return (
    <section
      ref={section}
      className={'lesson-block diagram-block' + (expanded ? ' expanded' : '')}
      aria-label={heading}
      onKeyDown={(e) => {
        if (expanded && e.key === 'Escape') {
          e.preventDefault();
          expand(false);
        }
      }}
    >
      <ReactFlowProvider key={expanded ? 'expanded' : 'inline'}>
        <div className="lesson-section-head">
          <h4>{heading}</h4>
          <DiagramTools expanded={expanded} />
          <button className="expand-diagram" aria-expanded={expanded} onClick={toggle}>
            {expanded ? <Minimize2 /> : <Maximize2 />} {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>

        <div className="lesson-canvas" style={{ height: canvasHeight }}>
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => setSelectedId(node.id)}
            fitView
            fitViewOptions={fit}
            minZoom={0.15}
            maxZoom={2}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            zoomOnDoubleClick={false}
            zoomOnScroll={false}
            panOnDrag={expanded}
            zoomOnPinch={expanded}
            preventScrolling={false}
          >
            <Background color="var(--line)" gap={18} />
          </ReactFlow>
        </div>
      </ReactFlowProvider>
      <p className="lesson-hint">Select a step to see the supporting text.</p>
      <div className="lesson-node-chips" role="group" aria-label="Diagram steps">
        {diagram.nodes.map((node) => (
          <button
            key={node.id}
            type="button"
            dir="auto"
            aria-pressed={selectedNode?.id === node.id}
            className={'lesson-chip' + (selectedNode?.id === node.id ? ' active' : '')}
            onClick={() => setSelectedId(node.id)}
          >
            {node.label}
          </button>
        ))}
      </div>

      {selectedNode && (
        <div className="lesson-node-detail" role="region" aria-label={selectedNode.label}>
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
