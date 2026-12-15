import type { Claim, GlossaryEntry, VaultNode } from '../../model.ts';

function remapClaimSources(claim: Claim, remap: Map<string, string>): { claim: Claim; changed: boolean } {
  if (!remap.size || !claim.sourceIds.some(id => remap.has(id))) return { claim, changed: false };
  return {
    claim: { ...claim, sourceIds: [...new Set(claim.sourceIds.map(id => remap.get(id) ?? id))] },
    changed: true,
  };
}

export function remapNodeSources(node: VaultNode, remap: Map<string, string>): { record: VaultNode; changed: boolean } {
  if (!remap.size) return { record: node, changed: false };
  let changed = false;
  const mapClaim = (c: Claim) => {
    const res = remapClaimSources(c, remap);
    if (res.changed) changed = true;
    return res.claim;
  };
  const next: VaultNode = {
    ...structuredClone(node),
    summary: mapClaim(node.summary),
    outputSpecification: mapClaim(node.outputSpecification),
    inputs: node.inputs.map(r => ({ ...r, specification: mapClaim(r.specification) })),
    outputs: node.outputs.map(r => ({ ...r, specification: mapClaim(r.specification) })),
    safety: node.safety.map(mapClaim),
    successCriteria: node.successCriteria.map(mapClaim),
    steps: node.steps.map(s => ({
      ...s,
      instructions: mapClaim(s.instructions),
      cues: Object.fromEntries(Object.entries(s.cues).map(([k, v]) => [k, v ? mapClaim(v) : v])),
      failures: s.failures.map(f => ({
        ...f,
        description: mapClaim(f.description),
        cause: mapClaim(f.cause),
        resolution: mapClaim(f.resolution),
      })),
    })),
  };
  return { record: changed ? next : node, changed };
}

export function remapGlossarySources(entry: GlossaryEntry, remap: Map<string, string>): { record: GlossaryEntry; changed: boolean } {
  if (!remap.size) return { record: entry, changed: false };
  let changed = false;
  const mapClaim = (c: Claim) => {
    const res = remapClaimSources(c, remap);
    if (res.changed) changed = true;
    return res.claim;
  };
  const next: GlossaryEntry = {
    ...structuredClone(entry),
    definition: mapClaim(entry.definition),
    substitutions: entry.substitutions.map(mapClaim),
  };
  return { record: changed ? next : entry, changed };
}
