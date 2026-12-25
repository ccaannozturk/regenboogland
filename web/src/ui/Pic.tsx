import { useState } from 'preact/hooks';

export function picUrl(id: string): string { return 'assets/img/' + id + '.webp'; }

function logMissingPic(id: string): void {
  const l = (window.__missingAssets = window.__missingAssets || []);
  if (l.indexOf(id) < 0) l.push(id);
}

/** A picture from assets/img by id. Draws a soft placeholder (and logs to window.__missingAssets) if the file is missing. */
export function Pic(p: { id: string; class?: string; alt?: string }) {
  const [bad, setBad] = useState<string>('');
  if (bad === p.id) return <div class={'rb-pic rb-pic-missing ' + (p.class || '')} data-pic={p.id}>?</div>;
  return (
    <img class={'rb-pic ' + (p.class || '')} data-pic={p.id} src={picUrl(p.id)} alt={p.alt ?? ''} draggable={false}
      onError={() => { logMissingPic(p.id); setBad(p.id); }} />
  );
}
