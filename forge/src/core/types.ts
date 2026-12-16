/**
 * Shared types for Human Vault Forge.
 * Type-only module: Node strips it at runtime, so import it with `import type`.
 */

export type Role = 'agent' | 'human' | 'auditor' | 'system';
export type HazardLevel = 'none' | 'elevated' | 'critical';
export type Verdict = 'supports' | 'refutes' | 'insufficient';
export type ChallengeKind =
  | 'factual'          // the claim is false
  | 'source-mismatch'  // the cited source does not say this
  | 'unsupported'      // no cited source supports it
  | 'unsafe'           // following it could hurt someone, or a needed warning is missing
  | 'ambiguous'        // two competent readers would act differently
  | 'license'          // text copied from a source that forbids reuse
  | 'originality'      // close paraphrase of a source
  | 'scope';           // belongs to another node or field

export type ClaimStatus =
  | 'accepted'          // a verified human accepted the current revision
  | 'rejected'          // a verified human rejected the current revision
  | 'withdrawn'
  | 'audit-false'       // a revealed audit claim that was planted false
  | 'unknown'           // explicit unknown: research may fill it
  | 'refuted'           // a factual or source challenge was upheld, or agents refute it
  | 'needs-revision'    // a non-factual challenge was upheld
  | 'contested'         // an open challenge awaits resolution
  | 'ready-for-human'   // quorum of independent agent support, no open problems
  | 'corroborating'     // some independent support, quorum not met
  | 'proposed';         // nobody independent has checked it

/** One line of the ledger. `id` is the SHA-256 of the canonical event without `id` and `sig`. */
export interface ForgeEvent {
  v: 1;
  id: string;
  run: string;
  seq: number;
  ts: string;
  type: string;
  parents: string[];
  payload: any;
  sig: string;
}

export interface RunInfo {
  id: string;
  role: Role;
  model: string;
  family: string;
  harness: string;
  name: string;
  purpose: string;
  publicKey: string;
  keyId?: string;
  /** For human and auditor runs: the public key matches a registered key in keys/humans. */
  verified: boolean;
  startedAt: string;
  events: number;
}

export interface Evidence {
  sourceId: string;
  locator?: string;
  /** Short passage (≤ 300 characters) read in the source. Never invented. */
  quote?: string;
}

export interface Fact {
  property: string;
  /** Glossary or node id the fact is about, when it is not the claim's subject (e.g. copper's melting point). */
  about?: string;
  min?: number;
  max?: number;
  value?: number;
  unit: string;
  conditions?: string;
}

export interface NormalizedFact extends Fact {
  siMin?: number;
  siMax?: number;
  dimension?: string;
  problem?: string;
}

export interface Verification {
  run: string;
  rev: number;
  verdict: Verdict;
  /** Verifier's probability that the claim is true and would survive expert human review. */
  p: number;
  note: string;
  evidence: Evidence[];
  ts: string;
  eventId: string;
}

export interface ChallengeResponse { run: string; text: string; ts: string }
export interface ChallengeResolution { run: string; outcome: 'upheld' | 'dismissed'; rationale: string; ts: string }

export interface Challenge {
  id: string;
  claimId: string;
  rev: number;
  run: string;
  kind: ChallengeKind;
  argument: string;
  evidence: Evidence[];
  ts: string;
  responses: ChallengeResponse[];
  resolution?: ChallengeResolution;
}

export interface ClaimRevision {
  rev: number;
  text: string | null;
  unknownReason: string;
  sourceIds: string[];
  evidence: Evidence[];
  by: string;
  ts: string;
  reason: string;
}

export interface Ruling { run: string; reviewer: string; ruling: 'accept' | 'reject'; note: string; rev: number; ts: string }
export interface RedTeamPass { run: string; rev: number; note: string; ts: string }

export interface ClaimRec {
  id: string;
  subject: string;
  path: string;
  kind: string;
  context: string;
  text: string | null;
  unknownReason: string;
  sourceIds: string[];
  evidence: Evidence[];
  facts: NormalizedFact[];
  factsBy?: string;
  origin: 'ai-inferred' | 'human' | 'legacy';
  proposedBy: string;
  /** Model credited with the text: the proposing run's model, or the legacy model of imported claims. */
  attributedModel: string;
  legacy?: Record<string, string>;
  createdAt: string;
  rev: number;
  history: ClaimRevision[];
  verifications: Verification[];
  challengeIds: string[];
  redTeam: RedTeamPass[];
  withdrawn?: { run: string; reason: string; ts: string };
  ruling?: Ruling;
  audit?: { label?: 'true' | 'false'; revealedBy?: string };
}

export interface Resource { glossaryId: string; quantity?: string; unit?: string }
export interface Dependency { nodeId: string; type: 'prerequisite' | 'improves' }

export interface NodeRec {
  id: string;
  version: number;
  title: string;
  branch: string;
  epoch: string;
  tags: string[];
  deps: Dependency[];
  inputs: Resource[];
  outputs: Resource[];
  tools: string[];
  hazard: { level: HazardLevel; reason: string };
  origin: string;
  frontierKey?: string;
  registeredBy: string;
  ts: string;
  revisions: { run: string; reason: string; ts: string }[];
}

export interface TermRec {
  id: string;
  name: string;
  category: 'Material' | 'Tool' | 'Process' | 'Concept';
  aliases: string[];
  registeredBy: string;
  ts: string;
}

export interface SourceCheck {
  run: string;
  verdict: 'match' | 'partial' | 'mismatch' | 'not-found' | 'unreachable';
  method: string;
  note: string;
  observed?: Record<string, unknown>;
  ts: string;
}

export interface SourceRec {
  id: string;
  title: string;
  url: string;
  kind: string;
  authors: string;
  locator: string;
  license: string;
  rights: string;
  doi?: string;
  isbn?: string;
  counterpartOf?: string[];
  notes: string;
  registeredBy: string;
  ts: string;
  checks: SourceCheck[];
}

export interface Lease { taskId: string; run: string; until: number; ts: string }
export interface Completion { run: string; kind: string; target: string; outcome: string; note: string; ts: string }
export interface Rejection { eventId: string; run: string; type: string; reason: string }
export interface Note { run: string; text: string; about?: string; tags: string[]; ts: string; eventId: string }
export interface CodeChange { run: string; summary: string; commit?: string; files: string[]; tests?: string; ts: string }
export interface Ratification { run: string; reviewer: string; files: Record<string, string>; note: string; ts: string }

export interface ForgeState {
  runs: Map<string, RunInfo>;
  nodes: Map<string, NodeRec>;
  terms: Map<string, TermRec>;
  sources: Map<string, SourceRec>;
  claims: Map<string, ClaimRec>;
  /** Claims indexed by subject id. */
  bySubject: Map<string, string[]>;
  /** subject#path → claim id, so the same field is never claimed twice. */
  byKey: Map<string, string>;
  challenges: Map<string, Challenge>;
  leases: Map<string, Lease>;
  completions: Map<string, Completion[]>;
  audit: { commitments: Set<string>; revealed: Map<string, { label: 'true' | 'false'; run: string }> };
  notes: Note[];
  codeChanges: CodeChange[];
  ratifications: Ratification[];
  rejections: Rejection[];
  eventCount: number;
  lastTs: string;
  /** Incremented on every applied event; used to memoise derived views. */
  version: number;
}

export interface HumanKey { keyId: string; name: string; publicKey: string; orcid?: string; createdAt: string }

export interface ForgeConfig {
  quorum: { supports: number; distinctFamilies: number; hazardExtraSupports: number; refutes: number; criticalNeedsRedTeam: boolean };
  independence: { requireDifferentRun: boolean; requireDifferentModel: boolean };
  leases: { minutes: number };
  calibration: { minSamples: number };
  consistency: { duplicateJaccard: number; relativeTolerance: number };
  hv: { knowledgeBase: string; excludedNodes: string };
  protectedFiles: string[];
}

export interface Problem { severity: 'error' | 'warning' | 'info'; code: string; message: string; ref?: string }
