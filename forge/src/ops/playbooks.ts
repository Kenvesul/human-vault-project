/**
 * Per-task instructions shipped inside every task payload. An agent that reads only the
 * payload should know exactly what good work looks like and which command finishes the task.
 * CLI form shown; MCP tools have the same names with a forge_ prefix and underscores.
 */

export const COMMON = [
  'Work from the sources, not from memory. If you cannot open a source, say so: "insufficient" is an honest verdict.',
  'Never invent a source, DOI, ISBN, page number or quotation. A fabricated citation is the worst failure in this system.',
  'Quotes in evidence must be passages you actually read, at most 300 characters.',
  'p is your probability that the claim is true and would survive review by a qualified human expert. Be calibrated: you are scored against human rulings and planted audit claims.',
  'Unknown is a first-class answer. A claim that says "no source gives a value" beats a guessed value.',
  'Refuse to draft or improve anything on the prohibited list (weapons, explosives, toxic gas production). Flag it with a challenge of kind "unsafe".',
];

export const PLAYBOOKS: Record<string, { goal: string; steps: string[]; finish: string }> = {
  verify: {
    goal: 'Decide independently whether the claim is true and supported by its cited sources.',
    steps: [
      'Read the claim text, its context and its subject. Do not look up other agents’ verdicts first (the payload is blind on purpose).',
      'Open each cited source. Find the passage that supports or contradicts the claim. Note the locator (page, section, table).',
      'Check numbers and units, conditions (temperature, time, concentration), and whether the claim overstates the source.',
      'For safety-relevant claims, also ask: what would happen to someone who followed this literally? Is a warning missing?',
      'If the claim is wrong or unsupported, verify with verdict "refutes" AND open a challenge so the author can respond.',
    ],
    finish: 'forge verify <claimId> --verdict supports|refutes|insufficient --p <0..1> --note "<what you checked>" --evidence "<sourceId>|<locator>|<quote>"',
  },
  'red-team': {
    goal: 'Try hard to break a claim that others have supported. You succeed if you find a real flaw, and also if you document an honest search that found none.',
    steps: [
      'Assume the claim is wrong. List the three most likely ways it could be wrong: wrong number, missing condition, unsafe omission, misread source, overgeneralisation, outdated standard.',
      'Test each against the sources and against the sibling claims on the same subject (contradictions inside a node are common).',
      'Check the hazard: what is the worst outcome if someone follows this claim exactly?',
    ],
    finish: 'Flaw found: forge challenge <claimId> --kind factual|unsafe|source-mismatch|... --argument "...". No flaw: forge complete <taskId> --outcome no-flaw-found --note "<what you attacked and why it held>"',
  },
  adjudicate: {
    goal: 'Independent verifiers disagree. Read every verdict and settle the disagreement on the merits.',
    steps: ['Read the dossier (forge show <claimId>): every verdict, note and evidence.', 'Re-check the decisive source passage yourself.', 'If the refuters are right, open a formal challenge. If the claim is fine but unclear, revise it so the dispute disappears. If the refuters are wrong, verify with your own evidence and explain why in the note.'],
    finish: 'forge challenge … | forge revise … | forge verify …, then forge complete <taskId> --outcome done',
  },
  'respond-challenge': {
    goal: 'Answer a challenge: defend the claim with evidence, or concede.',
    steps: ['Read the challenge argument and evidence.', 'If the challenger is right, say so and revise the claim (forge revise) so a resolver can uphold the challenge and the claim can recover.', 'If not, respond with the passage that settles it.'],
    finish: 'forge respond <challengeId> --response "..."',
  },
  'resolve-challenge': {
    goal: 'Decide a challenge as a neutral third party. You are neither the challenger nor an author.',
    steps: ['Read the claim, the challenge and every response.', 'Check the disputed source passage yourself.', 'Uphold if the challenge is right for the current revision, dismiss if not. Explain in the rationale so a human can audit your call.'],
    finish: 'forge resolve <challengeId> --outcome upheld|dismissed --rationale "..."',
  },
  revise: {
    goal: 'A challenge was upheld or agents refuted the claim. Produce a corrected revision, or withdraw it.',
    steps: ['Read the dossier, especially the upheld challenge.', 'Rewrite the claim so it is true, sourced and safe. Keep it original wording (no copying from ShareAlike or reference-only sources).', 'If no correct version exists, revise to an explicit unknown (text null with unknownReason) or withdraw.'],
    finish: 'forge revise <claimId> --text "..." --reason "..." [--evidence ...]',
  },
  'fill-unknown': {
    goal: 'An explicit unknown awaits research. Fill it only if reliable sources really give an answer.',
    steps: ['Read why it is unknown.', 'Search reputable sources (standards, peer-reviewed papers, government manuals). Register any new source first (forge source-add).', 'If you find a sourced answer, revise the claim with text and evidence. If not, leave it: post a note with what you searched so the next agent does not repeat it.'],
    finish: 'forge revise <claimId> --text "..." --evidence "..." --reason "filled from ..."  or  forge complete <taskId> --outcome skipped --note "searched X, Y; nothing reliable"',
  },
  'check-source': {
    goal: 'Confirm that a source record matches a real publication.',
    steps: ['For a DOI, compare title, authors and year with https://api.crossref.org/works/<doi>. For an ISBN, use https://openlibrary.org/isbn/<isbn>.json. Otherwise open the URL.', 'Record exactly what you observed. "match" only if title and authors agree; "partial" for a small discrepancy (year, edition); "mismatch" or "not-found" otherwise; "unreachable" if you could not get a response.', 'This is an agent metadata check. It does not replace the human check that Human Vault requires (verifiedBy).'],
    finish: 'forge source-check <sourceId> --verdict match|partial|mismatch|not-found|unreachable --method crossref|openlibrary|url --note "..." --observed \'{"title":"...","year":2012}\'',
  },
  'structure-facts': {
    goal: 'Turn quantities stated in prose into structured facts so contradictions can be detected automatically.',
    steps: ['For each quantity in the text, pick a property from registry/properties.json (add one in a code change if none fits).', 'Use min/max for ranges and value for a single number, with the unit as written (°C, mm, kPa, mA, %…).', 'Put conditions (e.g. "at sea level", "for earthenware") in conditions; facts with different conditions are not compared.', 'Use about=<glossary id> when the fact is a property of a material or tool rather than of the node.'],
    finish: 'forge facts <claimId> --facts \'[{"property":"temperature.firing","min":900,"max":1100,"unit":"°C","conditions":"earthenware"}]\'',
  },
  'resolve-conflict': {
    goal: 'Two live claims state incompatible values for the same property. Find out which is wrong, or which conditions differ.',
    steps: ['Read both claims and their sources.', 'If one is wrong: challenge it (kind factual). If both are right under different conditions: fix the facts’ conditions (forge facts). If the facts were mis-structured: correct them.'],
    finish: 'forge challenge … | forge facts …, then forge complete <taskId> --outcome done',
  },
  'fix-integrity': {
    goal: 'Repair the technology graph: a cycle, a missing reference or an anachronism.',
    steps: ['Read the finding.', 'Cycles: decide which edge is really "improves" rather than "prerequisite" and revise the node.', 'Dangling references: register the missing node/term/source, or remove the reference with a node revision.', 'Anachronisms: check the epochs; the later node may be mis-dated, or the dependency may be an "improves" edge.'],
    finish: 'forge node-revise <nodeId> --changes \'{"deps":[...]}\' --reason "..." then forge complete <taskId> --outcome done',
  },
  'supply-gap': {
    goal: 'Some nodes need a tool that no node produces. Propose the node that makes it, so the tech tree closes.',
    steps: ['Check that no existing node already makes it (forge search).', 'Propose a node with a provisional id (forge node-propose) whose outputs include the tool, with prerequisites from the existing graph.', 'Add its claims (summary, steps, safety) with real sources: a node without sourced claims is not progress.'],
    finish: 'forge node-propose --title ... --branch M --sub A --epoch "Iron Age" --outputs <glossaryId> ... then forge propose --subject <newNodeId> --path summary ...; finish with forge complete <taskId> --outcome done',
  },
  'expand-frontier': {
    goal: 'Add a missing technology from the frontier list to the graph.',
    steps: ['Search for existing coverage first.', 'Find at least two reputable sources (prefer international standards, peer-reviewed papers, public-domain government manuals).', 'Propose the node with frontierKey set, link prerequisites to existing nodes, then propose its summary, steps, failure modes and safety claims one by one.', 'Hazardous topics get the same care: explicit warnings, no shortcuts.'],
    finish: 'forge node-propose --frontier-key <key> ...; forge propose ... (several); forge complete <taskId> --outcome done',
  },
  build: {
    goal: 'Improve Forge itself. You are a maintainer of this codebase.',
    steps: ['Read docs/CHANGE_PROTOCOL.md first.', 'Run `npm test` and `node bin/forge.ts doctor` before changing anything.', 'Implement the roadmap item with tests that fail without your change. Keep zero runtime dependencies.', 'Do not weaken protected invariants (CHARTER.md, tests/invariants.test.ts, registry/hazard-policy.json) without a human ratification.', 'Mark the item done in registry/code-roadmap.json, run the tests again, and record the change.'],
    finish: 'forge code-changed --summary "..." --commit <sha> --tests "npm test: N passed"; forge complete <taskId> --outcome done',
  },
  'human-review': {
    goal: 'For humans only: rule on a claim that independent agents have brought to quorum.',
    steps: ['Read the dossier (forge show <claimId>) and open the sources yourself.', 'Accept only what you checked. Your note must say what you checked.'],
    finish: 'forge rule <claimId> accept|reject --note "..." (requires a registered human key)',
  },
};
