import type { Diagnostic } from '../../model.ts';
import { EPOCHS, MAJORS, SCHEMA_VERSION, SENSES, TAGS } from '../../model.ts';
import { NODE_ID, GLOSSARY_ID, nodeSerial } from '../revisions.ts';
import type { RecordValue } from './fields.ts';
import { safeUrl, createFieldChecks } from './fields.ts';

const ORCID_ID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const ISO_DATE_OR_TIMESTAMP = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;

function createRecordChecks(
  fields: ReturnType<typeof createFieldChecks>,
  error: (path: string, message: string) => void,
) {
  const { object, string, number, bool, enumeration, array, strings, date } = fields;
  const claim = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    if (value.text !== null && string(value.text, `${path}.text`) && !value.text.trim())
      error(`${path}.text`, 'Blank claim text must be recorded as Unknown with an explicit reason.');
    string(value.unknownReason, `${path}.unknownReason`, value.text === null);
    strings(value.sourceIds, `${path}.sourceIds`);
    enumeration(value.origin, ['human', 'ai-inferred', 'legacy'], `${path}.origin`);
    enumeration(value.confidence, ['unknown', 'low', 'medium', 'high'], `${path}.confidence`);
    if (value.confidenceRationale !== undefined) string(value.confidenceRationale, `${path}.confidenceRationale`);
    for (const key of ['contributor', 'modelVersion', 'acceptedBy']) string(value[key], `${path}.${key}`);
    if (value.acceptanceId !== undefined) string(value.acceptanceId, `${path}.acceptanceId`, true);
    if (typeof value.modelVersion === 'string' && value.modelVersion.trim() && value.origin !== 'ai-inferred')
      error(`${path}.origin`, 'A claim carrying model provenance must retain its AI-inferred origin.');
  };

  const media = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    enumeration(value.type, ['youtube', 'self-hosted', 'archive-org', 'partner', 'search-query'], `${path}.type`);
    if (string(value.ref, `${path}.ref`, true) && value.type !== 'search-query') {
      if (value.type === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(value.ref)) {
        /* Bare YouTube video identifier. */
      } else if (!safeUrl(value.ref)) error(`${path}.ref`, 'Use a safe HTTP or HTTPS media URL.');
      else if (value.type === 'youtube') {
        const host = new URL(value.ref).hostname;
        if (
          !['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(host)
        )
          error(`${path}.ref`, 'YouTube media requires a YouTube URL or video identifier.');
      }
    }
    number(value.timestampSeconds, `${path}.timestampSeconds`, 0, false);
  };

  const revision = (value: RecordValue, path: string, isNode: boolean) => {
    if (
      string(value.id, `${path}.id`, true) &&
      (isNode
        ? !NODE_ID.test(value.id) || nodeSerial(value.id) < 1
        : !GLOSSARY_ID.test(value.id) ||
          !Number.isSafeInteger(Number(value.id.slice(2))) ||
          Number(value.id.slice(2)) < 1)
    )
      error(
        `${path}.id`,
        isNode
          ? 'Expected a canonical node ID, such as PA000001 or PAA00000.'
          : 'Expected a glossary ID, such as G-00001.',
      );
    string(value.revisionId, `${path}.revisionId`, true);
    number(value.version, `${path}.version`, 1);
    bool(value.archived, `${path}.archived`);
    date(value.createdAt, `${path}.createdAt`);
    string(value.changeNote, `${path}.changeNote`);
  };

  const resource = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    string(value.glossaryId, `${path}.glossaryId`, true);
    string(value.quantity, `${path}.quantity`);
    string(value.unit, `${path}.unit`);
    claim(value.specification, `${path}.specification`);
  };

  const node = (value: unknown, path: string) => {
    if (!object(value, path)) return;
    revision(value, path, true);
    string(value.title, `${path}.title`);
    enumeration(value.epoch, EPOCHS, `${path}.epoch`);
    array(value.tags, `${path}.tags`, (tag, at) => enumeration(tag, TAGS, at));
    claim(value.summary, `${path}.summary`);
    claim(value.outputSpecification, `${path}.outputSpecification`);
    string(value.author, `${path}.author`);
    array(value.inputs, `${path}.inputs`, resource);
    array(value.outputs, `${path}.outputs`, resource);
    strings(value.tools, `${path}.tools`);
    array(value.safety, `${path}.safety`, claim);
    array(value.successCriteria, `${path}.successCriteria`, claim);
    array(value.media, `${path}.media`, media);
    array(value.dependencies, `${path}.dependencies`, (dependency, at) => {
      if (!object(dependency, at)) return;
      string(dependency.nodeId, `${at}.nodeId`, true);
      enumeration(dependency.type, ['prerequisite', 'improves'], `${at}.type`);
      if (dependency.version !== null) number(dependency.version, `${at}.version`, 1);
    });
    array(value.steps, `${path}.steps`, (step, at) => {
      if (!object(step, at)) return;
      string(step.id, `${at}.id`, true);
      string(step.title, `${at}.title`);
      claim(step.instructions, `${at}.instructions`);
      array(step.media, `${at}.media`, media);
      if (object(step.cues, `${at}.cues`))
        for (const [sense, cue] of Object.entries(step.cues)) {
          if (!(SENSES as readonly string[]).includes(sense)) error(`${at}.cues.${sense}`, 'Unknown sensory cue.');
          else claim(cue, `${at}.cues.${sense}`);
        }
      array(step.failures, `${at}.failures`, (failure, failureAt) => {
        if (!object(failure, failureAt)) return;
        string(failure.id, `${failureAt}.id`, true);
        enumeration(failure.severity, ['Low', 'Medium', 'High'], `${failureAt}.severity`);
        for (const key of ['description', 'cause', 'resolution']) claim(failure[key], `${failureAt}.${key}`);
      });
    });
  };
  return { node, revision, claim };
}

/** Runtime validation deliberately precedes every semantic traversal. */
export function shapeDiagnostics(value: unknown): Diagnostic[] {
  const result: Diagnostic[] = [];
  const error = (path: string, message: string) => {
    result.push({ severity: 'error', path, message });
  };

  const fields = createFieldChecks(error);
  const { object, string, number, bool, enumeration, array, strings, date, url } = fields;
  const { node, revision, claim } = createRecordChecks(fields, error);

  if (!object(value, 'vault')) return result;
  if (value.schemaVersion !== SCHEMA_VERSION) error('schemaVersion', 'Unsupported schema version.');
  string(value.workspaceId, 'workspaceId', true);
  number(value.revision, 'revision');
  date(value.updatedAt, 'updatedAt');
  array(value.nodes, 'nodes', node);
  array(value.glossary, 'glossary', (entry, at) => {
    if (!object(entry, at)) return;
    revision(entry, at, false);
    string(entry.name, `${at}.name`);
    enumeration(entry.category, ['Material', 'Tool', 'Process', 'Concept'], `${at}.category`);
    claim(entry.definition, `${at}.definition`);
    strings(entry.aliases, `${at}.aliases`);
    strings(entry.regionalVariants, `${at}.regionalVariants`);
    array(entry.substitutions, `${at}.substitutions`, claim);
    enumeration(entry.state, ['proposed', 'accepted', 'rejected'], `${at}.state`);
    string(entry.reviewedBy, `${at}.reviewedBy`);
  });
  array(value.sources, 'sources', (source, at) => {
    if (!object(source, at)) return;
    for (const key of ['id', 'title', 'authors', 'locator', 'license', 'notes'])
      string(source[key], `${at}.${key}`, key === 'id');
    url(source.url, `${at}.url`);
    enumeration(
      source.kind,
      ['paper', 'book', 'video', 'field-report', 'expert-testimony', 'standard', 'other'],
      `${at}.kind`,
    );
    enumeration(source.rights, ['unknown', 'reference-only', 'reuse-permitted'], `${at}.rights`);
    if (source.accessedAt !== '') date(source.accessedAt, `${at}.accessedAt`);
    const verifiedBy = source.verifiedBy === undefined ? '' : source.verifiedBy;
    const verifiedAt = source.verifiedAt === undefined ? '' : source.verifiedAt;
    if (string(verifiedBy, `${at}.verifiedBy`) && string(verifiedAt, `${at}.verifiedAt`)) {
      if (verifiedAt !== '' && (!ISO_DATE_OR_TIMESTAMP.test(verifiedAt) || !Number.isFinite(Date.parse(verifiedAt))))
        error(`${at}.verifiedAt`, 'Expected an ISO date (YYYY-MM-DD) or ISO 8601 timestamp.');
      if (Boolean(verifiedBy.trim()) !== Boolean(verifiedAt.trim()))
        error(`${at}.verifiedBy`, 'Record both the human who verified this source and the date of the check.');
    }
    if (source.counterpartOf !== undefined) {
      strings(source.counterpartOf, `${at}.counterpartOf`);
      if (Array.isArray(source.counterpartOf) && !source.counterpartOf.length)
        error(`${at}.counterpartOf`, 'List at least one source, or leave the field out.');
    }
  });
  if (value.sourceChecks !== undefined) {
    array(value.sourceChecks, 'sourceChecks', (check, at) => {
      if (!object(check, at)) return;
      for (const key of ['id', 'sourceId', 'checkedBy', 'notes']) string(check[key], at + '.' + key, true);
      enumeration(check.outcome, ['matched', 'mismatch'], at + '.outcome');
      if (string(check.checkedOn, at + '.checkedOn', true)) {
        const when = Date.parse(check.checkedOn);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(check.checkedOn) || !Number.isFinite(when) ||
            new Date(when).toISOString().slice(0, 10) !== check.checkedOn)
          error(at + '.checkedOn', 'Use a valid calendar date (YYYY-MM-DD).');
      }
    });
  }
  array(value.reviews, 'reviews', (review, at) => {
    if (!object(review, at)) return;
    for (const key of [
      'id',
      'revisionId',
      'reviewer',
      'qualification',
      'notes',
      'conditions',
      'measurements',
      'deviations',
    ])
      string(review[key], `${at}.${key}`, ['id', 'revisionId'].includes(key));
    enumeration(review.kind, ['expert', 'replication'], `${at}.kind`);
    enumeration(review.outcome, ['approved', 'changes-requested', 'successful', 'unsuccessful'], `${at}.outcome`);
    bool(review.independent, `${at}.independent`);
    date(review.createdAt, `${at}.createdAt`);
    url(review.evidenceUrl, `${at}.evidenceUrl`);
    if (review.observedAt !== undefined && review.observedAt !== '') {
      if (
        string(review.observedAt, `${at}.observedAt`, true) &&
        (!ISO_DATE_OR_TIMESTAMP.test(review.observedAt) || !Number.isFinite(Date.parse(review.observedAt)))
      )
        error(`${at}.observedAt`, 'Expected an ISO date (YYYY-MM-DD) or ISO 8601 timestamp.');
    }
    if (review.uncertainty !== undefined) string(review.uncertainty, `${at}.uncertainty`);
    if (review.orcid !== undefined && review.orcid !== '') {
      if (string(review.orcid, `${at}.orcid`, true) && !ORCID_ID.test(review.orcid.trim()))
        error(`${at}.orcid`, 'Expected an ORCID iD formatted like 0000-0000-0000-0000.');
    }
  });
  if (value.taxonomyProposals !== undefined)
    array(value.taxonomyProposals, 'taxonomyProposals', (proposal, at) => {
      if (!object(proposal, at)) return;
      for (const key of ['id', 'revisionId', 'value', 'rationale', 'proposer', 'reviewedBy', 'reviewNote'])
        string(proposal[key], `${at}.${key}`, ['id', 'revisionId', 'value', 'rationale', 'proposer'].includes(key));
      number(proposal.version, `${at}.version`, 1);
      enumeration(proposal.kind, ['tag', 'epoch', 'sub-block'], `${at}.kind`);
      if (proposal.kind === 'sub-block') enumeration(proposal.branch, Object.keys(MAJORS), `${at}.branch`);
      else if (proposal.branch !== undefined) enumeration(proposal.branch, Object.keys(MAJORS), `${at}.branch`);
      enumeration(proposal.state, ['proposed', 'accepted', 'rejected'], `${at}.state`);
      date(proposal.createdAt, `${at}.createdAt`);
    });
  if (value.legacyAliases !== undefined)
    array(value.legacyAliases, 'legacyAliases', (alias, at) => {
      if (!object(alias, at)) return;
      string(alias.legacyId, `${at}.legacyId`, true);
      string(alias.canonicalId, `${at}.canonicalId`, true);
      enumeration(alias.kind, ['node', 'glossary'], `${at}.kind`);
      date(alias.migratedAt, `${at}.migratedAt`);
    });
  if (object(value.positions, 'positions'))
    for (const [id, point] of Object.entries(value.positions)) {
      if (!NODE_ID.test(id)) error(`positions.${id}`, 'Position key must be a node identifier.');
      if (object(point, `positions.${id}`)) {
        number(point.x, `positions.${id}.x`, -Number.MAX_VALUE, false);
        number(point.y, `positions.${id}.y`, -Number.MAX_VALUE, false);
      }
    }
  return result;
}
