import { createNode } from './domain.ts';
import { SCHEMA_VERSION } from './model.ts';
import type { Vault } from './model.ts';

/** Empty by design: sample procedures must never masquerade as validated science. */
export function makeInitialVault(): Vault {
  return { schemaVersion: SCHEMA_VERSION, workspaceId: crypto.randomUUID(), revision: 0, updatedAt: new Date().toISOString(), nodes: [], glossary: [], sources: [], reviews: [], positions: {} };
}

/** Optional neutral graph example. Every knowledge claim remains explicitly unknown. */
export function makeDemoNodes(vault: Vault): Vault {
  const next = structuredClone(vault);
  const capture = createNode(next); capture.title = 'Example: capture a research question'; capture.changeNote = 'Optional interface example; contains no procedure or verified scientific claims'; next.nodes.push(capture);
  const investigate = createNode(next); investigate.title = 'Example: investigate supporting sources'; investigate.dependencies = [{ nodeId: capture.id, version: null, type: 'prerequisite' }]; investigate.changeNote = capture.changeNote; next.nodes.push(investigate);
  next.positions[capture.id] = { x: 100, y: 160 }; next.positions[investigate.id] = { x: 420, y: 160 }; next.updatedAt = new Date().toISOString();
  return next;
}
