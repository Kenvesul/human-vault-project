import type { serializeMultipartBackup } from './transfer';

export function downloadJson(content: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadMultipartFiles(bundle: ReturnType<typeof serializeMultipartBackup>, manifestName: string) {
  downloadJson(bundle.manifestJson, manifestName);
  bundle.parts.forEach((part, index) => {
    setTimeout(() => downloadJson(part.json, part.filename), (index + 1) * 80);
  });
}
