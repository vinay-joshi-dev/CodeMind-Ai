import type { WebContainer } from '@webcontainer/api';
import type { ProjectFile } from '@/types/project';

export type ExecutionStatus =
  | 'idle'
  | 'unsupported'
  | 'booting'
  | 'installing'
  | 'running'
  | 'stopped'
  | 'error';

const ANSI_ESCAPE_REGEX = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
const SPINNER_ONLY_REGEX = /^[\s\\|/\-⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]+$/;

export function cleanTerminalChunk(raw: string): string[] {
  const stripped = raw.replace(ANSI_ESCAPE_REGEX, '').replace(/\r/g, '\n');
  return stripped
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0 && !SPINNER_ONLY_REGEX.test(line));
}

export interface ExecutionSupportCheck {
  supported: boolean;
  reason?: string;
}

export function checkWebContainerSupport(): ExecutionSupportCheck {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'Server-side rendering context.' };
  }
  if (!window.crossOriginIsolated) {
    return {
      supported: false,
      reason:
        'Browser cross-origin isolation (COOP/COEP) is inactive. Editing, AI features, diff review, static validation, and ZIP export remain fully functional.',
    };
  }
  if (typeof SharedArrayBuffer === 'undefined') {
    return {
      supported: false,
      reason: 'SharedArrayBuffer is unavailable in this browser environment.',
    };
  }
  return { supported: true };
}

function buildFileSystemTree(files: ProjectFile[]) {
  const root: Record<string, unknown> = {};

  for (const file of files) {
    const parts = file.path.split('/');
    let cursor = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (i === parts.length - 1) {
        cursor[part] = { file: { contents: file.content } };
      } else {
        if (!cursor[part]) {
          cursor[part] = { directory: {} };
        }
        cursor = (cursor[part] as { directory: Record<string, unknown> }).directory;
      }
    }
  }

  return root;
}

class WebContainerManager {
  private instance: WebContainer | null = null;
  private runningProcess: { kill: () => void } | null = null;

  async bootAndMount(files: ProjectFile[]): Promise<WebContainer> {
    const support = checkWebContainerSupport();
    if (!support.supported) {
      throw new Error(support.reason ?? 'WebContainers are not supported in this browser.');
    }

    if (!this.instance) {
      const { WebContainer: WebContainerClass } = await import('@webcontainer/api');
      this.instance = await WebContainerClass.boot();
    }

    const tree = buildFileSystemTree(files);
    await this.instance.mount(tree as Parameters<WebContainer['mount']>[0]);
    return this.instance;
  }

  async installDependencies(
    files: ProjectFile[],
    onOutput: (line: string) => void,
  ): Promise<number> {
    const container = await this.bootAndMount(files);
    const proc = await container.spawn('npm', ['install', '--no-audit', '--no-fund', '--progress=false']);
    this.runningProcess = proc;

    proc.output.pipeTo(
      new WritableStream({
        write(data) {
          for (const line of cleanTerminalChunk(data)) {
            onOutput(line);
          }
        },
      }),
    );

    const exitCode = await proc.exit;
    this.runningProcess = null;
    return exitCode;
  }

  async runDevServer(
    files: ProjectFile[],
    onOutput: (line: string) => void,
    onServerReady: (port: number, url: string) => void,
    onExit?: (exitCode: number) => void,
  ): Promise<void> {
    const container = await this.bootAndMount(files);

    container.on('server-ready', (port, url) => {
      onServerReady(port, url);
    });

    const proc = await container.spawn('npm', ['run', 'dev']);
    this.runningProcess = proc;

    proc.output.pipeTo(
      new WritableStream({
        write(data) {
          for (const line of cleanTerminalChunk(data)) {
            onOutput(line);
          }
        },
      }),
    );

    void proc.exit.then((code) => {
      if (this.runningProcess === proc) {
        this.runningProcess = null;
      }
      onExit?.(code);
    });
  }

  stop(): void {
    if (this.runningProcess) {
      this.runningProcess.kill();
      this.runningProcess = null;
    }
  }
}

export const webContainerManager = new WebContainerManager();
