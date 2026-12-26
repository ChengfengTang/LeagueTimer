import { clampHaste, withHaste } from './cooldowns';
import type { Ability, AbilityKey, Champion, GameData } from './ddragon';
import { adjustTimer, recordCast, takeBackCast, type Timer, type Timing } from './timer';

export type TimerKey = 'spell0' | 'spell1' | AbilityKey;

export interface Enemy {
  role: string;
  championId: string | null;
  spells: [string, string];
  ranks: Record<AbilityKey, number>;
  customUlt: number | null;
  abilityHaste: number;
  summonerHaste: number;
  timers: Partial<Record<TimerKey, Timer>>;
}

export type Settings = Partial<
  Pick<Enemy, 'ranks' | 'customUlt' | 'abilityHaste' | 'summonerHaste'>
>;

export type Action =
  | { type: 'champion'; row: number; championId: string }
  | { type: 'spell'; row: number; slot: 0 | 1; spellId: string }
  | { type: 'settings'; row: number; settings: Settings }
  | { type: 'cast'; row: number; key: TimerKey; now: number; timing: Timing }
  | { type: 'takeBack'; row: number; key: TimerKey; now: number }
  | { type: 'adjust'; row: number; key: TimerKey; now: number; seconds: number }
  | { type: 'restoreTimer'; row: number; key: TimerKey; timer: Timer | undefined }
  | { type: 'newGame' }
  | { type: 'replace'; enemies: Enemy[] };

const RANK_ONE: Enemy['ranks'] = { q: 1, w: 1, e: 1, ult: 1 };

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
    ranks: RANK_ONE,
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
        ranks: RANK_ONE,
        customUlt: null,
        timers: without(enemy.timers, 'q', 'w', 'e', 'ult'),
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
    case 'cast': {
      const timer = recordCast(enemy.timers[action.key], action.now, action.timing);
      return { ...enemy, timers: { ...enemy.timers, [action.key]: timer } };
    }
    case 'takeBack': {
      const timer = enemy.timers[action.key];
      const next = timer && takeBackCast(timer, action.now);
      return next
        ? { ...enemy, timers: { ...enemy.timers, [action.key]: next } }
        : { ...enemy, timers: without(enemy.timers, action.key) };
    }
    case 'adjust': {
      const timer = enemy.timers[action.key];
      if (!timer) return enemy;
      const next = adjustTimer(timer, action.now, action.seconds);
      return { ...enemy, timers: { ...enemy.timers, [action.key]: next } };
    }
    case 'restoreTimer':
      return action.timer
        ? { ...enemy, timers: { ...enemy.timers, [action.key]: action.timer } }
        : { ...enemy, timers: without(enemy.timers, action.key) };
    default:
      return enemy;
  }
}

export function reducer(enemies: Enemy[], action: Action): Enemy[] {
  if (action.type === 'newGame') return freshGame();
  if (action.type === 'replace') return action.enemies;
  return enemies.map((enemy, i) => (i === action.row ? reduceEnemy(enemy, action) : enemy));
}

export function championOf(enemy: Enemy, data: GameData): Champion | undefined {
  return enemy.championId ? data.champions[enemy.championId] : undefined;
}

export function abilityFor(enemy: Enemy, key: TimerKey, data: GameData): Ability | undefined {
  const champion = championOf(enemy, data);
  if (key === 'ult') return champion?.ult;
  return champion?.abilities.find((ability) => ability.key === key);
}

/** The timers an enemy has, in display order. */
export function timerKeys(enemy: Enemy, data: GameData): TimerKey[] {
  const abilities = championOf(enemy, data)?.abilities ?? [];
  return ['spell0', 'spell1', 'ult', ...abilities.map((ability) => ability.key)];
}

/** How a timer would run if started now, or null when it can't be timed. */
export function timingFor(enemy: Enemy, key: TimerKey, data: GameData): Timing | null {
  if (key === 'spell0' || key === 'spell1') {
    const spell = data.spells[enemy.spells[key === 'spell0' ? 0 : 1]];
    if (!spell?.cooldown) return null;
    return { seconds: withHaste(spell.cooldown, enemy.summonerHaste), charges: 1 };
  }
  const ability = abilityFor(enemy, key, data);
  if (!ability) return null;
  const rank = Math.min(enemy.ranks[key], ability.cooldowns?.length ?? 1) - 1;
  const base = ability.cooldowns?.[rank] ?? (key === 'ult' ? enemy.customUlt : null);
  if (!base) return null;
  return {
    seconds: ability.ignoresHaste ? base : withHaste(base, enemy.abilityHaste),
    charges: ability.charges?.[rank] ?? 1,
  };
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
