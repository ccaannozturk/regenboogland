import { today } from '@/core/clock';
import { allGames } from '@/core/gameRegistry';
import { getProgress } from '@/core/progress';
import { rng } from '@/core/rng';
import { timeToday } from '@/core/rewards';
import { store } from '@/core/store';
import { composeTrip } from '@/core/trip';
import type { TripStop } from '@/core/types';

/** Today's trip; composes it the first time it is asked for on a new day. */
export function ensureTrip(): { stops: TripStop[]; stop: number; done: boolean } {
  const day = today();
  if (store.data.trip.day !== day || !store.data.trip.stops.length) {
    const stops = composeTrip(allGames(), getProgress(), rng(), day);
    store.update((d) => {
      d.trip = { day, stop: 0, done: false, stops };
      d.flags.tripStarsAtStart = d.starsTotal;
      d.flags.tripStickersAtStart = d.rewards.stickers.length;
      d.flags.tripTimeAtStart = timeToday();
    });
  }
  const t = store.data.trip;
  return { stops: t.stops, stop: t.stop, done: t.done };
}

/** A stop's game was played to the end (or the child left it after finishing). */
export function completeStop(): void {
  store.update((d) => {
    const s = d.trip.stops[d.trip.stop];
    if (s) s.done = true;
    d.trip.stop = Math.min(d.trip.stop + 1, d.trip.stops.length - 1);
  });
}
export function finishTrip(): void {
  store.update((d) => {
    d.trip.done = true;
    d.trip.stops.forEach((s) => { s.done = true; });
    d.trip.stop = Math.max(0, d.trip.stops.length - 1);
  });
}
/** Minutes played since the trip began is over the parent's limit. Checked only between stops (never mid item). */
export function timeIsUp(): boolean {
  const spent = timeToday() - Number(store.data.flags.tripTimeAtStart || 0);
  return spent >= store.data.settings.sessionMin * 60000;
}
