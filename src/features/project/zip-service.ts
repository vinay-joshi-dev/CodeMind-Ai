import JSZip from 'jszip';
import type { ProjectFile } from '@/types/project';
import {
  isBinaryFilePath,
  isIgnoredDirectoryPath,
  isSecretFilePath,
  MAX_FILE_SIZE_BYTES,
  MAX_ZIP_FILES,
  MAX_ZIP_TOTAL_BYTES,
  normalizeProjectPath,
} from '@/lib/security/path-guard';

export interface ImportedZipFile {
  path: string;
  content: string;
}

export interface ZipImportResult {
  files: ImportedZipFile[];
  skipped: Array<{ path: string; reason: string }>;
}

/**
 * Safely extracts text files from an uploaded ZIP archive with traversal guards,
 * secret/binary filtering, file-count caps, and total uncompressed byte caps.
 */
export async function extractSafeZipArchive(buffer: ArrayBuffer): Promise<ZipImportResult> {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);

  if (entries.length > MAX_ZIP_FILES) {
    throw new Error(`ZIP exceeds maximum allowed file count (${MAX_ZIP_FILES}).`);
  }

  // Validate raw entries against traversal BEFORE checking common root folder
  const validEntries: Array<{ entry: JSZip.JSZipObject; rawPath: string }> = [];
  const skipped: Array<{ path: string; reason: string }> = [];

  for (const entry of entries) {
    try {
      const safeRaw = normalizeProjectPath(entry.name);
      validEntries.push({ entry, rawPath: safeRaw });
    } catch {
      skipped.push({ path: entry.name, reason: 'Unsafe path' });
    }
  }

  // Detect common top-level wrapper folder (e.g., "repo-main/src/index.ts")
  const rawNames = validEntries.map((e) => e.rawPath);
  const firstSegments = new Set(rawNames.map((n) => n.split('/')[0]).filter(Boolean));
  const shouldStripRoot =
    firstSegments.size === 1 && rawNames.every((n) => n.includes('/'));
  const rootPrefix = shouldStripRoot ? `${Array.from(firstSegments)[0]}/` : '';

  const files: ImportedZipFile[] = [];
  let totalBytes = 0;

  for (const { entry, rawPath } of validEntries) {
    const stripped = rootPrefix && rawPath.startsWith(rootPrefix)
      ? rawPath.slice(rootPrefix.length)
      : rawPath;

    if (!stripped) continue;

    let normalizedPath: string;
    try {
      normalizedPath = normalizeProjectPath(stripped);
    } catch {
      skipped.push({ path: stripped, reason: 'Unsafe path' });
      continue;
    }

    if (isIgnoredDirectoryPath(normalizedPath)) {
      skipped.push({ path: normalizedPath, reason: 'Ignored directory' });
      continue;
    }
    if (isSecretFilePath(normalizedPath)) {
      skipped.push({ path: normalizedPath, reason: 'Excluded secret file' });
      continue;
    }
    if (isBinaryFilePath(normalizedPath)) {
      skipped.push({ path: normalizedPath, reason: 'Binary file excluded' });
      continue;
    }

    const bytes = await entry.async('uint8array');
    if (bytes.byteLength > MAX_FILE_SIZE_BYTES) {
      skipped.push({ path: normalizedPath, reason: 'File exceeds 1 MB limit' });
      continue;
    }

    totalBytes += bytes.byteLength;
    if (totalBytes > MAX_ZIP_TOTAL_BYTES) {
      throw new Error(`ZIP uncompressed size exceeds ${MAX_ZIP_TOTAL_BYTES / (1024 * 1024)} MB limit.`);
    }

    const content = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    files.push({ path: normalizedPath, content });
  }

  return { files, skipped };
}

export async function createProjectZipBlob(
  projectName: string,
  files: ProjectFile[],
): Promise<Blob> {
  const zip = new JSZip();
  const safeFolder = projectName.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'codemind-project';
  const root = zip.folder(safeFolder) ?? zip;

  for (const file of files) {
    if (isSecretFilePath(file.path)) continue;
    root.file(file.path, file.content);
  }

  return zip.generateAsync({ type: 'blob' });
}
