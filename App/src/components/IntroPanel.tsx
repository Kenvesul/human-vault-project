import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { IS_DEMO, PACK_NAME, REFERENCE_INDEX } from '../demo';
import { nodeRoute } from '../routes';

const INTRO_KEY = 'human-vault-intro-dismissed';
/** Low-hazard records that show the span of the collection, from cordage to logic gates. */
const START_HERE = ['PB000002', 'PD000002', 'SA000001'];
const startNodes = START_HERE.map(id => REFERENCE_INDEX.find(node => node.id === id)).filter(node => node !== undefined);

function wasDismissed() {
  try { return localStorage.getItem(INTRO_KEY) === '1'; } catch { return false; }
}

interface Props {
  onOpen: (nodeId: string) => void;
}

/** A short, dismissable introduction for first-time visitors. The choice is remembered in this browser. */
export default function IntroPanel({ onOpen }: Props) {
  const [hidden, setHidden] = useState(wasDismissed);
  if (hidden) return null;

  function dismiss() {
    try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* storage may be blocked; hide for this visit only */ }
    setHidden(true);
  }

  return (
    <section className="intro-panel" aria-labelledby="intro-heading">
      <div>
        <h2 id="intro-heading">What is Human Vault?</h2>
        <p>
          Human Vault is an open archive of practical know-how: how to make tools, materials and machines from first principles.
          Every claim points to its source, and every revision is kept, so anyone can check where a step came from.
        </p>
        <p>
          Each record carries an evidence tier: <strong>Draft</strong>, <strong>Internally consistent</strong>, <strong>Expert reviewed</strong> and{' '}
          <strong>Physically replicated</strong>. The {PACK_NAME.toLowerCase()} was drafted with AI and has no expert review yet, so treat it as
          {IS_DEMO ? ' a preview, not as instructions.' : ' a starting point for review, not as instructions.'}
        </p>
        {startNodes.length > 0 && (
          <>
            <h3>Start here</h3>
            <ul className="start-here">
              {startNodes.map(node => (
                <li key={node.id}>
                  <a href={nodeRoute(node.id)} onClick={event => { event.preventDefault(); onOpen(node.id); }}>
                    <span className="record-id">{node.id}</span> {node.title} <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <button type="button" className="icon-button" onClick={dismiss} aria-label="Dismiss introduction">
        <X size={16} />
      </button>
    </section>
  );
}
