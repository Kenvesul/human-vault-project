import { useState } from 'react';
import { Copy } from 'lucide-react';

export default function Checksum({ value }: { value: string }) {
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Copied');
    } catch {
      setFeedback('Select and copy the checksum manually.');
    }
  }
  return (
    <div className="backup-checksum">
      <div className="row">
        <strong>SHA-256</strong>
        <button type="button" className="link-btn" onClick={() => void copy()}><Copy size={13} /> Copy checksum</button>
        <span role="status">{feedback}</span>
      </div>
      <code>{value}</code>
    </div>
  );
}
