import { Pic } from './Pic';

export type CardState = 'idle' | 'glow' | 'dim' | 'right' | 'wrong';
export interface PictureCardProps {
  pic: string;
  label?: string;
  onTap?: () => void;
  /** adds data-answer for the automated player. Always set it on answer cards. */
  answer?: 'right' | 'wrong';
  state?: CardState;
  size?: 's' | 'm' | 'l' | 'xl';
  disabled?: boolean;
  class?: string;
}

/** Big picture on a card. Optional label in the reading font. */
export function PictureCard(p: PictureCardProps) {
  const st = p.state || 'idle';
  return (
    <button type="button" class={'rb-card rb-card-' + (p.size || 'm') + ' is-' + st + ' ' + (p.class || '')}
      data-answer={p.answer} data-pic={p.pic} disabled={p.disabled || st === 'dim'}
      onClick={() => { if (p.onTap) p.onTap(); }}>
      <span class="rb-card-pic"><Pic id={p.pic} /></span>
      {p.label ? <span class="rb-card-label">{p.label}</span> : null}
    </button>
  );
}
