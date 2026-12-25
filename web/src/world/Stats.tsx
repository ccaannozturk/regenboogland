import { useStore } from '@/core/store';
import { Icon } from './icons';

/** Stars and gems pill. */
export function Stats() {
  const d = useStore();
  return (
    <div class="rb-stats" data-testid="stats">
      <span class="rb-stat"><span class="rb-stat-ic"><Icon.star /></span><b data-testid="stars">{d.stars}</b></span>
      <span class="rb-stat"><span class="rb-stat-ic"><Icon.gem /></span><b>{d.gems}</b></span>
    </div>
  );
}

export function BackButton(p: { onClick: () => void; label?: string }) {
  return <button type="button" class="rb-icon-btn rb-back" aria-label={p.label || 'Terug'} data-testid="back" onClick={p.onClick}><Icon.back /></button>;
}
