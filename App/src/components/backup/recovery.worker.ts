import { readBackupFiles } from '../../transfer/multipart';
import { simulateRecovery, type RecoveryReport } from '../../transfer/recovery';

export type RecoveryResult = { report: RecoveryReport } | { error: string };

// One worker per attempt. Closing the simulator stops both file reads and CPU work.
self.onmessage = async ({ data }: MessageEvent<string | File[]>) => {
  try {
    const files = typeof data === 'string' ? [data] : await readBackupFiles(data);
    const report = await simulateRecovery(files.length === 1 ? files[0] : files);
    self.postMessage({ report } satisfies RecoveryResult);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Could not test this backup.' } satisfies RecoveryResult);
  }
};
