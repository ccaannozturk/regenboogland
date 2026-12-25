export interface PipState { ok: boolean; hinted: boolean }
/** One star pip per item: empty = to do, gold = done, soft gold = done with help. */
export function ProgressPips(p: { total: number; done: PipState[]; index: number }) {
  const pips = [];
  for (let i = 0; i < p.total; i++) {
    const d = p.done[i];
    const cls = d ? (d.ok && !d.hinted ? 'is-full' : 'is-help') : i === p.index ? 'is-now' : '';
    pips.push(
      <svg key={i} class={'rb-pip ' + cls} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />
      </svg>,
    );
  }
  return <div class="rb-pips" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done.length}>{pips}</div>;
}
