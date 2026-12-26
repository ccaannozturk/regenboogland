import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genMoney } from './gen';
import type { MoneyQ } from './gen';
import { decomposeAmount, numItem, tapEl, useAuto } from './kit';
import type { Denom } from './kit';
import { CastleBackdrop, MoneyArt } from './scene';
import './numbers.css';

/**
 * 9. numbers.money: pay with generic euro coins and notes (1, 2, 5, 10).
 * Any combination that equals the price counts as right!
 */
interface PaidCoin {
  uid: number;
  denom: Denom;
}

function MoneyBoard(p: { round: RoundApi<MoneyQ>; q: MoneyQ }) {
  const { round: r, q } = p;
  const [paid, setPaid] = useState<PaidCoin[]>([]);
  const paidRef = useRef<PaidCoin[]>([]);
  const nextUid = useRef(1);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    paidRef.current = [];
    setPaid([]);
  }, [r.index]);

  const totalPaid = paid.reduce((acc, c) => acc + c.denom, 0);

  const addCoin = (d: Denom): void => {
    if (r.locked) return;
    if (paidRef.current.length >= 28) { audio.fx('nudge'); return; }
    const item: PaidCoin = { uid: nextUid.current++, denom: d };
    paidRef.current = paidRef.current.concat(item);
    setPaid(paidRef.current);
    audio.fx('pop');
    void audio.play('n/' + d);
  };

  const removeCoin = (uid: number): void => {
    if (r.locked) return;
    paidRef.current = paidRef.current.filter((c) => c.uid !== uid);
    setPaid(paidRef.current);
    audio.fx('tap');
  };

  const undoLast = (): void => {
    if (r.locked || paidRef.current.length === 0) return;
    paidRef.current = paidRef.current.slice(0, paidRef.current.length - 1);
    setPaid(paidRef.current);
    audio.fx('tap');
  };

  const pay = (): void => {
    if (r.locked) return;
    const sum = paidRef.current.reduce((acc, c) => acc + c.denom, 0);
    const ok = sum === q.price;
    r.answer(ok);
  };

  useAuto(async () => {
    const host = rootRef.current;
    if (!host) return;
    // Clear any leftover coins if needed
    let guard = 0;
    while (paidRef.current.length > 0 && guard++ < 25) {
      const uBtn = host.querySelector('[data-testid="money-undo"]');
      if (uBtn) tapEl(uBtn);
      await wait(env.fast ? 6 : 60);
    }
    const plan = decomposeAmount(q.price, q.denoms);
    for (let i = 0; i < plan.length; i++) {
      const btn = host.querySelector('[data-coin="' + plan[i] + '"]');
      if (btn) tapEl(btn);
      await wait(env.fast ? 8 : 110);
    }
    await wait(env.fast ? 15 : 140);
    const payBtn = host.querySelector('[data-testid="money-pay"]');
    if (payBtn) tapEl(payBtn);
  });

  const hintPlan = r.phase === 'reveal' ? decomposeAmount(q.price, q.denoms) : [];

  return (
    <div class="nu-stage" ref={rootRef}>
      <CastleBackdrop />
      {hintPlan.length > 0 ? (
        <div class="nu-badge" style={{ marginBottom: 'calc(var(--u) * 0.14)', fontSize: 'calc(var(--u) * 0.44)' }}>
          {'Tip: ' + hintPlan.map((d) => '€' + d).join(' + ')}
        </div>
      ) : null}
      <div class="nu-money-top">
        <div class="nu-money-shop">
          <Pic id={q.shopItem.pic} />
          <div class="nu-money-tag" data-testid="money-price">{'€' + q.price}</div>
        </div>
        <div class="nu-money-tray" aria-label={'Betaald: ' + totalPaid + ' euro'}>
          {paid.length === 0 ? (
            <span class="nu-money-tray-hint">Tik op munten of briefjes</span>
          ) : (
            paid.map((c) => (
              <button
                type="button"
                key={c.uid}
                class="nu-money-paid-btn"
                aria-label={'Haal €' + c.denom + ' terug'}
                onClick={() => removeCoin(c.uid)}
              >
                <MoneyArt denom={c.denom} small />
              </button>
            ))
          )}
        </div>
      </div>

      <div class="nu-money-wallet" role="group">
        {q.denoms.map((d) => (
          <button
            type="button"
            key={d}
            class="nu-money-btn"
            data-coin={d}
            aria-label={'Leg €' + d + ' neer'}
            onClick={() => addCoin(d)}
          >
            <MoneyArt denom={d} />
          </button>
        ))}
      </div>

      <div class="nu-row">
        <button
          type="button"
          class="rb-btn rb-btn-secondary nu-action-btn"
          data-testid="money-undo"
          disabled={paid.length === 0}
          onClick={undoLast}
        >
          <span class="rb-btn-in">Terug</span>
        </button>
        <div class="nu-money-sum" data-testid="money-sum">{'€' + totalPaid}</div>
        <button
          type="button"
          class={'rb-btn rb-btn-green nu-action-btn' + (r.phase === 'reveal' ? ' is-glow' : '')}
          data-testid="money-pay"
          onClick={pay}
        >
          <span class="rb-btn-in">Betaal!</span>
        </button>
      </div>
    </div>
  );
}

function MoneyGame(props: GameProps) {
  const round = useRound<MoneyQ>({
    gameId: 'numbers.money',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.money.intro'],
    make: (ctx) => {
      const q = genMoney(ctx);
      return {
        item: q.item,
        skill: 'money',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Betaal maar" theme="rb-bg-numbers">
      <MoneyBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const money: GameDef = {
  id: 'numbers.money',
  island: 'numbers',
  title: 'Betaal maar',
  icon: 'munt',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map((n) => numItem('money', n)),
  Component: MoneyGame,
};
