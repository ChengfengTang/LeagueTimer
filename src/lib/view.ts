import { formatSeconds } from './cooldowns';
import type { GameData } from './ddragon';
import type { Enemy, Timer, TimerKey } from './state';

const SOON_SECONDS = 15;
const JUST_READY_MS = 10_000;

export function ownerName(enemy: Enemy, data: GameData): string {
  return (enemy.championId && data.champions[enemy.championId]?.name) || enemy.role;
}

export interface TimerInfo {
  name: string;
  icon: string | null;
  untimedLabel: string;
}

export function timerInfo(enemy: Enemy, key: TimerKey, data: GameData): TimerInfo {
  if (key === 'ult') {
    const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
    return {
      name: champion?.ultName ?? 'Ultimate',
      icon: champion?.ultIcon ?? null,
      untimedLabel: champion ? 'Enter cooldown' : 'Pick champion',
    };
  }
  const spell = data.spells[enemy.spells[key === 'spell0' ? 0 : 1]];
  return {
    name: spell?.name ?? 'Choose spell',
    icon: spell?.icon ?? null,
    untimedLabel: 'Not timed',
  };
}

export interface TimerView {
  state: 'ready' | 'just-ready' | 'down' | 'soon' | 'untimed';
  running: boolean;
  remaining: number;
  /** Share of the cooldown still left, from 1 down to 0. */
  progress: number;
}

export function timerView(
  timer: Timer | undefined,
  cooldown: number | null,
  now: number,
): TimerView {
  const total = timer ? (timer.endsAt - timer.startedAt) / 1000 : 0;
  // `now` can lag the click by one tick, which would briefly show an extra second.
  const remaining = timer ? Math.min(total, (timer.endsAt - now) / 1000) : 0;
  if (remaining > 0) {
    return {
      state: remaining <= SOON_SECONDS ? 'soon' : 'down',
      running: true,
      remaining,
      progress: remaining / total,
    };
  }
  let state: TimerView['state'] = 'ready';
  if (cooldown === null) state = 'untimed';
  else if (timer && now - timer.endsAt < JUST_READY_MS) state = 'just-ready';
  return { state, running: false, remaining: 0, progress: 0 };
}

export function timerLabel(
  owner: string,
  info: TimerInfo,
  cooldown: number | null,
  view: TimerView,
): string {
  if (view.running) return `Clear ${owner} ${info.name} timer`;
  if (cooldown === null) return `${owner} ${info.name}: ${info.untimedLabel}`;
  return `Start ${owner} ${info.name}, ${formatSeconds(cooldown)}`;
}
