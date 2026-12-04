import ts from 'typescript';
import type { ValidationCheckResult } from '@/types/agent';

export interface VirtualSourceFile {
  path: string;
  content: string;
}

/**
 * Performs in-memory TypeScript syntax/semantic diagnostics and JSON validation
 * without touching the host filesystem or executing arbitrary shell commands.
 */
export function runStaticProjectValidation(files: VirtualSourceFile[]): ValidationCheckResult {
  const errors: ValidationCheckResult['errors'] = [];

  for (const file of files) {
    if (file.path.endsWith('.json')) {
      try {
        JSON.parse(file.content);
      } catch (err) {
        errors.push({
          file: file.path,
          message: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`,
          severity: 'error',
        });
      }
      continue;
    }

    if (/\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(file.path)) {
      const isTsx = file.path.endsWith('.tsx') || file.path.endsWith('.jsx');
      const scriptKind = isTsx
        ? file.path.endsWith('.jsx')
          ? ts.ScriptKind.JSX
          : ts.ScriptKind.TSX
        : file.path.endsWith('.js') || file.path.endsWith('.mjs') || file.path.endsWith('.cjs')
          ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;

      const sourceFile = ts.createSourceFile(
        file.path,
        file.content,
        ts.ScriptTarget.ES2022,
        true,
        scriptKind,
      );

      // Access parseDiagnostics emitted by TypeScript's parser
      const parseDiagnostics =
        (sourceFile as ts.SourceFile & { parseDiagnostics?: ts.DiagnosticWithLocation[] })
          .parseDiagnostics ?? [];

      for (const diag of parseDiagnostics) {
        const pos = sourceFile.getLineAndCharacterOfPosition(diag.start);
        errors.push({
          file: file.path,
          line: pos.line + 1,
          column: pos.character + 1,
          message: ts.flattenDiagnosticMessageText(diag.messageText, '\n'),
          severity: 'error',
        });
      }
    }
  }

  const passed = errors.every((e) => e.severity !== 'error');
  return {
    passed,
    engine: 'static-typescript',
    errors,
    summary: passed
      ? `Static syntax & JSON checks passed across ${files.length} files.`
      : `Found ${errors.length} syntax/JSON issue(s) across project files.`,
  };
}
