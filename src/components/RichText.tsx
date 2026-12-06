import type { ReactNode } from 'react';

/** Renders cleaned wiki text: lines starting with "*" become bullet lists, others paragraphs. */
export default function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{l}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('*')) list.push(line.replace(/^\*+\s*/, ''));
    else { flush(); out.push(<p key={out.length}>{line}</p>); }
  }
  flush();
  return <div className="rich">{out}</div>;
}
