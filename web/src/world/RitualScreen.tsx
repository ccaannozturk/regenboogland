import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { unicornsWaiting } from '@/core/rewards';
import { store, useStore } from '@/core/store';
import { nav } from '@/nav';
import { BigButton, Celebration, Sparky } from '@/ui';
import { Icon } from './icons';
import { RainbowArcs } from './Rainbow';
import { finishTrip } from './tripState';
import { RAINBOW_COLOURS } from '@/core/catalog';

/** End-of-day ritual: what she earned, the rainbow, an egg if one is ready, then Sparky goes to sleep. */
export function RitualScreen() {
  const d = useStore();
  const [sleep, setSleep] = useState(false);
  const stars = d.starsTotal - Number(d.flags.tripStarsAtStart ?? d.starsTotal);
  const friends = d.rewards.stickers.length - Number(d.flags.tripStickersAtStart ?? d.rewards.stickers.length);
  const eggs = unicornsWaiting();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    finishTrip();
    void audio.playAll(['v/ritual.title']);
    return () => { alive.current = false; };
  }, []);
  const bye = async (): Promise<void> => {
    if (sleep) return;
    setSleep(true);
    await audio.playAll(['v/ritual.bye']);
    if (!alive.current) return;
    await wait(1800);
    if (!alive.current) return;
    nav.home();
  };
  return (
    <div class="rb-screen rb-ritual" data-testid="ritual">
      <Celebration variant="fireworks" big />
      <div class="rb-ritual-col">
        <svg class="rb-ritual-rainbow" viewBox="0 0 800 420" aria-hidden="true"><RainbowArcs restored={d.rewards.rainbow} cx={400} cy={400} r={380} w={34} /></svg>
        <div class="rb-ritual-sparky"><Sparky mood={sleep ? 'sleep' : 'cheer'} /></div>
        <div class="rb-ritual-title">Wat een mooie dag!</div>
        <div class="rb-ritual-row">
          <span class="rb-ritual-chip"><span class="rb-stat-ic"><Icon.star /></span> +{Math.max(0, stars)}</span>
          {friends > 0 ? <span class="rb-ritual-chip">{friends} nieuwe letter-{friends === 1 ? 'vriendje' : 'vriendjes'}</span> : null}
          <span class="rb-ritual-chip">{d.rewards.rainbow} van {RAINBOW_COLOURS.length} regenboogkleuren</span>
        </div>
        <div class="rb-ritual-btns">
          {eggs > 0 ? <BigButton kind="pink" testid="ritual-egg" onClick={() => nav.replace({ name: 'unicorns' })}>Er is een ei!</BigButton> : null}
          <BigButton kind="secondary" testid="ritual-wardrobe" onClick={() => nav.go({ name: 'wardrobe' })}>Kleren</BigButton>
          <BigButton kind="green" testid="ritual-bye" onClick={() => void bye()}>Tot morgen!</BigButton>
        </div>
      </div>
      {sleep ? <div class="rb-night" data-testid="night"><div class="rb-night-sparky"><Sparky mood="sleep" /></div><div class="rb-night-text">Slaap lekker!</div></div> : null}
      <span class="rb-sr">{env.fast ? '' : ''}{store.data.stars}</span>
    </div>
  );
}
