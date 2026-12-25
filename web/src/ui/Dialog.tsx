import type { ComponentChildren } from 'preact';
import { pushBack } from '@/native/bridge';
import { useEffect } from 'preact/hooks';

/** Modal card. Hardware back closes it (onClose). */
export function Dialog(p: { title?: string; children?: ComponentChildren; onClose?: () => void; wide?: boolean; testid?: string }) {
  useEffect(() => (p.onClose ? pushBack(p.onClose) : undefined), [p.onClose]);
  return (
    <div class="rb-dialog-back" onClick={(e) => { if (e.target === e.currentTarget && p.onClose) p.onClose(); }}>
      <div class={'rb-dialog' + (p.wide ? ' is-wide' : '')} role="dialog" data-testid={p.testid}>
        {p.title ? <h2 class="rb-dialog-title">{p.title}</h2> : null}
        <div class="rb-dialog-body">{p.children}</div>
      </div>
    </div>
  );
}
