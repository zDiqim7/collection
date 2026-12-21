import type { ImageMetadata } from 'astro';

export type SearchItemType = 'wall' | 'link' | 'doc';

export interface SearchItem {
  id: string;
  type: SearchItemType;
  title: string;
  subtitle: string;
  category: string;
  keywords: string;
  url: string;
  thumb?: string;
  rawCopy?: string;
}

export function getSearchIndex(baseUrl = '/collection'): {
  items: SearchItem[];
  counts: { walls: number; links: number; docs: number };
} {
  const base = baseUrl.replace(/\/$/, '');
  const items: SearchItem[] = [];

  // 1. Scan Wallpapers (.png)
  const wallModules = import.meta.glob<{ default: ImageMetadata }>(
    '../../assets/wallpapers/*.png',
    { eager: true }
  );

  const wallEntries = Object.entries(wallModules).sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  for (const [path, mod] of wallEntries) {
    const filename = path.split('/').pop() || 'wallpaper.png';
    const res = `${mod.default.width}x${mod.default.height}`;
    items.push({
      id: `wall-${filename}`,
      type: 'wall',
      title: filename,
      subtitle: `${res} · PNG`,
      category: 'Wallpapers',
      keywords: `${filename} ${res} wallpaper png visual`.toLowerCase(),
      url: `${base}/walls?preview=${encodeURIComponent(filename)}`,
      thumb: mod.default.src,
    });
  }

  // 2. Parse LINKS.md
  const linksRaw = import.meta.glob('../../links/links.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const linksContent = (Object.values(linksRaw)[0] as string) || '';
  let currentCategory = 'General';
  let linkCounter = 0;

  for (const line of linksContent.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
      currentCategory = trimmed.replace(/^#{2,3}\s+/, '').trim();
      continue;
    }

    const mdMatch = trimmed.match(/^-\s+\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(?:\s*[-–—:]\s*(.+))?$/);
    if (mdMatch) {
      const title = mdMatch[1].trim();
      const url = mdMatch[2].trim();
      const desc = (mdMatch[3] || '').trim();
      const domain = url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

      items.push({
        id: `link-${linkCounter++}`,
        type: 'link',
        title,
        subtitle: desc ? `${domain} — ${desc}` : domain,
        category: currentCategory,
        keywords: `${title} ${desc} ${currentCategory} ${url}`.toLowerCase(),
        url,
      });
    }
  }

  // 3. Scan Docs (.md)
  const docModules = import.meta.glob('../../docs/**/*.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  const docEntries = Object.entries(docModules)
    .filter(([path]) => !path.endsWith('README.md'))
    .sort(([a], [b]) => a.localeCompare(b));

  for (const [path, content] of docEntries) {
    const relative = path.replace(/^.*\/docs\//, '');
    const parts = relative.split('/');
    const folder = parts.length > 1 ? parts[0] : 'general';
    const name = parts[parts.length - 1];
    const raw = content as string;

    items.push({
      id: `doc-${relative}`,
      type: 'doc',
      title: name,
      subtitle: `docs/${relative}`,
      category: folder,
      keywords: `${name} ${relative} ${folder} ${raw.slice(0, 4000)}`.toLowerCase(),
      url: `${base}/docs?doc=${encodeURIComponent(relative)}`,
      rawCopy: raw,
    });
  }

  return {
    items,
    counts: {
      walls: wallEntries.length,
      links: linkCounter,
      docs: docEntries.length,
    },
  };
}