import { useState } from 'react';

/** Where a game's images live: files in /public, else the wiki's CDN (see scripts/resolve-images.mjs). */
export interface ImageSources {
  base: string;
  local: string[];
  remote: Record<string, string>;
}

const registry: { local: Set<string>; remote: Record<string, string>; base: string }[] = [];

/** Each game registers its image-sources.json once, when its data module loads. */
export function registerImageSources(sources: ImageSources) {
  registry.push({ local: new Set(sources.local), remote: sources.remote, base: sources.base });
}

/** Resolve an image path from the data: a full URL as is, else the file in /public (e.g. extracted from the game, as .webp) or the wiki URL. */
export function resolveImage(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path)) return path;
  const webp = path.replace(/\.[a-z]+$/i, '.webp');
  for (const s of registry) {
    if (s.local.has(path)) return path;
    if (s.local.has(webp)) return webp;
    const r = s.remote[path];
    if (r) return r.startsWith('http') ? r : s.base + r;
  }
  return undefined;
}

interface Props {
  src: string | null | undefined;
  alt: string;
  size?: number;
  className?: string;
  rounded?: boolean;
  /** Load at once instead of when scrolled into view (lazy loading misses images inside scroll boxes). */
  eager?: boolean;
}

export default function Img({ src, alt, size, className = '', rounded, eager }: Props) {
  const url = resolveImage(src);
  const [failed, setFailed] = useState(false);
  const style = size ? { width: size, height: size } : undefined;
  if (!url || failed) {
    const initials = alt.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return (
      <span className={`img-fallback ${rounded ? 'rounded' : ''} ${className}`} style={style} title={alt} aria-label={alt}>
        {initials}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      loading={eager ? undefined : 'lazy'}
      className={`${rounded ? 'rounded' : ''} ${className}`}
      style={style}
      onError={() => setFailed(true)}
    />
  );
}
