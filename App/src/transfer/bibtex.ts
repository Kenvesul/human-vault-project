import type { SourceRecord, Vault } from '../model.ts';

function escapeBibTexText(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([%&#_$])/g, '\\$1')
    .replace(/[{}]/g, '');
}

/** Export recorded sources in BibTeX format for academic citation managers with unique keys and strict year parsing. */
export function exportBibTeX(vault: Vault): string {
  const typeMap: Record<SourceRecord['kind'], string> = {
    paper: 'article',
    book: 'book',
    video: 'misc',
    'field-report': 'techreport',
    'expert-testimony': 'misc',
    standard: 'manual',
    other: 'misc',
  };
  const usedKeys = new Set<string>();
  return vault.sources.map((source, index) => {
    const baseKey = source.id.replace(/[^a-zA-Z0-9_-]/g, '') || `source${index + 1}`;
    let key = baseKey;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${baseKey}-${suffix}`;
      suffix += 1;
    }
    usedKeys.add(key);

    const entryType = typeMap[source.kind] ?? 'misc';
    // Only extract a publication year from explicit locator citations (not notes or arbitrary code/standard numbers).
    const strippedLocator = source.locator
      .replace(/\b(?:ISO|IEC|ASTM|IEEE|ANSI|DIN|EN|NIST|NFPA)\s*\d{3,5}\b/gi, '')
      .replace(/\b(?:pp?\.?|pages?)\s*\d+\s*[-–]\s*\d+\b/gi, '');
    const yearMatch = /(?:^|[\s(,;[ ])(1[5-9]\d{2}|20\d{2})(?:[\s),;.\]]|$)/.exec(strippedLocator);

    const noteParts: string[] = [];
    if (source.locator.trim()) noteParts.push(`Locator: ${escapeBibTexText(source.locator)}`);
    if (source.license.trim()) noteParts.push(`License: ${escapeBibTexText(source.license)}`);
    noteParts.push(`Rights: ${source.rights}`);

    const fields = [
      `  title = {${escapeBibTexText(source.title)}}`,
      source.authors.trim() ? `  author = {{${escapeBibTexText(source.authors)}}}` : '',
      yearMatch ? `  year = {${yearMatch[1]}}` : '',
      source.url.trim() ? `  url = {${source.url.trim().replace(/[{}]/g, '')}}` : '',
      source.locator.trim() ? `  note = {${noteParts.join('; ')}}` : '',
      source.accessedAt ? `  urldate = {${source.accessedAt.slice(0, 10)}}` : '',
    ].filter(Boolean);
    return `@${entryType}{${key},\n${fields.join(',\n')}\n}`;
  }).join('\n\n');
}

export interface ParsedBibTeXEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
}

/** Lightweight balanced-brace BibTeX parser for verification and citation-reader checks. */
export function parseBibTeXEntries(bibtex: string): ParsedBibTeXEntry[] {
  const entries: ParsedBibTeXEntry[] = [];
  let i = 0;
  const n = bibtex.length;
  while (i < n) {
    const at = bibtex.indexOf('@', i);
    if (at < 0) break;
    let j = at + 1;
    while (j < n && /[a-zA-Z]/.test(bibtex[j])) j++;
    const type = bibtex.slice(at + 1, j).toLowerCase();
    while (j < n && /\s/.test(bibtex[j])) j++;
    if (bibtex[j] !== '{') { i = j + 1; continue; }
    j++;
    const comma = bibtex.indexOf(',', j);
    if (comma < 0) break;
    const key = bibtex.slice(j, comma).trim();
    j = comma + 1;
    const fields: Record<string, string> = {};
    while (j < n) {
      while (j < n && /[\s,]/.test(bibtex[j])) j++;
      if (j >= n || bibtex[j] === '}') { j++; break; }
      const eq = bibtex.indexOf('=', j);
      if (eq < 0) break;
      const fieldName = bibtex.slice(j, eq).trim().toLowerCase();
      j = eq + 1;
      while (j < n && /\s/.test(bibtex[j])) j++;
      if (bibtex[j] === '{') {
        let depth = 0;
        const start = j + 1;
        while (j < n) {
          if (bibtex[j] === '{') depth++;
          else if (bibtex[j] === '}') {
            depth--;
            if (depth === 0) {
              fields[fieldName] = bibtex.slice(start, j);
              j++;
              break;
            }
          }
          j++;
        }
      } else {
        const end = bibtex.slice(j).search(/[,\n}]/);
        const stop = end < 0 ? n : j + end;
        fields[fieldName] = bibtex.slice(j, stop).trim();
        j = stop;
      }
    }
    entries.push({ type, key, fields });
    i = j;
  }
  return entries;
}
