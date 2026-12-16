import type { SourceRecord } from '../../model.ts';

/** National sources must remain reachable inside a workspace or a filtered publication. */
export function checkCounterparts(sources: SourceRecord[], error: (path: string, message: string) => void) {
  const ids = new Set(sources.map(source => source.id));
  sources.forEach((source, index) => {
    const links = source.counterpartOf;
    if (links === undefined) return;
    const path = `sources[${index}].counterpartOf`;
    if (!Array.isArray(links) || !links.length) {
      error(path, 'List at least one source, or leave the field out.');
      return;
    }
    links.forEach((id, position) => {
      const at = `${path}[${position}]`;
      if (id === source.id) error(at, 'A source cannot be its own counterpart.');
      else if (!ids.has(id)) error(at, `Source ${id} does not exist.`);
    });
    if (new Set(links).size !== links.length) error(path, 'Counterpart references must be unique.');
  });
}
