import type { GlossaryEntry, SourceRecord, VaultNode } from '../model.ts';

export function collectSourceIds(nodes: VaultNode[], glossary: GlossaryEntry[]): Set<string> {
  const ids = new Set<string>();
  const addClaim = (claim: { sourceIds: string[] } | undefined) => { if (claim) for (const id of claim.sourceIds) ids.add(id); };
  for (const node of nodes) {
    addClaim(node.summary); addClaim(node.outputSpecification);
    for (const r of [...node.inputs, ...node.outputs]) addClaim(r.specification);
    for (const c of [...node.safety, ...node.successCriteria]) addClaim(c);
    for (const step of node.steps) {
      addClaim(step.instructions);
      for (const cue of Object.values(step.cues)) addClaim(cue);
      for (const f of step.failures) { addClaim(f.description); addClaim(f.cause); addClaim(f.resolution); }
    }
  }
  for (const term of glossary) {
    addClaim(term.definition);
    for (const sub of term.substitutions) addClaim(sub);
  }
  return ids;
}

/**
 * Keep the international counterparts of the sources a package includes, trimmed to the sources it
 * includes. Even when a claim cites a standard directly, its links cannot expose omitted sources.
 */
export function withCounterparts(sources: SourceRecord[], included: Set<string>): SourceRecord[] {
  return sources.flatMap(source => {
    if (!source.counterpartOf) return included.has(source.id) ? [source] : [];
    const counterpartOf = source.counterpartOf.filter(id => included.has(id));
    if (counterpartOf.length) return [{ ...source, counterpartOf }];
    if (!included.has(source.id)) return [];
    const copy = { ...source };
    delete copy.counterpartOf;
    return [copy];
  });
}
