import { useState } from 'react';
import sources from '../games/aoe3de/data/image-sources.json';

const local = new Set<string>(sources.local);
const remote = sources.remote as Record<string, string>;

/** Resolve an image path from the data: the file in /public (e.g. extracted from the game, as .webp) or the wiki URL. */
export function resolveImage(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (local.has(path)) return path;
  const webp = path.replace(/\.[a-z]+$/i, '.webp');
  if (local.has(webp)) return webp;
  const r = remote[path];
  return r ? (r.startsWith('http') ? r : sources.base + r) : undefined;
}

interface Props {
  src: string | null | undefined;
  alt: string;
  size?: number;
  className?: string;
  rounded?: boolean;
}

export default function Img({ src, alt, size, className = '', rounded }: Props) {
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
      loading="lazy"
      className={`${rounded ? 'rounded' : ''} ${className}`}
      style={style}
      onError={() => setFailed(true)}
    />
  );
}
