import { TriangleAlert } from 'lucide-react';
import { IS_DEMO } from '../demo';

export default function DemoBanner() {
  if (!IS_DEMO) return null;
  return (
    <aside aria-label="Demo notice">
      <div className="demo-banner" role="note">
        <TriangleAlert size={18} aria-hidden="true" />
        <p>
          <strong>Public demo</strong> · These AI drafts have no expert review. Do not follow the procedures.
          Safety-critical topics are held back. Changes stay in this browser.
        </p>
      </div>
    </aside>
  );
}
