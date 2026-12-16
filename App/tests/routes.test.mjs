import assert from 'node:assert/strict';
import test from 'node:test';
import { createNode, reviseNode } from '../src/domain.ts';
import { nodeRoute, parseNodeRoute, resolveNodeLink } from '../src/routes.ts';
import { makeInitialVault } from '../src/seed.ts';
import { referencePack } from '../scripts/reference-pack.ts';

test('node addresses round-trip, and an invalid version never becomes an unpinned address', () => {
  for (const id of ['PA000001', 'PAA00000', 'SAZ99999']) {
    for (const version of [null, 1, 42]) assert.deepEqual(parseNodeRoute(nodeRoute(id, version)), { id, version });
  }
  for (const hash of ['#main-content', '#/node/PA000000', '#/node/ZZ000001', '#/node/%E0%A4%A',
    '#/node/PA000001/v0', '#/node/PA000001/v-1', '#/node/PA000001/v9007199254740992']) {
    assert.equal(parseNodeRoute(hash), null, hash);
  }
});

test('old IDs follow moves only when unpinned, and only in a build that contains those records', () => {
  const full = referencePack(false);
  const demo = referencePack(true);
  const vault = makeInitialVault();
  const follow = (pack, version) => resolveNodeLink({ id: 'EA000001', version }, vault, [...pack.index, ...pack.archived], pack.aliases);
  assert.equal(follow(full, null).route.id, 'CB000003');
  for (const version of [1, 2]) {
    const offer = follow(full, version);
    assert.equal(offer.kind, 'offer');
    assert.deepEqual(offer.route, { id: 'EA000001', version });
  }
  assert.equal(follow(full, 3).kind, 'missing');
  assert.deepEqual(demo.archived, []);
  assert.deepEqual(demo.aliases, []);
  for (const version of [null, 1, 2]) assert.equal(follow(demo, version).kind, 'missing');
});

test('a live local record takes precedence over a bundled alias and its pins remain exact', () => {
  const vault = makeInitialVault();
  const node = createNode(vault, 'EA');
  vault.nodes.push(node, reviseNode(node));
  const resolve = version => resolveNodeLink({ id: node.id, version }, vault, [], [{ legacyId: node.id, canonicalId: 'CB000003' }]);
  assert.deepEqual(resolve(null), { kind: 'open', route: { id: node.id, version: null } });
  assert.deepEqual(resolve(1), { kind: 'open', route: { id: node.id, version: 1 } });
  assert.deepEqual(resolve(3), { kind: 'missing', route: { id: node.id, version: 3 }, latest: 2 });
});
