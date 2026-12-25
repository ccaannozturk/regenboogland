import type { ComponentChildren } from 'preact';

export interface BigButtonProps {
  children?: ComponentChildren;
  onClick?: (e: MouseEvent) => void;
  kind?: 'primary' | 'secondary' | 'green' | 'pink' | 'ghost' | 'round';
  size?: 's' | 'm' | 'l';
  disabled?: boolean;
  label?: string;
  class?: string;
  testid?: string;
  answer?: 'right' | 'wrong';
  id?: string;
}

/** Tactile, rounded button. At least 72 CSS px high at 960x600. Always give round (icon-only) buttons a `label`. */
export function BigButton(p: BigButtonProps) {
  return (
    <button type="button" id={p.id} class={'rb-btn rb-btn-' + (p.kind || 'primary') + ' rb-btn-' + (p.size || 'm') + ' ' + (p.class || '')}
      disabled={p.disabled} aria-label={p.label} data-testid={p.testid} data-answer={p.answer}
      onClick={(e) => { if (!p.disabled && p.onClick) p.onClick(e as unknown as MouseEvent); }}>
      <span class="rb-btn-in">{p.children}</span>
    </button>
  );
}
