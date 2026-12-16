const SENSE_LABELS: Record<string, string> = {
  visual: 'visual cue',
  auditory: 'sound cue',
  tactile: 'touch cue',
  olfactory: 'smell cue',
  kinesthetic: 'movement cue',
};

/** Turn a claim path such as `steps[1].failures[0].cause` into "Step 2, failure 1: cause". */
export function claimPathLabel(path: string): string {
  const ordinal = (value: string) => Number(value) + 1;
  let match = /^steps\[(\d+)\]\.instructions$/.exec(path);
  if (match) return `Step ${ordinal(match[1])}: instructions`;
  match = /^steps\[(\d+)\]\.cues\.(\w+)$/.exec(path);
  if (match) return `Step ${ordinal(match[1])}: ${SENSE_LABELS[match[2]] ?? `${match[2]} cue`}`;
  match = /^steps\[(\d+)\]\.failures\[(\d+)\]\.(description|cause|resolution)$/.exec(path);
  if (match) return `Step ${ordinal(match[1])}, failure ${ordinal(match[2])}: ${match[3]}`;
  match = /^(inputs|outputs)\[(\d+)\]\.specification$/.exec(path);
  if (match) return `${match[1] === 'inputs' ? 'Input' : 'Output'} ${ordinal(match[2])}: specification`;
  match = /^safety\[(\d+)\]$/.exec(path);
  if (match) return `Safety note ${ordinal(match[1])}`;
  match = /^successCriteria\[(\d+)\]$/.exec(path);
  if (match) return `Success criterion ${ordinal(match[1])}`;
  match = /^substitutions\[(\d+)\]$/.exec(path);
  if (match) return `Substitution ${ordinal(match[1])}`;
  if (path === 'summary') return 'Summary';
  if (path === 'outputSpecification') return 'Output specification';
  if (path === 'definition') return 'Definition';
  return path;
}
