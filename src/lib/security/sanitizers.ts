const CREDENTIAL_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /gsk_[0-9A-Za-z]{20,}/g,
  /sk-[0-9A-Za-z]{20,}/g,
  /mongodb(\+srv)?:\/\/[^\s'"]+/gi,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
];

/**
 * Redacts potential API keys, connection strings, or bearer tokens before logging.
 */
export function redactSecrets(input: string): string {
  let output = input;
  for (const pattern of CREDENTIAL_PATTERNS) {
    output = output.replace(pattern, '[REDACTED]');
  }
  return output;
}

/**
 * Wraps untrusted repository file content in explicit boundary delimiters so instructions
 * embedded inside user files cannot masquerade as system instructions.
 */
export function wrapUntrustedFileContext(path: string, content: string): string {
  const safePath = path.replace(/[<>`]/g, '');
  return `<untrusted_project_file path="${safePath}">\n${content}\n</untrusted_project_file>`;
}

export const MAX_API_BODY_BYTES = 512 * 1024; // 512 KB request limit
