import type { Diagnostic, GlossaryEntry, TaxonomyProposal, Vault, VaultNode } from '../../model.ts';
import { historiesById } from '../revisions.ts';
import { aiLineageDiagnostics } from '../lineage.ts';

/** Check the append-only timeline in version order, preserving original source indices for messages. */
function checkTimeline(
  history: readonly { version: number; createdAt: string }[],
  path: string,
  label: string,
  error: (path: string, message: string) => void,
) {
  if (history.some((entry, i) => entry.version !== i + 1)) {
    error(path, `Revision history for ${label} must contain each version from 1 exactly once.`);
  }
  if (history.some((entry, i) => i > 0 && Date.parse(entry.createdAt) < Date.parse(history[i - 1].createdAt))) {
    error(path, `Revision timestamps for ${label} must not run backwards.`);
  }
}

export function checkRevisionHistories(vault: Vault, diagnostics: Diagnostic[], staleSet: Set<string>) {
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const seen = new Set<string>();
  for (const [collection, records] of [
    ['nodes', vault.nodes],
    ['glossary', vault.glossary],
  ] as const) {
    const indices = new Map(records.map((entry, index) => [entry.revisionId, index]));
    records.forEach((item, index) => {
      if (seen.has(item.revisionId))
        error(`${collection}[${index}].revisionId`, 'Revision identifiers must be globally unique.');
      seen.add(item.revisionId);
    });
    for (const [id, history] of historiesById<VaultNode | GlossaryEntry>(records)) {
      checkTimeline(history, collection, id, error);
      diagnostics.push(...aiLineageDiagnostics(history, collection, indices, staleSet));
    }
  }
  return seen;
}

export function checkTaxonomyHistory(taxonomy: TaxonomyProposal[], seen: Set<string>, diagnostics: Diagnostic[]) {
  const error = (path: string, message: string) => diagnostics.push({ severity: 'error', path, message });
  const warning = (path: string, message: string) => diagnostics.push({ severity: 'warning', path, message });
  taxonomy.forEach((proposal, index) => {
    if (seen.has(proposal.revisionId))
      error(`taxonomyProposals[${index}].revisionId`, 'Revision identifiers must be globally unique.');
    seen.add(proposal.revisionId);
    if (proposal.state !== 'proposed' && !proposal.reviewedBy.trim())
      warning(
        `taxonomyProposals[${index}].reviewedBy`,
        'Accepted or rejected taxonomy proposals need a recorded human reviewer.',
      );
  });
  for (const [id, history] of historiesById(taxonomy)) {
    checkTimeline(history, 'taxonomyProposals', `taxonomy proposal ${id}`, error);
  }
}
