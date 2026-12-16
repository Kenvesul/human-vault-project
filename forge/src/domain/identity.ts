/**
 * Model families. Independence and diversity rules compare families, so two runs of the
 * same vendor's models are not counted as fully independent witnesses.
 */
const FAMILIES: [RegExp, string][] = [
  [/^(claude|anthropic)/, 'anthropic'],
  [/^(gpt|o\d|chatgpt|openai|davinci|codex)/, 'openai'],
  [/^(gemini|gemma|palm|bard|google)/, 'google'],
  [/^(llama|meta)/, 'meta'],
  [/^(mistral|mixtral|codestral|magistral|ministral)/, 'mistral'],
  [/^(qwen|qwq)/, 'alibaba'],
  [/^deepseek/, 'deepseek'],
  [/^grok/, 'xai'],
  [/^(command|cohere|aya)/, 'cohere'],
  [/^(phi|microsoft)/, 'microsoft'],
  [/^(nova|titan|amazon)/, 'amazon'],
  [/^(kimi|moonshot)/, 'moonshot'],
  [/^(glm|chatglm|zhipu)/, 'zhipu'],
];

export function familyOf(model: string | undefined | null): string {
  const m = String(model ?? '').trim().toLowerCase();
  if (!m) return 'unknown';
  for (const [re, family] of FAMILIES) if (re.test(m)) return family;
  if (m === 'human') return 'human';
  return m.split(/[\s\-_/:]/)[0] || 'unknown';
}

export function newRunId(now: Date, rand: string): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `r${d}-${rand}`;
}
