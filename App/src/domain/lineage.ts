import type { Claim, Diagnostic, GlossaryEntry, Vault, VaultNode } from '../model.ts';
import { sameRecord } from './equality.ts';
import { historiesById } from './revisions.ts';
import { modelIdentity, modelTokens, claimMateriallyChanged, claimContextForEntry, lineageClaims } from './claims.ts';

/** Later edits preserve AI origin and model history. Human acceptance is recorded separately. */
export function aiLineageDiagnostics(
  history: (VaultNode | GlossaryEntry)[],
  collection: string,
  indices: Map<string, number>,
  staleSet?: Set<string>,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const byLocation = new Map<string, Claim>();
  const byLocationContext = new Map<string, string>();
  const byLocationModels = new Map<string, Set<string>>();
  const byText = new Map<string, Claim>();
  const previousClaims = new Map<string, Claim>();
  const previousAccepted = new Map<string, { claim: Claim; context: string }>();
  for (const entry of history) {
    const claims = lineageClaims(entry);
    for (const { key, path, claim } of claims) {
      // Identical wording can have independent human provenance already present
      // at this field; only newly introduced/moved text inherits another field.
      const previous = previousClaims.get(key);
      const text = claim.text?.trim();
      const inherited =
        byLocation.get(key) ?? (text && previous?.text?.trim() !== text ? byText.get(text) : undefined);
      const priorModels = byLocationModels.get(key);
      // A later revision may drop or reword a model's parenthetical description, never the model itself.
      const currentModels = new Set(modelTokens(claim.modelVersion).map(modelIdentity));
      const droppedModel = priorModels ? [...priorModels].some((m) => !currentModels.has(modelIdentity(m))) : false;
      if (
        inherited &&
        (claim.origin !== 'ai-inferred' ||
          (inherited.modelVersion.trim() && !claim.modelVersion.trim()) ||
          droppedModel)
      ) {
        const message = droppedModel
          ? 'AI-derived claim lineage cannot remove or overwrite prior model attribution; retain or append replacement model provenance (e.g. "prior-model -> new-model").'
          : 'AI-derived claim lineage cannot be removed in a later revision. Retain AI origin and model provenance; record human acceptance separately.';
        diagnostics.push({
          severity: 'error',
          path: `${collection}[${indices.get(entry.revisionId)}].${path}`,
          message,
        });
      }
      if (claim.origin === 'ai-inferred' && claim.text?.trim() && claim.acceptedBy.trim()) {
        const currentContext = claimContextForEntry(entry, path);
        const priorAcc = previousAccepted.get(key);
        const prevLoc = byLocation.get(key);
        const prevLocCtx = byLocationContext.get(key) ?? '';
        if (
          prevLoc &&
          prevLoc.acceptedBy.trim() === claim.acceptedBy.trim() &&
          claimMateriallyChanged(prevLoc, claim, prevLocCtx, currentContext)
        ) {
          staleSet?.add(`${entry.revisionId}:${path}`);
          diagnostics.push({
            severity: 'warning',
            path: `${collection}[${indices.get(entry.revisionId)}].${path}`,
            message: 'AI-inferred claim changed since prior acceptance; renewed human acceptance is required.',
          });
        } else if (
          !prevLoc &&
          priorAcc &&
          priorAcc.claim.acceptedBy.trim() === claim.acceptedBy.trim() &&
          claimMateriallyChanged(priorAcc.claim, claim, priorAcc.context, currentContext)
        ) {
          staleSet?.add(`${entry.revisionId}:${path}`);
          diagnostics.push({
            severity: 'warning',
            path: `${collection}[${indices.get(entry.revisionId)}].${path}`,
            message: 'AI-derived claim lineage changed since prior acceptance; renewed human acceptance is required.',
          });
        }
      }
    }
    for (const { key, path, claim } of claims) {
      const ctx = claimContextForEntry(entry, path);
      previousClaims.set(key, claim);
      if (claim.origin === 'ai-inferred') {
        byLocation.set(key, claim);
        byLocationContext.set(key, ctx);
        const models = byLocationModels.get(key) ?? new Set<string>();
        for (const token of modelTokens(claim.modelVersion)) models.add(token);
        if (models.size) byLocationModels.set(key, models);
        if (claim.text?.trim()) byText.set(claim.text.trim(), claim);
        if (claim.acceptedBy.trim()) previousAccepted.set(key, { claim, context: ctx });
      }
    }
  }
  return diagnostics;
}

export function findStaleAcceptedClaims(vault: Vault): Set<string> {
  const staleSet = new Set<string>();
  for (const [collection, records] of [
    ['nodes', vault.nodes],
    ['glossary', vault.glossary],
  ] as const) {
    const indices = new Map(records.map((entry, index) => [entry.revisionId, index]));
    for (const history of historiesById<VaultNode | GlossaryEntry>(records).values()) {
      aiLineageDiagnostics(history, collection, indices, staleSet);
    }
  }
  return staleSet;
}

export interface ClaimDecisionHistoryItem {
  version: number;
  acceptedBy: string;
  text: string | null;
  unknownReason: string;
  sourceIds: string[];
  modelVersion: string;
  createdAt: string;
}

export function getClaimAcceptanceHistory(
  vault: Vault,
  entityType: 'node' | 'glossary',
  entityId: string,
): Map<string, ClaimDecisionHistoryItem[]> {
  const result = new Map<string, ClaimDecisionHistoryItem[]>();
  const history = (
    entityType === 'node'
      ? vault.nodes.filter((n) => n.id === entityId)
      : vault.glossary.filter((g) => g.id === entityId)
  ).sort((a, b) => a.version - b.version);
  for (const rev of history) {
    for (const { key, claim } of lineageClaims(rev)) {
      if (!claim.acceptedBy.trim()) continue;
      const list = result.get(key) ?? [];
      const prev = list[list.length - 1];
      if (
        !prev ||
        prev.acceptedBy !== claim.acceptedBy ||
        prev.text !== claim.text ||
        !sameRecord(prev.sourceIds, claim.sourceIds)
      ) {
        list.push({
          version: rev.version,
          acceptedBy: claim.acceptedBy,
          text: claim.text,
          unknownReason: claim.unknownReason,
          sourceIds: [...claim.sourceIds],
          modelVersion: claim.modelVersion,
          createdAt: rev.createdAt,
        });
        result.set(key, list);
      }
    }
  }
  return result;
}
