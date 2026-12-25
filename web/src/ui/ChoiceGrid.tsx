import { audio } from '@/audio';
import { PictureCard } from './PictureCard';
import { Tile } from './Tile';
import type { RoundApi } from './useRound';

export interface ChoiceOption {
  /** unique within the question */
  key: string;
  right: boolean;
  /** picture id (assets/img) -> shows a PictureCard */
  pic?: string;
  /** text/letter/word -> shows a Tile (or the label under a picture) */
  text?: string;
  /** audio id spoken when this option is tapped (e.g. 'w/kat'); played before the answer is judged */
  say?: string;
}
export interface ChoiceGridProps {
  round: RoundApi<unknown>;
  options: ChoiceOption[];
  /** card size */
  size?: 's' | 'm' | 'l' | 'xl';
  /** show the word under pictures */
  showLabels?: boolean;
  /** tile colour for text options */
  colour?: 'purple' | 'pink' | 'blue' | 'green' | 'orange' | 'yellow';
  /** called on every tap (after judging); e.g. to play the word */
  onPick?: (o: ChoiceOption) => void;
}

/**
 * The standard answer area: 2..6 big options (pictures or text). Judges taps through the round (first miss nudges, second
 * miss makes the right one glow), dims wrong ones, sets data-answer for automation. Columns are chosen from the option count.
 */
export function ChoiceGrid(p: ChoiceGridProps) {
  const r = p.round;
  const n = p.options.length;
  const rk = p.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);
  const cols = n <= 4 ? n : 3;
  const size = p.size || (n <= 2 ? 'xl' : n === 3 ? 'l' : n === 4 ? 'm' : 's');
  return (
    <div class={'rb-choices cols-' + cols + ' n-' + n} role="group">
      {p.options.map((o) => {
        const wrong = r.wrongKeys.indexOf(o.key) >= 0 && !o.right;
        const state = r.glowing(o.key) ? 'glow' : r.phase === 'success' && o.right ? 'right' : wrong ? 'dim' : 'idle';
        const tap = (): void => {
          if (r.locked) return;
          if (o.say) void audio.play(o.say);
          r.answer(o.right, o.key);
          if (p.onPick) p.onPick(o);
        };
        const ans = o.right ? 'right' : 'wrong';
        return o.pic ? (
          <PictureCard key={o.key} pic={o.pic} label={p.showLabels ? o.text : undefined} answer={ans} state={state} size={size} onTap={tap} />
        ) : (
          <Tile key={o.key} text={o.text} answer={ans} state={state} size={size} colour={p.colour} onTap={tap} />
        );
      })}
    </div>
  );
}
