import type { Vault } from '../model.ts';
import { validateVault } from '../domain.ts';
import { VaultValidationError } from '../repository.ts';
import { measureUtf8Bytes, sha256Hex, isObject } from './encoding.ts';
import { serializeBackup } from './backup.ts';

export const MAX_LARGE_ARCHIVE_BYTES = 128 * 1024 * 1024;
export const DEFAULT_MULTIPART_CHUNK_BYTES = 5 * 1024 * 1024;

/** Bound file reads before trusting a manifest. JSON escaping can double the
 * payload size. Allow additional room for part envelopes and the manifest. */
export async function readBackupFiles(files: readonly File[]): Promise<string[]> {
  const multipart = files.length > 1;
  const limit = multipart ? 2 * MAX_LARGE_ARCHIVE_BYTES + 32 * 1024 * 1024 : MAX_LARGE_ARCHIVE_BYTES;
  if (files.reduce((sum, file) => sum + file.size, 0) > limit) {
    throw new Error(multipart
      ? 'The selected files are too large. Select one multipart archive with up to 128 MiB of assembled data.'
      : 'This file exceeds the 128 MiB recovery limit.');
  }
  const contents: string[] = [];
  // Preserve a single file's BOM for byte-exact checksums. Reject damaged UTF-8
  // instead of silently replacing invalid bytes in a record.
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: !multipart });
  for (const file of files) {
    const bytes = await file.arrayBuffer();
    try { contents.push(decoder.decode(bytes)); }
    catch { throw new Error(`"${file.name}" contains invalid UTF-8. Choose an unmodified JSON backup.`); }
  }
  return contents;
}

export interface MultipartBackupPartMeta {
  partIndex: number;
  filename: string;
  payloadBytes: number;
  partBytes: number;
  payloadSha256: string;
}

export interface MultipartBackupManifest {
  format: 'human-vault-backup-manifest';
  backupVersion: 2;
  archiveId: string;
  exportedAt: string;
  totalParts: number;
  totalPayloadBytes: number;
  archiveSha256: string;
  parts: MultipartBackupPartMeta[];
}

export interface MultipartBackupBundle {
  manifestJson: string;
  manifest: MultipartBackupManifest;
  parts: {
    partIndex: number;
    filename: string;
    json: string;
    byteLength: number;
    payloadSha256: string;
  }[];
}

function splitUtf8Chunks(text: string, maxPayloadBytes: number): string[] {
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let lo = 1;
    let hi = text.length - start;
    let best = 1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      // Avoid splitting in the middle of a surrogate pair.
      let end = start + mid;
      if (end < text.length) {
        const code = text.charCodeAt(end - 1);
        if (code >= 0xd800 && code <= 0xdbff) end += 1;
      }
      const sliceBytes = encoder.encode(text.slice(start, end)).byteLength;
      if (sliceBytes <= maxPayloadBytes) {
        best = end - start;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    chunks.push(text.slice(start, start + best));
    start += best;
  }
  return chunks;
}

function buildMultipartFromJson(fullJson: string, exportedAt: string, maxPartBytes = DEFAULT_MULTIPART_CHUNK_BYTES): MultipartBackupBundle {
  const totalPayloadBytes = measureUtf8Bytes(fullJson);
  const archiveSha256 = sha256Hex(fullJson);
  const archiveId = `archive-${archiveSha256.slice(0, 12)}`;
  const dateStamp = exportedAt.slice(0, 10);
  // Reserve headroom for the part envelope JSON overhead (~512 bytes plus JSON string escaping).
  const safePayloadBudget = Math.max(4096, Math.floor(maxPartBytes * 0.65));
  const rawChunks = splitUtf8Chunks(fullJson, safePayloadBudget);
  const totalParts = rawChunks.length;

  const parts: MultipartBackupBundle['parts'] = [];
  const partMetas: MultipartBackupPartMeta[] = [];

  rawChunks.forEach((payload, index) => {
    const partIndex = index + 1;
    const payloadBytes = measureUtf8Bytes(payload);
    const payloadSha256 = sha256Hex(payload);
    const filename = `human-vault-${dateStamp}-${archiveId}.part-${String(partIndex).padStart(3, '0')}-of-${String(totalParts).padStart(3, '0')}.json`;
    const partJson = JSON.stringify({
      format: 'human-vault-backup-part',
      backupVersion: 2,
      archiveId,
      partIndex,
      totalParts,
      payloadBytes,
      payloadSha256,
      payload,
    });
    const byteLength = measureUtf8Bytes(partJson);
    parts.push({ partIndex, filename, json: partJson, byteLength, payloadSha256 });
    partMetas.push({ partIndex, filename, payloadBytes, partBytes: byteLength, payloadSha256 });
  });

  const manifest: MultipartBackupManifest = {
    format: 'human-vault-backup-manifest',
    backupVersion: 2,
    archiveId,
    exportedAt,
    totalParts,
    totalPayloadBytes,
    archiveSha256,
    parts: partMetas,
  };
  const manifestJson = JSON.stringify(manifest, null, 2);
  return { manifestJson, manifest, parts };
}

export function serializeMultipartBackup(
  vault: Vault,
  options?: { maxPartBytes?: number; exportedAt?: string },
): MultipartBackupBundle {
  const exportedAt = options?.exportedAt ?? new Date().toISOString();
  const fullJson = serializeBackup(vault, { exportedAt });
  return buildMultipartFromJson(fullJson, exportedAt, options?.maxPartBytes ?? DEFAULT_MULTIPART_CHUNK_BYTES);
}

/** Bounded local conversion route for oversized single-file v2 backups from earlier builds. */
export function convertOversizedBackupToMultipart(
  rawText: string,
  options?: { maxPartBytes?: number; maxArchiveBytes?: number },
): MultipartBackupBundle {
  const ceiling = options?.maxArchiveBytes ?? MAX_LARGE_ARCHIVE_BYTES;
  if (typeof rawText !== 'string' || !rawText.trim()) throw new Error('Choose a non-empty Human Vault JSON backup.');
  if (measureUtf8Bytes(rawText) > ceiling) {
    throw new Error(`This archive exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery ceiling.`);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText); }
  catch { throw new Error('The oversized archive is not valid JSON.'); }
  if (!isObject(parsed)) throw new Error('Expected a Human Vault v2 backup or workspace object.');
  if (parsed.format === 'human-vault-publication') {
    throw new Error('This file is a FAIR publication package, not a workspace backup.');
  }
  const exportedAt = typeof parsed.exportedAt === 'string' && parsed.exportedAt ? parsed.exportedAt : new Date().toISOString();
  const candidate = 'format' in parsed ? parsed.vault : parsed;
  const diagnostics = validateVault(candidate);
  if (diagnostics.some(d => d.severity === 'error')) throw new VaultValidationError(diagnostics, 'convert this oversized backup');
  const bundle = buildMultipartFromJson(rawText, exportedAt, options?.maxPartBytes ?? DEFAULT_MULTIPART_CHUNK_BYTES);
  const reassembled = assembleMultipartBackup([bundle.manifestJson, ...bundle.parts.map(part => part.json)], { maxArchiveBytes: ceiling });
  if (reassembled !== rawText) throw new Error('The converted archive differs from the original file.');
  return bundle;
}

export function assembleMultipartBackup(files: string[], options?: { maxArchiveBytes?: number }): string {
  const ceiling = options?.maxArchiveBytes ?? MAX_LARGE_ARCHIVE_BYTES;
  if (!files.length) throw new Error('Select the multipart manifest and all part JSON files.');

  let manifest: MultipartBackupManifest | null = null;
  const partsByIndex = new Map<number, {
    archiveId: string;
    partIndex: number;
    totalParts: number;
    partBytes: number;
    payloadBytes: number;
    payloadSha256: string;
    payload: string;
  }>();

  for (let i = 0; i < files.length; i++) {
    let parsed: unknown;
    try { parsed = JSON.parse(files[i]); }
    catch { throw new Error(`Multipart file #${i + 1} is not valid JSON.`); }
    if (!isObject(parsed)) throw new Error(`Multipart file #${i + 1} must be a JSON object.`);

    if (parsed.format === 'human-vault-backup-manifest') {
      if (manifest) throw new Error('Multiple multipart manifests selected. Include exactly one manifest file.');
      if (parsed.backupVersion !== 2 || typeof parsed.archiveId !== 'string' || typeof parsed.totalParts !== 'number' || !Array.isArray(parsed.parts) || typeof parsed.archiveSha256 !== 'string' || typeof parsed.totalPayloadBytes !== 'number') {
        throw new Error('The multipart manifest is malformed or uses an unsupported version.');
      }
      if (parsed.totalPayloadBytes > ceiling) {
        throw new Error(`Multipart archive size (${parsed.totalPayloadBytes} bytes) exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery limit.`);
      }
      manifest = parsed as unknown as MultipartBackupManifest;
    } else if (parsed.format === 'human-vault-backup-part') {
      if (
        parsed.backupVersion !== 2 ||
        typeof parsed.archiveId !== 'string' ||
        typeof parsed.partIndex !== 'number' ||
        !Number.isInteger(parsed.partIndex) ||
        parsed.partIndex < 1 ||
        typeof parsed.totalParts !== 'number' ||
        typeof parsed.payloadBytes !== 'number' ||
        typeof parsed.payloadSha256 !== 'string' ||
        typeof parsed.payload !== 'string'
      ) {
        throw new Error(`Multipart part #${i + 1} is malformed.`);
      }
      if (partsByIndex.has(parsed.partIndex)) {
        throw new Error(`Duplicate multipart part ${parsed.partIndex} selected. Each part must appear exactly once.`);
      }
      partsByIndex.set(parsed.partIndex, {
        archiveId: parsed.archiveId,
        partIndex: parsed.partIndex,
        totalParts: parsed.totalParts,
        partBytes: measureUtf8Bytes(files[i]),
        payloadBytes: parsed.payloadBytes,
        payloadSha256: parsed.payloadSha256,
        payload: parsed.payload,
      });
    } else {
      throw new Error(`Unexpected file format "${String(parsed.format ?? 'unknown')}" in multipart selection.`);
    }
  }

  if (!manifest) throw new Error('Missing multipart manifest file (human-vault-backup-manifest).');
  if (manifest.parts.length !== manifest.totalParts || manifest.totalParts < 1) {
    throw new Error('Multipart manifest part table does not match totalParts.');
  }
  if (partsByIndex.size !== manifest.totalParts) {
    const missing: number[] = [];
    for (let idx = 1; idx <= manifest.totalParts; idx++) if (!partsByIndex.has(idx)) missing.push(idx);
    throw new Error(`Incomplete multipart archive: missing part(s) ${missing.join(', ')} of ${manifest.totalParts}.`);
  }

  const metadata = new Map<number, MultipartBackupPartMeta>();
  for (const meta of manifest.parts) {
    if (!isObject(meta) || !Number.isInteger(meta.partIndex) || metadata.has(meta.partIndex)) {
      throw new Error('The manifest has missing or duplicate part metadata.');
    }
    metadata.set(meta.partIndex, meta);
  }
  const orderedPayloads: string[] = [];
  let assembledBytes = 0;
  for (let idx = 1; idx <= manifest.totalParts; idx++) {
    const part = partsByIndex.get(idx);
    const meta = metadata.get(idx);
    if (!part || !meta) throw new Error(`Missing part ${idx} or manifest metadata.`);
    if (part.archiveId !== manifest.archiveId) throw new Error(`Part ${idx} belongs to archive ${part.archiveId}, expected ${manifest.archiveId}.`);
    if (part.totalParts !== manifest.totalParts) throw new Error(`Part ${idx} reports totalParts=${part.totalParts}, expected ${manifest.totalParts}.`);
    if (part.partBytes !== meta.partBytes) throw new Error(`Part ${idx} file byte count does not match the manifest.`);
    const actualBytes = measureUtf8Bytes(part.payload);
    if (actualBytes !== part.payloadBytes || actualBytes !== meta.payloadBytes) {
      throw new Error(`Part ${idx} byte count mismatch (expected ${meta.payloadBytes}, got ${actualBytes}).`);
    }
    const actualHash = sha256Hex(part.payload);
    if (actualHash !== part.payloadSha256 || actualHash !== meta.payloadSha256) {
      throw new Error(`Part ${idx} checksum mismatch — file may be corrupt or modified.`);
    }
    assembledBytes += actualBytes;
    if (assembledBytes > ceiling) {
      throw new Error(`Assembled archive exceeds the ${Math.round(ceiling / (1024 * 1024))} MiB bounded recovery ceiling.`);
    }
    orderedPayloads.push(part.payload);
  }

  const fullText = orderedPayloads.join('');
  if (measureUtf8Bytes(fullText) !== manifest.totalPayloadBytes) {
    throw new Error('Assembled archive byte length does not match manifest totalPayloadBytes.');
  }
  if (sha256Hex(fullText) !== manifest.archiveSha256) {
    throw new Error('Assembled archive SHA-256 digest does not match manifest archiveSha256.');
  }
  return fullText;
}
