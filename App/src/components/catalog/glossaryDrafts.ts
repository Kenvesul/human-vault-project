import { emptyClaim } from '../../domain';
import type { GlossaryEntry, TaxonomyProposal, Vault } from '../../model';

export function glossaryDraft(vault: Vault, entry?: GlossaryEntry): GlossaryEntry {
  if (entry) {
    return {
      ...structuredClone(entry),
      revisionId: crypto.randomUUID(),
      version: entry.version + 1,
      createdAt: new Date().toISOString(),
      changeNote: '',
      state: 'proposed',
      reviewedBy: '',
    };
  }
  const serial = Math.max(0, ...vault.glossary.map(item => Number(item.id.slice(2)))) + 1;
  return {
    id: `G-${String(serial).padStart(5, '0')}`,
    revisionId: crypto.randomUUID(),
    version: 1,
    name: '',
    category: 'Material',
    definition: emptyClaim(),
    aliases: [],
    regionalVariants: [],
    substitutions: [],
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: new Date().toISOString(),
    changeNote: 'Initial glossary proposal',
  };
}

export function taxonomyDraft(proposal?: TaxonomyProposal): TaxonomyProposal {
  if (proposal) {
    return {
      ...structuredClone(proposal),
      revisionId: crypto.randomUUID(),
      version: proposal.version + 1,
      createdAt: new Date().toISOString(),
      reviewNote: '',
    };
  }
  return {
    id: `tax-${crypto.randomUUID()}`,
    revisionId: crypto.randomUUID(),
    version: 1,
    kind: 'tag',
    value: '',
    rationale: '',
    proposer: '',
    state: 'proposed',
    reviewedBy: '',
    reviewNote: '',
    createdAt: new Date().toISOString(),
  };
}

export function pendingGlossaryClaims(entry: GlossaryEntry, stale: ReadonlySet<string>) {
  const claims = [
    { path: 'definition', label: 'definition', claim: entry.definition },
    ...entry.substitutions.map((claim, index) => ({
      path: `substitutions[${index}]`, label: `substitution ${index + 1}`, claim,
    })),
  ];
  return claims.filter(({ claim, path }) => claim.origin === 'ai-inferred' && claim.text?.trim()
    && (!claim.acceptedBy.trim() || stale.has(`${entry.revisionId}:${path}`)));
}
