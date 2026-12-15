import { TriangleAlert } from 'lucide-react';
import { IS_DEMO } from '../demo';

export default function DemoBanner() {
  if (!IS_DEMO) return null;
  return (
    <div className="demo-banner" role="note">
      <TriangleAlert size={18} aria-hidden="true" />
      <p>
        <strong>Public demo. Every claim here is an AI draft that no human expert has reviewed yet.</strong>{' '}
        Do not follow any procedure in it. Safety-critical topics (first aid, drinking water, food safety, toxic gases,
        caustics, molten metal and mains electricity) are held back until qualified people review them. Anything you
        add stays in this browser only.
      </p>
    </div>
  );
}
