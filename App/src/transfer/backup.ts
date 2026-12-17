import type { Vault } from '../model.ts';
import { SCHEMA_VERSION } from '../model.ts';
import { migrateLegacy, validateVault } from '../domain.ts';
import { VaultValidationError } from '../repository.ts';
import { measureUtf8Bytes, sha256Hex, isObject } from './encoding.ts';
import type { ImportSession } from './imports/types.ts';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export function serializeBackup(vault: Vault, options?: { exportedAt?: string }): string {
  const diagnostics = validateVault(vault);
  if (diagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(diagnostics, 'export an invalid workspace');
  return JSON.stringify({
    format: 'human-vault-backup',
    backupVersion: 2,
    exportedAt: options?.exportedAt ?? new Date().toISOString(),
    validation: {
      scope: 'Schema, references and dependency integrity only. This does not establish factual accuracy, safety, expert review or physical replication.',
      errorCount: diagnostics.filter(item => item.severity === 'error').length,
      warningCount: diagnostics.filter(item => item.severity === 'warning').length,
      diagnostics,
    },
    vault,
  }, null, 2);
}

export function inspectBackupSize(vault: Vault) {
  const exportedAt = new Date().toISOString();
  const json = serializeBackup(vault, { exportedAt });
  const byteLength = measureUtf8Bytes(json);
  return {
    json,
    exportedAt,
    byteLength,
    exceedsStandardLimit: byteLength > MAX_IMPORT_BYTES,
    maxStandardBytes: MAX_IMPORT_BYTES,
  };
}

function parseIncomingArchive(text: string, maxBytes: number): { incoming: Vault; migrated: boolean } {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Choose a non-empty Human Vault JSON backup.');
  if (measureUtf8Bytes(text) > maxBytes) {
    throw new Error(`This backup exceeds the ${Math.round(maxBytes / (1024 * 1024))} MiB import limit. Use the Bounded Large-Archive / Multipart Recovery route for archives above ${Math.round(MAX_IMPORT_BYTES / (1024 * 1024))} MiB; media files should be stored separately.`);
  }

  let parsed: unknown;
  // A UTF-8 BOM belongs to the file checksum, but not to the JSON document.
  try { parsed = JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text); }
  catch { throw new Error('The selected file is not valid JSON. Choose an unmodified .json backup exported by Human Vault.'); }
  if (!isObject(parsed)) throw new Error('Expected a Human Vault backup object with nodes and glossary records.');

  let candidate: unknown = parsed;
  let migrated = false;
  if ('format' in parsed) {
    if (parsed.format === 'human-vault-publication') {
      throw new Error('This file is a FAIR publication package, not a workspace backup. Publication exports omit full history and private fields and cannot be imported as a workspace backup.');
    }
    if (parsed.format === 'human-vault-backup-manifest' || parsed.format === 'human-vault-backup-part') {
      throw new Error('Select the multipart manifest and all part JSON files together.');
    }
    if (parsed.format !== 'human-vault-backup' || parsed.backupVersion !== 2) {
      throw new Error('Unsupported backup format or version. Use a Human Vault version 2 backup or a supported legacy export.');
    }
    candidate = parsed.vault;
    if (!isObject(candidate) || candidate.schemaVersion !== SCHEMA_VERSION) {
      throw new Error('The backup does not contain a supported version 2 workspace.');
    }
  } else if ('schemaVersion' in parsed) {
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      throw new Error(`Unsupported workspace schema version ${String(parsed.schemaVersion)}. This application supports version ${SCHEMA_VERSION}.`);
    }
  } else {
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.glossary)) {
      throw new Error('This file is not a supported backup: nodes and glossary arrays are required.');
    }
    try { candidate = migrateLegacy(parsed); }
    catch (error) { throw new Error(`Legacy import failed: ${error instanceof Error ? error.message : 'invalid legacy records'}`, { cause: error }); }
    migrated = true;
  }

  const incomingDiagnostics = validateVault(candidate);
  if (incomingDiagnostics.some(item => item.severity === 'error')) throw new VaultValidationError(incomingDiagnostics, 'import this backup');
  return { incoming: candidate as Vault, migrated };
}

export function createImportSession(text: string, options?: { maxBytes?: number }): ImportSession {
  const maxBytes = options?.maxBytes ?? MAX_IMPORT_BYTES;
  const { incoming, migrated } = parseIncomingArchive(text, maxBytes);
  const sha256 = sha256Hex(text);
  return {
    sessionId: `sess-${sha256.slice(0, 16)}`,
    sha256,
    incoming,
    migrated,
    byteLength: measureUtf8Bytes(text),
  };
}
