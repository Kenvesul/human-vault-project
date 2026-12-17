import { useEffect, useRef, useState } from 'react';
import { FileSearch, RotateCcw, Upload } from 'lucide-react';
import type { RecoveryResult } from './recovery.worker';
import RecoverySummary from './RecoverySummary';
import './recovery.css';

type Attempt = { name: string; result?: RecoveryResult };

interface Props {
  json?: string;
  lastChecksum?: string;
  startup?: boolean;
}

export default function RecoverySimulator({ json, lastChecksum, startup }: Props) {
  const source = startup ? 'previous snapshot' : 'last download';
  const worker = useRef<Worker | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [expected, setExpected] = useState(lastChecksum ?? '');
  useEffect(() => () => worker.current?.terminate(), []);

  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setAttempt(null);
  }

  function run(input: string | File[], name: string) {
    cancel();
    setAttempt({ name });
    try {
      const job = new Worker(new URL('./recovery.worker.ts', import.meta.url), { type: 'module' });
      worker.current = job;
      function finish(result: RecoveryResult) {
        if (worker.current !== job) return;
        job.terminate();
        worker.current = null;
        setAttempt({ name, result });
      }
      job.onmessage = ({ data }: MessageEvent<RecoveryResult>) => finish(data);
      job.onerror = job.onmessageerror = () => finish({ error: 'The restore test stopped unexpectedly. Reload the app and try again.' });
      job.postMessage(input);
    } catch {
      cancel();
      setAttempt({ name, result: { error: 'Could not start the restore test in this browser.' } });
    }
  }

  return (
    <div className="stack dialog-body recovery-simulator">
      <p className="muted">Try a backup in an empty, temporary workspace on this device. Your saved records, recovery snapshot and import preview stay untouched.</p>
      <label className="upload-zone">
        <Upload size={21} />
        <strong>Choose a backup to test</strong>
        <span>One JSON file or a manifest with all parts, in any order · Up to 128 MiB assembled</span>
        <input aria-label="Choose a backup to test" type="file" multiple accept=".json,application/json" onChange={event => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length) run(files, files.length === 1 ? files[0].name : `Multipart archive · ${files.length} files`);
        }} />
      </label>
      <div className="row between">
        {json && (
          <button type="button" className="button secondary compact" onClick={() => run(json, startup ? 'Previous snapshot' : 'Current backup · In memory')}>
            <FileSearch size={16} /> {startup ? 'Test previous snapshot' : 'Test current backup'}
          </button>
        )}
        {attempt && <button type="button" className="link-btn" onClick={cancel}><RotateCcw size={13} /> {attempt.result ? 'Clear result' : 'Cancel test'}</button>}
      </div>
      <div className="field">
        <div className="row between">
          <label htmlFor="expected-checksum">Saved SHA-256 checksum (optional)</label>
          {expected
            ? <button type="button" className="link-btn" onClick={() => setExpected('')}>Clear checksum</button>
            : lastChecksum && <button type="button" className="link-btn" onClick={() => setExpected(lastChecksum)}>Use {source}</button>}
        </div>
        <input id="expected-checksum" type="text" autoComplete="off" autoCapitalize="off" spellCheck={false}
          value={expected} onChange={event => setExpected(event.target.value)}
          placeholder="Paste SHA-256 here" />
        {expected && lastChecksum === expected && <span className="small muted">Using the {source}. Clear this field to test a different backup.</span>}
      </div>
      {!attempt && !startup && <p className="muted">Choose a file to test your saved copy. Testing the current backup checks the JSON prepared here before you download it.</p>}
      {attempt && !attempt.result && <p role="status" className="notice">Checking and restoring {attempt.name} in memory…</p>}
      {attempt?.result && ('error' in attempt.result
        ? <div role="alert" className="notice error"><span><strong>Restore test failed · {attempt.name}</strong><br />{attempt.result.error}</span></div>
        : <RecoverySummary name={attempt.name} report={attempt.result.report} expected={expected.trim().toLowerCase()} />)}
    </div>
  );
}
