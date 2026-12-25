import { formatDuration } from './cooldowns';
import type { AbilityKey, GameData } from './ddragon';
import { abilityFor, championOf, type Enemy, type TimerKey } from './state';
import { chargeState, readyAt, type Timer, type Timing } from './timer';

const SOON_SECONDS = 15;
const JUST_READY_MS = 10_000;

export const HOTKEYS: Record<AbilityKey, string> = { q: 'Q', w: 'W', e: 'E', ult: 'R' };

export function ownerName(enemy: Enemy, data: GameData): string {
  return championOf(enemy, data)?.name ?? enemy.role;
}

export interface TimerInfo {
  name: string;
  /** null for summoner spells, which players can put on either key. */
  hotkey: string | null;
  icon: string | null;
  untimedLabel: string;
}

export function timerInfo(enemy: Enemy, key: TimerKey, data: GameData): TimerInfo {
  if (key === 'spell0' || key === 'spell1') {
    const spell = data.spells[enemy.spells[key === 'spell0' ? 0 : 1]];
    return {
      name: spell?.name ?? 'Choose spell',
      hotkey: null,
      icon: spell?.icon ?? null,
      untimedLabel: 'Not timed',
    };
  }
  const ability = abilityFor(enemy, key, data);
  if (!ability) {
    return { name: 'Ultimate', hotkey: null, icon: null, untimedLabel: 'Pick champion' };
  }
  return {
    name: ability.name,
    hotkey: HOTKEYS[key],
    icon: ability.icon,
    untimedLabel: key === 'ult' ? 'Enter cooldown' : 'Didn’t load',
  };
}

export interface TimerView {
  /** `partial` means some charges are left while others recharge. */
  state: 'ready' | 'just-ready' | 'partial' | 'down' | 'soon' | 'untimed';
  running: boolean;
  /** Whether the enemy can use it now, as far as the recorded casts show. */
  usable: boolean;
  /** Seconds until the ability, or its next charge, is back. */
  remaining: number;
  /** Share of that wait still left, from 1 down to 0. */
  progress: number;
  /** null for abilities that don't store charges. */
  charges: { available: number; max: number } | null;
}

export function timerView(
  timer: Timer | undefined,
  timing: Timing | null,
  tick: number,
): TimerView {
  // The tick can lag the click, which would briefly show an extra second.
  const now = timer ? Math.max(tick, timer.startedAt) : tick;
  const current = timer && chargeState(timer, now);
  const running = current !== undefined && current.missing > 0;
  const max = (running && timer?.charges?.max) || timing?.charges || 1;
  const available = running ? current.available : max;
  const waitMs = timer ? (timer.charges?.rechargeMs ?? timer.endsAt - timer.startedAt) : 0;
  const leftMs = running ? current.nextAt - now : 0;
  const back = timer ? readyAt(timer) : null;

  let state: TimerView['state'];
  if (running && available === 0) {
    state = leftMs <= Math.min(SOON_SECONDS * 1000, waitMs / 3) ? 'soon' : 'down';
  } else if (!timing && !running) {
    state = 'untimed';
  } else if (back !== null && now >= back && now - back < JUST_READY_MS) {
    state = 'just-ready';
  } else {
    state = running ? 'partial' : 'ready';
  }
  return {
    state,
    running,
    usable: available > 0 && state !== 'untimed',
    remaining: leftMs / 1000,
    progress: waitMs > 0 ? Math.min(1, leftMs / waitMs) : 0,
    charges: max > 1 ? { available, max } : null,
  };
}

export function timerLabel(
  owner: string,
  info: TimerInfo,
  timing: Timing | null,
  view: TimerView,
): string {
  const what = [owner, info.hotkey, info.name].filter(Boolean).join(' ');
  if (view.charges) {
    return `Use ${what}, ${view.charges.available} of ${view.charges.max} charges left`;
  }
  if (view.running) return `Clear ${what} timer`;
  if (!timing) return `${what}: ${info.untimedLabel}`;
  return `Start ${what}, ${formatDuration(timing.seconds)}`;
}
