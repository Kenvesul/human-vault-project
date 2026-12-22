export interface TextRun { text: string; changed: boolean }

function append(runs: TextRun[], text: string, changed: boolean) {
  if (!text) return;
  const last = runs.at(-1);
  if (last?.changed === changed) last.text += text;
  else runs.push({ text, changed });
}

/** Return plain text for React to escape. Bound both tokenization and the common-subsequence table. */
export function highlights(before: string, after: string): [TextRun[], TextRun[]] {
  if (before === after) return [[{ text: before, changed: false }], [{ text: after, changed: false }]];
  const entire = (text: string) => text ? [{ text, changed: true }] : [];
  if (!before || !after || before.length + after.length > 64_000) return [entire(before), entire(after)];
  const tokens = /[\p{L}\p{N}\p{M}_]+|\s+|\S/gu;
  const a = before.match(tokens) ?? [], b = after.match(tokens) ?? [];
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }

  const left: TextRun[] = [], right: TextRun[] = [];
  const prefix = a.slice(0, start).join(''), suffix = a.slice(endA).join('');
  append(left, prefix, false);
  append(right, prefix, false);
  const width = endB - start + 1;
  const cells = (endA - start + 1) * width;
  if (cells > 64_000 || start === endA || start === endB) {
    append(left, a.slice(start, endA).join(''), true);
    append(right, b.slice(start, endB).join(''), true);
  } else {
    const common = new Uint16Array(cells);
    const at = (i: number, j: number) => (i - start) * width + j - start;
    for (let i = endA - 1; i >= start; i--) {
      for (let j = endB - 1; j >= start; j--) {
        common[at(i, j)] = a[i] === b[j] ? 1 + common[at(i + 1, j + 1)]
          : Math.max(common[at(i + 1, j)], common[at(i, j + 1)]);
      }
    }
    let i = start, j = start;
    while (i < endA || j < endB) {
      if (i < endA && j < endB && a[i] === b[j]) {
        append(left, a[i++], false);
        append(right, b[j++], false);
      } else if (j === endB || (i < endA && common[at(i + 1, j)] >= common[at(i, j + 1)])) {
        append(left, a[i++], true);
      } else append(right, b[j++], true);
    }
  }
  append(left, suffix, false);
  append(right, suffix, false);
  return [left, right];
}
