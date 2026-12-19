import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { reviewDashboard, reviewPage, queueLabels } from '../src/components/catalog/reviewQueue.ts';
import { connectionLayout, directConnections, directions, graphEdges, layout, nearestNode } from '../src/components/graph/layout.ts';
import { reviseNode } from '../src/domain.ts';
import { makeDemoNodes, makeInitialVault } from '../src/seed.ts';

const reference = () =>
  JSON.parse(readFileSync(new URL('../data/human-vault-knowledge-base.json', import.meta.url), 'utf8')).vault;

test('Review decisions reconcile with the full reference queue, including the last page of every scope', () => {
  const { counts, rows, audit } = reviewDashboard(reference());
  assert.equal(counts.all, audit.unacceptedAiClaims + audit.unacceptedGlossaryAiClaims +
    audit.proposedGlossaryCount + audit.pendingTaxonomyCount);
  assert.equal(counts.all, 1513);
  assert.equal(counts['glossary-ai'], 139);
  for (const scope of Object.keys(queueLabels)) {
    const state = { scope, query: '', page: 1 };
    const first = reviewPage(rows, state);
    assert.equal(first.tasks, counts[scope]);
    if (scope === 'glossary-ai') assert.equal(first.total, 136);
    if (scope === 'warnings') assert.ok(first.total > 120);
    const seen = new Set();
    for (let page = 1; page <= first.pages; page++) {
      const result = reviewPage(rows, { ...state, page });
      assert.equal(result.start, seen.size);
      assert.ok(result.items.length <= 20);
      for (const row of result.items) seen.add(row);
    }
    assert.equal(seen.size, first.total);
    assert.equal(reviewPage(rows, { ...state, page: first.pages + 1 }).page, first.pages);
  }
});

test('Queue search includes citation references, claim paths and diagnostic paths without changing the order of the input', () => {
  const vault = reference();
  const { rows } = reviewDashboard(vault);
  const original = rows.slice();
  const get = (scope, query, sort) => reviewPage(rows, { scope, query, sort, page: 1 });
  const node = vault.nodes.find(n => n.id === 'PB000002');
  const source = node.summary.sourceIds[0];
  assert.ok(source);
  assert.equal(get('sources', ' ' + source.toUpperCase() + ' ').items[0].id, source);
  assert.ok(get('node-ai', source).items.some(row => row.id === node.id));
  assert.ok(get('node-ai', 'summary').total > 0);
  assert.equal(get('warnings', 'glossary[0].definition').items[0].id, 'glossary[0].definition');
  assert.equal(get('terms', 'no-possible-match').total, 0);
  const most = get('node-ai', '', 'most').items;
  assert.ok(most.every((row, i) => !i || row.count <= most[i - 1].count));
  assert.ok(get('node-ai', '', 'fewest').items[0].count < most[0].count);
  assert.deepEqual(rows, original);
});

test('Review progress excludes confirmed citations and puts a discrepancy first, even after a recheck', () => {
  const vault = reference();
  const [, matched, flagged] = vault.sources;
  // PE000001's author recorded checking its source, so one source starts out confirmed.
  const confirmed = vault.sources.filter(source => source.verifiedBy).length;
  assert.equal(confirmed, 1);
  const check = (source, outcome, day) => ({
    id: 'test-check-' + day, sourceId: source.id, checkedBy: 'Test reviewer',
    checkedOn: '2026-01-0' + day, outcome, notes: 'Isolated dashboard fixture',
  });
  vault.sourceChecks = [check(matched, 'matched', 1), check(flagged, 'mismatch', 2), check(flagged, 'matched', 3)];
  const { counts, checked, flagged: discrepancies, rows } = reviewDashboard(vault);
  assert.equal(checked, confirmed + 1);
  assert.equal(discrepancies, 1);
  assert.equal(counts.sources, vault.sources.length - confirmed - 1);
  assert.equal(counts.all, 1513);
  const state = { scope: 'sources', page: 1, query: '' };
  assert.equal(reviewPage(rows, state).items[0].target.id, flagged.id);
  assert.equal(reviewPage(rows, { ...state, query: matched.id }).total, 0);
});

test('Graph links keep pinned titles and revisions while incoming links open the referencing record', () => {
  const vault = makeDemoNodes(makeInitialVault());
  const [base, child] = vault.nodes;
  const latest = { ...reviseNode(base), title: 'Updated record' };
  vault.nodes.push(latest);
  child.dependencies[0].version = base.version;
  const nodes = [latest, child];
  const [link] = directConnections(graphEdges(vault, nodes, true, true), child.id);
  assert.equal(link.title, base.title);
  assert.equal(link.version, 1);
  const [incoming] = directConnections(graphEdges(vault, nodes, true, true), latest.id);
  assert.equal(incoming.id, child.id);
  assert.equal(incoming.version, null);
  assert.equal(incoming.pin, 1);
  assert.deepEqual(directConnections(graphEdges(vault, [child], true, true), child.id), []);
  assert.deepEqual(directConnections(graphEdges(vault, nodes, false, true), latest.id), []);
  child.dependencies[0].version = 9;
  assert.deepEqual(graphEdges(vault, nodes, true, true), []);
  child.dependencies[0].version = null;
  assert.equal(directConnections(graphEdges(vault, nodes, true, false), child.id)[0].title, latest.title);
});

test('Reciprocal improvement links share a card and temporary layouts leave saved positions intact', () => {
  const vault = makeDemoNodes(makeInitialVault());
  const [base, child] = vault.nodes;
  const saved = structuredClone(vault.positions);
  base.dependencies.push({ type: 'improves', nodeId: child.id, version: null });
  const links = directConnections(graphEdges(vault, vault.nodes, true, true), child.id);
  assert.deepEqual(links.map(link => link.relation).sort(), ['Improved by', 'Prerequisite']);
  assert.equal(directConnections(graphEdges(vault, vault.nodes, false, true), child.id).length, 1);
  const points = connectionLayout(child.id, links);
  assert.equal(Object.keys(points).length, 2);
  assert.ok(points[base.id].x < points[child.id].x);
  assert.deepEqual(vault.positions, saved);
});

test('Arrow navigation prefers nearby aligned cards and stops at the edge of the visible graph', () => {
  const { nodes } = makeDemoNodes(makeInitialVault());
  const [base, child] = nodes;
  const points = layout(nodes);
  points.below = { x: points[base.id].x + 5, y: points[base.id].y + 210 };
  assert.equal(nearestNode(points, base.id, directions.ArrowRight), child.id);
  assert.equal(nearestNode(points, child.id, directions.ArrowLeft), base.id);
  assert.equal(nearestNode(points, base.id, directions.ArrowDown), 'below');
  assert.equal(nearestNode(points, base.id, directions.ArrowUp), undefined);
  assert.equal(nearestNode(points, 'hidden', directions.ArrowDown), undefined);
});
