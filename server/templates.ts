import JSZip from 'jszip';

export const MAX_TEMPLATE_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_ZIP_ENTRIES = 500;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MB per file

export interface ValidatedTemplateZip {
  bytes: Uint8Array;
  fileCount: number;
  manifest: Record<string, unknown>;
  hasIndexHtml: boolean;
}

function isSafeZipPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const parts = entryName.replace(/\\/g, '/').split('/');
  return !parts.some((p) => p === '..');
}

export async function validateAndInspectTemplateZip(bytes: Uint8Array): Promise<ValidatedTemplateZip> {
  if (bytes.byteLength === 0) {
    throw new Error('Uploaded ZIP file is empty.');
  }
  if (bytes.byteLength > MAX_TEMPLATE_ZIP_BYTES) {
    throw new Error('Template ZIP exceeds the 25 MB limit.');
  }
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);
  if (names.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Template ZIP contains too many files (max ${MAX_ZIP_ENTRIES}).`);
  }

  let fileCount = 0;
  let hasIndexHtml = false;
  let manifest: Record<string, unknown> = {};
  const fileList: string[] = [];

  for (const name of names) {
    if (!isSafeZipPath(name)) {
      throw new Error(`Unsafe file path inside ZIP: ${name}`);
    }
    const entry = zip.files[name];
    if (entry.dir) continue;
    fileCount += 1;
    const lower = name.toLowerCase();
    if (fileList.length < 100) fileList.push(name);
    if (lower === 'index.html' || lower.endsWith('/index.html')) {
      hasIndexHtml = true;
    }
    if (lower === 'template.json' || lower === 'manifest.json' || lower.endsWith('/template.json')) {
      const content = await entry.async('string');
      if (content.length <= 64 * 1024) {
        try {
          const parsed = JSON.parse(content);
          if (parsed && typeof parsed === 'object') {
            manifest = parsed as Record<string, unknown>;
          }
        } catch {
          // Ignore malformed manifest inside uploaded zip
        }
      }
    }
  }

  if (fileCount === 0) {
    throw new Error('Template ZIP contains no files.');
  }

  return {
    bytes,
    fileCount,
    hasIndexHtml,
    manifest: {
      ...manifest,
      hasIndexHtml,
      filesSample: fileList,
    },
  };
}

export async function extractIndexHtmlFromZip(bytes: Uint8Array): Promise<string | null> {
  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files).filter((f) => !f.dir && isSafeZipPath(f.name));
  // Prefer root index.html, otherwise shallowest */index.html
  const htmlCandidates = entries
    .filter((f) => /(^|\/)index\.html?$/i.test(f.name))
    .sort((a, b) => a.name.split('/').length - b.name.split('/').length);
  const chosen = htmlCandidates[0] || entries.find((f) => /\.html?$/i.test(f.name));
  if (!chosen) return null;
  const content = await chosen.async('uint8array');
  if (content.byteLength > MAX_ENTRY_UNCOMPRESSED_BYTES) return null;
  return new TextDecoder().decode(content);
}

export async function buildStarterTemplateZip(template: {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  version: string;
  engine: string;
  manifest: Record<string, unknown>;
}): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    'template.json',
    JSON.stringify(
      {
        id: template.id,
        slug: template.slug,
        name: template.name,
        category: template.category,
        description: template.description,
        version: template.version,
        engine: template.engine,
        exportedAt: new Date().toISOString(),
        ...template.manifest,
      },
      null,
      2
    )
  );
  zip.file(
    'README.md',
    `# ${template.name}\n\n` +
      `Slug: \`${template.slug}\` | Version: \`${template.version}\` | Category: \`${template.category}\`\n\n` +
      `${template.description}\n\n` +
      `## ShopCom Multi-Tenant Integration\n` +
      `- Engine: \`${template.engine}\`\n` +
      `- For custom uploaded templates, include an \`index.html\` at the root of the ZIP.\n` +
      `- For the built-in Full E-Commerce engine, ShopCom connects live tenant products, categories, coupons, reviews, 7-section Homepage Builder, Razorpay, Shiprocket, and WhatsApp settings automatically.\n`
  );
  if (template.engine === 'builtin_ecommerce') {
    zip.file(
      'config/default-sections.json',
      JSON.stringify(
        [
          { sectionType: 'banner', title: 'Featured Collection', subtitle: 'Crafted for modern shoppers.', ctaLabel: 'Shop Now' },
          { sectionType: 'productCarousel', title: 'Trending Products', subtitle: 'Best picks from our store.', ctaLabel: 'View All' },
          { sectionType: 'imageCarousel', title: 'Lookbook', subtitle: 'Highlights from our latest drop.', ctaLabel: 'Explore' },
          { sectionType: 'youtubeCarousel', title: 'Product Stories', subtitle: 'Watch demos and behind-the-scenes clips.', ctaLabel: 'Watch' },
          { sectionType: 'reviewCarousel', title: 'Customer Reviews', subtitle: 'Verified shopper feedback.', ctaLabel: 'Write a Review' },
        ],
        null,
        2
      )
    );
    zip.file(
      'index.html',
      `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${template.name.replace(/[<>&]/g, '')}</title></head>\n<body style="font-family:system-ui,sans-serif;background:#f8f5f0;color:#1b1714;padding:48px;text-align:center;">\n<h1>${template.name.replace(/[<>&]/g, '')}</h1>\n<p>${template.description.replace(/[<>&]/g, '')}</p>\n<p style="font-size:13px;color:#666;">Managed live by ShopCom built-in dual-theme e-commerce engine.</p>\n</body>\n</html>\n`
    );
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function decodeBase64ToBytes(raw: string): Uint8Array {
  const b64 = raw.includes(',') ? raw.split(',')[1] : raw;
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}
