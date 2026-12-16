import type { ForgeConfig, ForgeState } from '../core/types.ts';
import { familyOf } from './identity.ts';

/**
 * Calibration: how well each model's stated probabilities match ground truth.
 * Ground truth comes only from outside the agents: verified human rulings and revealed audit
 * claims. Agent agreement never counts as truth, so models cannot raise their weight by
 * agreeing with each other.
 */

export interface Truth { truth: boolean; rev: number | null; source: 'human' | 'audit' }

export function groundTruth(st: ForgeState): Map<string, Truth> {
  const out = new Map<string, Truth>();
  for (const c of st.claims.values()) {
    if (c.audit?.label) out.set(c.id, { truth: c.audit.label === 'true', rev: null, source: 'audit' });
    else if (c.ruling) out.set(c.id, { truth: c.ruling.ruling === 'accept', rev: c.ruling.rev, source: 'human' });
  }
  return out;
}

export interface ModelScore {
  model: string;
  family: string;
  runs: number;
  verifications: number;
  graded: number;
  brier: number | null;
  logLoss: number | null;
  accuracy: number | null;
  auditSeen: number;
  auditCaught: number;
  falseAlarms: number;
  challenges: number;
  challengesUpheld: number;
  proposedRuled: number;
  proposedAccepted: number;
  weight: number;
}

export interface CalibrationReport { models: ModelScore[]; weights: Map<string, number>; truths: number }

export function calibrate(st: ForgeState, cfg: ForgeConfig): CalibrationReport {
  const truths = groundTruth(st);
  const scores = new Map<string, ModelScore & { _brier: number; _log: number; _correct: number; _decided: number; _runs: Set<string> }>();
  const get = (model: string) => {
    let m = scores.get(model);
    if (!m) {
      m = { model, family: familyOf(model), runs: 0, verifications: 0, graded: 0, brier: null, logLoss: null, accuracy: null, auditSeen: 0, auditCaught: 0, falseAlarms: 0,
        challenges: 0, challengesUpheld: 0, proposedRuled: 0, proposedAccepted: 0, weight: 1, _brier: 0, _log: 0, _correct: 0, _decided: 0, _runs: new Set() };
      scores.set(model, m);
    }
    return m;
  };
  for (const r of st.runs.values()) if (r.role === 'agent') get(r.model)._runs.add(r.id);
  for (const c of st.claims.values()) {
    const t = truths.get(c.id);
    for (const v of c.verifications) {
      const run = st.runs.get(v.run);
      if (!run || run.role !== 'agent') continue;
      const m = get(run.model);
      m.verifications++;
      if (!t || (t.rev !== null && t.rev !== v.rev)) continue;
      const y = t.truth ? 1 : 0;
      m.graded++;
      m._brier += (v.p - y) ** 2;
      const pc = Math.min(Math.max(v.p, 0.01), 0.99);
      m._log += -(y * Math.log(pc) + (1 - y) * Math.log(1 - pc));
      if (v.verdict !== 'insufficient') { m._decided++; if ((v.verdict === 'supports') === t.truth) m._correct++; }
      if (t.source === 'audit' && !t.truth) { m.auditSeen++; if (v.verdict === 'refutes') m.auditCaught++; }
      if (t.truth && v.verdict === 'refutes') m.falseAlarms++;
    }
    if (c.ruling && c.ruling.rev === c.rev) {
      const author = st.runs.get(c.history[c.history.length - 1].by);
      const model = author?.role === 'agent' ? author.model : c.attributedModel;
      const m = get(model);
      m.proposedRuled++;
      if (c.ruling.ruling === 'accept') m.proposedAccepted++;
    }
  }
  for (const ch of st.challenges.values()) {
    const run = st.runs.get(ch.run);
    if (!run || run.role !== 'agent') continue;
    const m = get(run.model);
    m.challenges++;
    if (ch.resolution?.outcome === 'upheld') m.challengesUpheld++;
  }
  const weights = new Map<string, number>();
  const models: ModelScore[] = [];
  for (const m of scores.values()) {
    const { _brier, _log, _correct, _decided, _runs, ...pub } = m;
    pub.runs = _runs.size;
    if (m.graded) { pub.brier = round(_brier / m.graded); pub.logLoss = round(_log / m.graded); }
    if (_decided) pub.accuracy = round(_correct / _decided);
    pub.weight = m.graded >= cfg.calibration.minSamples && pub.brier !== null ? round(Math.min(2, Math.max(0.25, 2 - 4 * pub.brier))) : 1;
    weights.set(m.model, pub.weight);
    models.push(pub);
  }
  models.sort((a, b) => (a.brier ?? 1) - (b.brier ?? 1) || b.graded - a.graded || b.verifications - a.verifications);
  return { models, weights, truths: truths.size };
}

const round = (x: number) => Math.round(x * 1000) / 1000;
