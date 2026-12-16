import type { SourceRecord } from '../model';
import { isSourceVerified } from '../sourceStatus';

export default function SourceVerification({ source }: { source: SourceRecord }) {
  return isSourceVerified(source) ? (
    <span className="badge consistent" title="A named person opened this source and confirmed the citation.">
      Checked by {source.verifiedBy} · {source.verifiedAt!.slice(0, 10)}
    </span>
  ) : (
    <span className="badge draft" title="No person has yet confirmed that this source exists and matches the citation.">
      Citation not yet checked by a person
    </span>
  );
}
