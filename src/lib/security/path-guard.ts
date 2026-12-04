export const MAX_FILE_SIZE_BYTES = 1024 * 1024; // 1 MB per text file
export const MAX_ZIP_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB total extracted ZIP
export const MAX_ZIP_FILES = 1000;

const IGNORED_DIRECTORY_NAMES = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'coverage',
  '.turbo',
  '.cache',
  'out',
]);

const SECRET_FILE_PATTERNS: RegExp[] = [
  /^\.env$/i,
  /^\.env\..+/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /^id_rsa(\.pub)?$/i,
  /^id_ed25519(\.pub)?$/i,
  /^\.npmrc$/i,
  /^secrets?\.(json|ya?ml|toml)$/i,
];

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tiff',
  'woff', 'woff2', 'ttf', 'eot', 'otf',
  'pdf', 'zip', 'tar', 'gz', '7z', 'rar',
  'exe', 'dll', 'so', 'dylib', 'bin', 'wasm',
  'mp3', 'mp4', 'wav', 'avi', 'mov', 'webm',
  'sqlite', 'db', 'lockb',
]);

export class UnsafePathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafePathError';
  }
}

/**
 * Normalizes a workspace-relative path and rejects path traversal, drive letters,
 * null bytes, and leading slashes.
 */
export function normalizeProjectPath(rawPath: string): string {
  if (!rawPath || typeof rawPath !== 'string') {
    throw new UnsafePathError('File path must be a non-empty string.');
  }
  if (rawPath.includes('\0')) {
    throw new UnsafePathError('File path contains null bytes.');
  }

  const unified = rawPath.replace(/\\/g, '/').trim();
  if (unified.startsWith('/') || /^[a-zA-Z]:/.test(unified)) {
    throw new UnsafePathError(`Absolute paths are not allowed: ${rawPath}`);
  }

  const segments = unified.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (segments.length === 0) {
    throw new UnsafePathError('File path resolves to empty.');
  }

  for (const seg of segments) {
    if (seg === '..') {
      throw new UnsafePathError(`Path traversal ("..") is not allowed: ${rawPath}`);
    }
  }

  return segments.join('/');
}

export function isIgnoredDirectoryPath(normalizedPath: string): boolean {
  const segments = normalizedPath.split('/');
  return segments.some((seg) => IGNORED_DIRECTORY_NAMES.has(seg));
}

export function isSecretFilePath(normalizedPath: string): boolean {
  const baseName = normalizedPath.split('/').pop() ?? normalizedPath;
  return SECRET_FILE_PATTERNS.some((pattern) => pattern.test(baseName));
}

export function isBinaryFilePath(normalizedPath: string): boolean {
  const baseName = normalizedPath.split('/').pop() ?? normalizedPath;
  const dot = baseName.lastIndexOf('.');
  if (dot === -1) return false;
  const ext = baseName.slice(dot + 1).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function parseGitignorePatterns(gitignoreContent: string): string[] {
  return gitignoreContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

export function matchesGitignore(normalizedPath: string, patterns: string[]): boolean {
  if (patterns.length === 0) return false;

  const segments = normalizedPath.split('/');
  const fileName = segments[segments.length - 1] ?? normalizedPath;

  for (const rawPattern of patterns) {
    if (rawPattern.startsWith('!')) continue;
    const pattern = rawPattern.replace(/^\/+/, '').replace(/\/+$/, '');
    if (!pattern) continue;

    if (pattern.startsWith('*.')) {
      const ext = pattern.slice(1);
      if (fileName.endsWith(ext)) return true;
      continue;
    }

    if (normalizedPath === pattern || normalizedPath.startsWith(`${pattern}/`)) {
      return true;
    }
    if (segments.includes(pattern)) {
      return true;
    }
  }

  return false;
}

export function shouldIndexFile(
  normalizedPath: string,
  sizeBytes: number,
  gitignorePatterns: string[] = [],
): boolean {
  if (sizeBytes > MAX_FILE_SIZE_BYTES) return false;
  if (isIgnoredDirectoryPath(normalizedPath)) return false;
  if (isSecretFilePath(normalizedPath)) return false;
  if (isBinaryFilePath(normalizedPath)) return false;
  if (matchesGitignore(normalizedPath, gitignorePatterns)) return false;
  return true;
}
