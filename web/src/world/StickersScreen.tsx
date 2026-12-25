import { useState } from 'preact/hooks';
import { audio } from '@/audio';
import { content } from '@/core/content';
import { getProgress } from '@/core/progress';
import { useStore } from '@/core/store';
import { nav } from '@/nav';
import { BigButton, Dialog, Pic } from '@/ui';
import { BackButton, Stats } from './Stats';

const PALETTE = ['#ff8fb8', '#ffb866', '#ffd23f', '#6fd37f', '#5cc4ff', '#9d86ff', '#ff7a7a', '#4fd1c5', '#c79bff'];

/** A letter friend: a round creature wearing its letter. */
export function LetterFriend(p: { g: string; colour: string; sleepy?: boolean }) {
  return (
    <svg viewBox="0 0 120 130" class="rb-friend" aria-hidden="true">
      <ellipse cx="60" cy="122" rx="34" ry="6" fill="rgba(58,42,106,0.14)" />
      <path d="M26 54 Q22 22 38 14 Q44 30 50 34Z M94 54 Q98 22 82 14 Q76 30 70 34Z" fill={p.colour} />
      <ellipse cx="60" cy="70" rx="44" ry="46" fill={p.colour} />
      <ellipse cx="60" cy="82" rx="30" ry="26" fill="#fff" opacity="0.28" />
      <circle cx="44" cy="52" r="9" fill="#fff" /><circle cx="76" cy="52" r="9" fill="#fff" />
      <circle cx="46" cy="53" r="5" fill="#3a2a6a" /><circle cx="78" cy="53" r="5" fill="#3a2a6a" /><circle cx="48" cy="51" r="1.8" fill="#fff" /><circle cx="80" cy="51" r="1.8" fill="#fff" />
      <path d="M50 66 Q60 74 70 66" fill="none" stroke="#3a2a6a" stroke-width="3" stroke-linecap="round" />
      <rect x="34" y="76" width="52" height="38" rx="14" fill="#fffdf8" />
      <text x="60" y="106" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size={p.g.length > 2 ? 24 : p.g.length > 1 ? 32 : 38} fill="#3a2a6a">{p.g}</text>
    </svg>
  );
}

export function StickersScreen() {
  const d = useStore();
  const [open, setOpen] = useState('');
  const groups = content.curriculum().groups;
  const prog = getProgress();
  const got = new Set(d.rewards.stickers);
  const words = open ? content.words().filter((w) => w.g[0] === open).slice(0, 4) : [];
  return (
    <div class="rb-screen rb-stickers" data-testid="stickers">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Plakboek</span><span class="rb-top-sub">{got.size} letter-vriendjes</span></div><Stats /></div>
      <div class="rb-album">
        {groups.map((g, gi) => (
          <div key={g.id} class="rb-album-page">
            <div class="rb-album-title">{g.name}{!prog.isGroupOpen(g.id) ? ' (nog dicht)' : ''}</div>
            <div class="rb-album-row">
              {g.graphemes.map((x) => (
                <button key={x} type="button" class={'rb-sticker' + (got.has(x) ? ' is-got' : '')} data-testid={'sticker-' + x} onClick={() => { if (got.has(x)) { setOpen(x); void audio.playAll(['ph/' + x]); } else { audio.fx('tap'); } }} aria-label={got.has(x) ? 'Letter ' + x : 'Nog niet gevonden'}>
                  {got.has(x) ? <LetterFriend g={x} colour={PALETTE[(gi + x.charCodeAt(0)) % PALETTE.length]} /> : <span class="rb-sticker-empty">{x}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {open ? (
        <Dialog onClose={() => setOpen('')} testid="sticker-dialog">
          <div class="rb-friend-big"><LetterFriend g={open} colour={PALETTE[(groups.findIndex((g) => g.graphemes.indexOf(open) >= 0) + open.charCodeAt(0)) % PALETTE.length]} /></div>
          <div class="rb-friend-words">{words.map((w) => <button key={w.w} type="button" class="rb-friend-word" onClick={() => void audio.playAll(['w/' + w.w])}><Pic id={w.pic} /><span>{w.w}</span></button>)}</div>
          <div class="rb-friend-btns"><BigButton kind="secondary" onClick={() => void audio.playAll(['ph/' + open])}>Luister</BigButton><BigButton kind="green" onClick={() => setOpen('')}>Klaar</BigButton></div>
        </Dialog>
      ) : null}
    </div>
  );
}
