import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutDiagram, NODE_HEIGHT, NODE_WIDTH } from '../components/lesson/layout';

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

test('layoutDiagram handles empty input cleanly', () => {
  const result = layoutDiagram('flowchart', [], []);
  assert.deepEqual(result, { nodes: [], edges: [], width: 0, height: 0 });
});

test('layoutDiagram layers branching flowcharts top-to-bottom without overlapping nodes', () => {
  const result = layoutDiagram(
    'flowchart',
    [
      { id: 'a', label: 'Start' },
      { id: 'b', label: 'Left branch' },
      { id: 'c', label: 'Right branch' },
      { id: 'd', label: 'End' },
    ],
    [
      { id: 'e1', from: 'a', to: 'b', label: null },
      { id: 'e2', from: 'a', to: 'c', label: null },
      { id: 'e3', from: 'b', to: 'd', label: null },
      { id: 'e4', from: 'c', to: 'd', label: null },
    ],
  );

  const byId = new Map(result.nodes.map((n) => [n.id, n]));
  assert.equal(byId.get('a')!.layer, 0);
  assert.equal(byId.get('b')!.layer, 1);
  assert.equal(byId.get('c')!.layer, 1);
  assert.equal(byId.get('d')!.layer, 2);
  assert.ok(byId.get('a')!.y < byId.get('b')!.y);
  assert.ok(byId.get('b')!.y < byId.get('d')!.y);
  assert.ok(result.width >= NODE_WIDTH * 2);
  assert.ok(result.height >= NODE_HEIGHT * 3);

  for (let i = 0; i < result.nodes.length; i++) {
    assert.equal(result.nodes[i].width, NODE_WIDTH);
    assert.equal(result.nodes[i].height, NODE_HEIGHT);
    for (let j = i + 1; j < result.nodes.length; j++) {
      assert.equal(overlaps(result.nodes[i], result.nodes[j]), false);
    }
  }
});

test('layoutDiagram handles cycles and disconnected nodes without overlaps', () => {
  const cyclic = layoutDiagram(
    'flowchart',
    [
      { id: 'n1', label: 'One' },
      { id: 'n2', label: 'Two' },
      { id: 'n3', label: 'Three' },
      { id: 'n4', label: 'Isolated' },
    ],
    [
      { id: 'e1', from: 'n1', to: 'n2', label: null },
      { id: 'e2', from: 'n2', to: 'n1', label: 'loop' },
      { id: 'e3', from: 'n2', to: 'n3', label: null },
    ],
  );
  assert.equal(cyclic.nodes.length, 4);
  for (let i = 0; i < cyclic.nodes.length; i++) {
    for (let j = i + 1; j < cyclic.nodes.length; j++) {
      assert.equal(overlaps(cyclic.nodes[i], cyclic.nodes[j]), false);
    }
  }
});

test('layoutDiagram arranges concept maps in balanced non-overlapping rows', () => {
  const map = layoutDiagram(
    'concept_map',
    [
      { id: 'c1', label: 'A' },
      { id: 'c2', label: 'B' },
      { id: 'c3', label: 'C' },
      { id: 'c4', label: 'D' },
      { id: 'c5', label: 'E' },
      { id: 'c6', label: 'F' },
    ],
    [],
  );
  assert.equal(map.nodes.length, 6);
  assert.equal(new Set(map.nodes.map((n) => n.layer)).size, 2);
  for (let i = 0; i < map.nodes.length; i++) {
    for (let j = i + 1; j < map.nodes.length; j++) {
      assert.equal(overlaps(map.nodes[i], map.nodes[j]), false);
    }
  }
});
