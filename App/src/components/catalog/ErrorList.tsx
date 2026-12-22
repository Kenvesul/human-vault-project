import type { Diagnostic } from '../../model';

export default function ErrorList({ diagnostics }: { diagnostics: Diagnostic[] }) {
  if (!diagnostics.length) return null;
  return (
    <div className="notice diagnostics" role="alert">
      <p>Resolve these issues before saving:</p>
      <ul>{diagnostics.map((item, index) => <li key={index}>{item.path}: {item.message}</li>)}</ul>
    </div>
  );
}
