import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  createId,
  localFileRepo,
  localMemoryRepo,
  localProjectRepo,
  localSnapshotRepo,
} from '@/lib/storage/local-repositories';
import {
  createProjectZipBlob,
  extractSafeZipArchive,
} from '@/features/project/zip-service';

describe('IndexedDB Local Persistence & Safe ZIP Service', () => {
  it('persists projects, files, snapshots, and restores snapshot state', async () => {
    const project = await localProjectRepo.create({
      name: 'Persistence Test',
      framework: 'react',
      files: [{ path: 'src/index.ts', content: 'export const v = 1;' }],
    });

    const snap = await localSnapshotRepo.createFromCurrentFiles(
      project.id,
      'Before edit',
      'manual',
    );
    await localFileRepo.upsert(project.id, 'src/index.ts', 'export const v = 2;');

    const edited = await localFileRepo.getByPath(project.id, 'src/index.ts');
    expect(edited?.content).toBe('export const v = 2;');
    expect(edited?.version).toBe(2);

    await localSnapshotRepo.restore(snap.id);
    const restored = await localFileRepo.getByPath(project.id, 'src/index.ts');
    expect(restored?.content).toBe('export const v = 1;');

    await localMemoryRepo.upsert({
      id: createId('mem'),
      projectId: project.id,
      title: 'Test Decision',
      context: 'Testing Dexie persistence',
      decision: 'Use Dexie',
      rationale: 'Offline support',
      alternatives: [],
      consequences: [],
      affectedFiles: ['src/index.ts'],
      category: 'Database',
      status: 'accepted',
      source: 'manual',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const memories = await localMemoryRepo.listByProject(project.id);
    expect(memories).toHaveLength(1);
    expect(memories[0]?.title).toBe('Test Decision');
  });

  it('exports safe project ZIP and strips secret/traversal entries on import', async () => {
    const zip = new JSZip();
    zip.file('my-repo/src/app.ts', 'export const ok = true;');
    zip.file('my-repo/.env.local', 'SECRET=123');
    zip.file('my-repo/logo.png', 'pngbytes');
    zip.file('my-repo/node_modules/pkg/index.js', 'ignored');

    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    const extracted = await extractSafeZipArchive(buffer);

    expect(extracted.files.map((f) => f.path)).toEqual(['src/app.ts']);
    expect(extracted.skipped.length).toBe(3);

    const exportedBlob = await createProjectZipBlob('demo', [
      {
        id: '1',
        projectId: 'p1',
        path: 'src/app.ts',
        name: 'app.ts',
        content: 'export const ok = true;',
        language: 'typescript',
        size: 23,
        version: 1,
        updatedAt: 1,
      },
    ]);
    expect(exportedBlob.size).toBeGreaterThan(0);
  });
});
