import fs from 'node:fs';
import path from 'node:path';
import type { MediaObject, MediaStore } from './sql.ts';

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
};

export function createLocalMediaStore(baseDir?: string): MediaStore {
  const rootDir = baseDir || path.resolve(process.cwd(), '.data', 'uploads');
  if (!fs.existsSync(rootDir)) {
    fs.mkdirSync(rootDir, { recursive: true });
  }

  function safeResolve(key: string): string {
    const cleaned = key.replace(/[^a-zA-Z0-9._/-]/g, '_').replace(/\.\.+/g, '');
    const target = path.resolve(rootDir, cleaned);
    if (!target.startsWith(rootDir)) {
      throw new Error('Invalid media key path.');
    }
    return target;
  }

  return {
    mode: 'local',
    async put(key: string, data: ArrayBuffer | Uint8Array, contentType: string): Promise<void> {
      const target = safeResolve(key);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
      fs.writeFileSync(target, buf);
      fs.writeFileSync(`${target}.meta.json`, JSON.stringify({ contentType }));
    },
    async get(key: string): Promise<MediaObject | null> {
      const target = safeResolve(key);
      if (!fs.existsSync(target)) return null;
      const buf = fs.readFileSync(target);
      let contentType = CONTENT_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream';
      const metaPath = `${target}.meta.json`;
      if (fs.existsSync(metaPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { contentType?: string };
          if (parsed.contentType) contentType = parsed.contentType;
        } catch {
          // Ignore malformed meta
        }
      }
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
      return { body: ab, contentType };
    },
    async delete(key: string): Promise<void> {
      const target = safeResolve(key);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      if (fs.existsSync(`${target}.meta.json`)) fs.unlinkSync(`${target}.meta.json`);
    },
  };
}
