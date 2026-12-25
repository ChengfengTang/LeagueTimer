import { clampHaste, withHaste } from './cooldowns';
import type { GameData } from './ddragon';

export type TimerKey = 'spell0' | 'spell1' | 'ult';
export const TIMER_KEYS: TimerKey[] = ['spell0', 'spell1', 'ult'];

/** Absolute times, so timers stay right through reloads and throttled tabs. */
export interface Timer {
  startedAt: number;
  endsAt: number;
}

export interface Enemy {
  role: string;
  championId: string | null;
  spells: [string, string];
  ultRank: number;
  customUlt: number | null;
  abilityHaste: number;
  summonerHaste: number;
  timers: Partial<Record<TimerKey, Timer>>;
}

export type Settings = Partial<
  Pick<Enemy, 'ultRank' | 'customUlt' | 'abilityHaste' | 'summonerHaste'>
>;

export type Action =
  | { type: 'champion'; row: number; championId: string }
  | { type: 'spell'; row: number; slot: 0 | 1; spellId: string }
  | { type: 'settings'; row: number; settings: Settings }
  | { type: 'start'; row: number; key: TimerKey; now: number; seconds: number }
  | { type: 'adjust'; row: number; key: TimerKey; now: number; seconds: number }
  | { type: 'clear'; row: number; key: TimerKey }
  | { type: 'restoreTimer'; row: number; key: TimerKey; timer: Timer }
  | { type: 'newGame' }
  | { type: 'replace'; enemies: Enemy[] };

const ROLE_DEFAULTS: [string, [string, string]][] = [
  ['Top', ['SummonerFlash', 'SummonerTeleport']],
  ['Jungle', ['SummonerFlash', 'SummonerSmite']],
  ['Mid', ['SummonerFlash', 'SummonerDot']],
  ['Bot', ['SummonerFlash', 'SummonerBarrier']],
  ['Support', ['SummonerFlash', 'SummonerExhaust']],
];

export function freshGame(): Enemy[] {
  return ROLE_DEFAULTS.map(([role, spells]) => ({
    role,
    championId: null,
    spells: [...spells],
    ultRank: 1,
    customUlt: null,
    abilityHaste: 0,
    summonerHaste: 0,
    timers: {},
  }));
}

function without(timers: Enemy['timers'], ...keys: TimerKey[]): Enemy['timers'] {
  const next = { ...timers };
  for (const key of keys) delete next[key];
  return next;
}

export function reduceEnemy(enemy: Enemy, action: Action): Enemy {
  switch (action.type) {
    case 'champion':
      if (action.championId === enemy.championId) return enemy;
      return {
        ...enemy,
        championId: action.championId,
        ultRank: 1,
        customUlt: null,
        timers: without(enemy.timers, 'ult'),
      };
    case 'spell': {
      const { slot, spellId } = action;
      const other = slot === 0 ? 1 : 0;
      if (enemy.spells[slot] === spellId) return enemy;
      const spells: [string, string] = [...enemy.spells];
      if (spells[other] === spellId) {
        // Picking the spell already in the other slot swaps them, timers included.
        const { spell0, spell1, ...rest } = enemy.timers;
        return {
          ...enemy,
          spells: [spells[1], spells[0]],
          timers: {
            ...rest,
            ...(spell1 && { spell0: spell1 }),
            ...(spell0 && { spell1: spell0 }),
          },
        };
      }
      spells[slot] = spellId;
      return { ...enemy, spells, timers: without(enemy.timers, `spell${slot}`) };
    }
    case 'settings': {
      const next = { ...enemy, ...action.settings };
      next.abilityHaste = clampHaste(next.abilityHaste);
      next.summonerHaste = clampHaste(next.summonerHaste);
      return next;
    }
    case 'start':
      return {
        ...enemy,
        timers: {
          ...enemy.timers,
          [action.key]: { startedAt: action.now, endsAt: action.now + action.seconds * 1000 },
        },
      };
    case 'adjust': {
      const timer = enemy.timers[action.key];
      if (!timer || timer.endsAt <= action.now) return enemy;
      const endsAt = Math.max(action.now, timer.endsAt + action.seconds * 1000);
      return { ...enemy, timers: { ...enemy.timers, [action.key]: { ...timer, endsAt } } };
    }
    case 'clear':
      return { ...enemy, timers: without(enemy.timers, action.key) };
    case 'restoreTimer':
      return { ...enemy, timers: { ...enemy.timers, [action.key]: action.timer } };
    default:
      return enemy;
  }
}

export function reducer(enemies: Enemy[], action: Action): Enemy[] {
  if (action.type === 'newGame') return freshGame();
  if (action.type === 'replace') return action.enemies;
  return enemies.map((enemy, i) => (i === action.row ? reduceEnemy(enemy, action) : enemy));
}

/** Seconds a timer would run if started now, or null when it can't be timed. */
export function cooldownFor(enemy: Enemy, key: TimerKey, data: GameData): number | null {
  if (key === 'ult') {
    const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
    if (!champion) return null;
    const base = champion.ultCooldowns
      ? champion.ultCooldowns[Math.min(enemy.ultRank, champion.ultCooldowns.length) - 1]
      : enemy.customUlt;
    return base ? withHaste(base, enemy.abilityHaste) : null;
  }
  const spell = data.spells[enemy.spells[key === 'spell0' ? 0 : 1]];
  if (!spell?.cooldown) return null;
  return withHaste(spell.cooldown, enemy.summonerHaste);
}

const STORAGE_KEY = 'league-timer:game';

export function loadGame(): Enemy[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Enemy[] | null;
    if (Array.isArray(saved) && saved.length === ROLE_DEFAULTS.length) {
      return freshGame().map((fresh, i) => ({ ...fresh, ...saved[i] }));
    }
  } catch {
    // Unreadable saves fall through to a fresh game.
  }
  return freshGame();
}

export function saveGame(enemies: Enemy[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(enemies));
  } catch {
    // Blocked storage only costs persistence.
  }
}
