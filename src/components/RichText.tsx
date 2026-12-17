import type { ReactNode } from 'react';

/** Renders cleaned wiki text: lines starting with "*" become bullet lists, "#" numbered lists, others paragraphs. */
export default function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  let kind: 'ul' | 'ol' = 'ul';
  const flush = () => {
    if (list.length) {
      const items = list.map((l, i) => <li key={i}>{l}</li>);
      out.push(kind === 'ol' ? <ol key={out.length}>{items}</ol> : <ul key={out.length}>{items}</ul>);
    }
    list = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([*#])+\s*/);
    if (m) {
      const k = m[1] === '#' ? 'ol' : 'ul';
      if (k !== kind) { flush(); kind = k; }
      list.push(line.slice(m[0].length));
    } else { flush(); out.push(<p key={out.length}>{line}</p>); }
  }
  flush();
  return <div className="rich">{out}</div>;
}
