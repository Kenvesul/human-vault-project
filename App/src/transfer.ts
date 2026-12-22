/** Public transfer API shared by the app, local scripts and Node tests. */
export { EPOCHS, MAJORS, SENSES, TAGS } from './model.ts';
export { measureUtf8Bytes, sha256Hex } from './transfer/encoding.ts';
export { collectSourceIds, withCounterparts } from './transfer/citations.ts';

export { MAX_IMPORT_BYTES, serializeBackup, inspectBackupSize, createImportSession } from './transfer/backup.ts';
export { verifyBackupExport, simulateRecovery, type RecoveryReport } from './transfer/recovery.ts';
export {
  MAX_LARGE_ARCHIVE_BYTES,
  DEFAULT_MULTIPART_CHUNK_BYTES,
  readBackupFiles,
  serializeMultipartBackup,
  convertOversizedBackupToMultipart,
  assembleMultipartBackup,
} from './transfer/multipart.ts';
export type { MultipartBackupPartMeta, MultipartBackupManifest, MultipartBackupBundle } from './transfer/multipart.ts';

export { ImportConflictError } from './transfer/imports/types.ts';
export type {
  ImportConflictKind,
  ImportConflictEntityType,
  ConflictResolutionAction,
  ConflictFieldDiff,
  ConflictRecordMeta,
  ImportConflict,
  ConflictResolutionMap,
  AppliedConflictResolution,
  SkippedReviewReport,
  AdditionCounts,
  ImportPreview,
  ImportSession,
} from './transfer/imports/types.ts';
export {
  previewImportSession,
  prepareImport,
  createLargeArchiveSession,
  prepareLargeArchiveImport,
} from './transfer/imports/preview.ts';

export type {
  PublicationOptions,
  PublicationNodeManifest,
  PublicationExcludedRoot,
  PublicationExternalContext,
  PublicationPreview,
} from './transfer/publication/types.ts';
export { previewPublicationExport, serializePublicationExport } from './transfer/publication/export.ts';
export { validatePublicationPackage } from './transfer/publication/validate.ts';

export { exportBibTeX, parseBibTeXEntries } from './transfer/bibtex.ts';
export type { ParsedBibTeXEntry } from './transfer/bibtex.ts';
