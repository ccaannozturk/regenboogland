import type { ComponentChildren } from 'preact';
import type { CardState } from './PictureCard';

export interface TileProps {
  children?: ComponentChildren;
  text?: string;
  onTap?: () => void;
  answer?: 'right' | 'wrong';
  state?: CardState;
  size?: 's' | 'm' | 'l' | 'xl';
  colour?: 'purple' | 'pink' | 'blue' | 'green' | 'orange' | 'yellow';
  disabled?: boolean;
  class?: string;
  /** read as a letter/word (Andika). default true */
  read?: boolean;
}

/** Square tile with a letter, word or number: for answers that are text. */
export function Tile(p: TileProps) {
  const st = p.state || 'idle';
  return (
    <button type="button" class={'rb-tile rb-tile-' + (p.size || 'm') + ' rb-tile-' + (p.colour || 'purple') + ' is-' + st + ' ' + (p.class || '') + (p.read === false ? '' : ' rb-read')}
      data-answer={p.answer} disabled={p.disabled || st === 'dim'} onClick={() => { if (p.onTap) p.onTap(); }}>
      {p.children ?? p.text}
    </button>
  );
}
