import { describe, expect, it } from 'vitest';
import { filterOptions } from '../components/Picker';
import { clampHaste, formatDuration, formatSeconds, withHaste } from './cooldowns';
import { parseGameData, rankChoices, type RawChampions, type RawSpells } from './ddragon';
import {
  abilityColumns,
  chosenScale,
  DEFAULT_OVERLAY,
  fitScale,
  overlaySize,
  parseOverlaySettings,
} from './overlay';
import {
  freshGame,
  reducer,
  timerKeys,
  timingFor,
  type Action,
  type Enemy,
  type TimerKey,
} from './state';
import { chargeState, readyAt, recordCast, type Timer } from './timer';
import { TRACKED_ABILITIES } from './tracked';
import { timerView } from './view';

const ability = (name: string, cooldown: number[], maxammo = '-1') => ({
  name,
  cooldown,
  maxammo,
  image: { full: `${name}.png` },
});
const champion = (id: string, ult: number[], ultAmmo?: string, basic = [10, 9, 8, 7, 6]) => ({
  id,
  key: id,
  name: id,
  image: { full: `${id}.png` },
  spells: [
    ability(`${id} Q`, basic, id === 'Amumu' ? '2' : undefined),
    ability(`${id} W`, basic),
    ability(`${id} E`, basic),
    ability(`${id} R`, ult, ultAmmo),
  ],
});
const spell = (id: string, name: string, cooldown: number, modes = ['CLASSIC']) => ({
  id,
  name,
  cooldown: [cooldown],
  modes,
  image: { full: `${id}.png` },
});

const rawChampions: RawChampions = {
  data: {
    Ahri: champion('Ahri', [140, 120, 100]),
    Akali: champion('Akali', [120, 90, 60], undefined, [20, 19, 18, 17, 16]),
    Amumu: champion('Amumu', [150, 125, 100], undefined, [3, 3, 3, 3, 3]),
    Leblanc: champion('Leblanc', [45, 35, 25], '2'),
    Samira: champion('Samira', [5, 5, 5]),
    Shyvana: champion('Shyvana', [0, 0, 0]),
    Teemo: champion('Teemo', [0.25, 0.25, 0.25], '3'),
  },
};
const rawSpells: RawSpells = {
  data: {
    SummonerFlash: spell('SummonerFlash', 'Flash', 300),
    SummonerDot: spell('SummonerDot', 'Ignite', 180),
    SummonerSmite: spell('SummonerSmite', 'Smite', 15),
    SummonerSnowball: spell('SummonerSnowball', 'Mark', 80, ['ARAM']),
  },
};
// The source lists seven values per ability, whatever the number of ranks.
const none = { ammoRechargeTime: [0, 0, 0, 0, 0, 0, 0], maxAmmo: [-1, -1, -1, -1, -1, -1, -1] };
const chargeData = {
  Amumu: [
    { ammoRechargeTime: [16, 15, 14, 13, 12, 11, 10], maxAmmo: [2, 2, 2, 2, 2, 2, 2] },
    none,
    none,
    none,
  ],
  Leblanc: [
    none,
    none,
    none,
    { ammoRechargeTime: [5, 5, 5, 5, 5, 5, 5], maxAmmo: [2, 2, 2, 2, 2, 2, 2] },
  ],
  Teemo: [
    none,
    none,
    none,
    { ammoRechargeTime: [35, 30, 25, 20, 15, 10, 5], maxAmmo: [3, 4, 5, 6, 7, 8, 9] },
  ],
};
const data = parseGameData('16.24.1', rawChampions, rawSpells, chargeData);
const enemy = (changes: Partial<Enemy>): Enemy => ({ ...freshGame()[2]!, ...changes });
const seconds = (e: Enemy, key: TimerKey) => timingFor(e, key, data)?.seconds;

describe('haste', () => {
  it('uses 100 / (100 + haste)', () => {
    expect(withHaste(300, 0)).toBe(300);
    expect(withHaste(300, 100)).toBe(150);
    expect(withHaste(120, 20)).toBe(100);
  });

  it('applies ability haste to abilities and summoner haste to spells', () => {
    const e = enemy({ championId: 'Akali', abilityHaste: 100, summonerHaste: 50 });
    expect([seconds(e, 'ult'), seconds(e, 'w')]).toEqual([60, 10]);
    expect([seconds(e, 'spell0'), seconds(e, 'spell1')]).toEqual([200, 120]);
  });

  it('speeds up recharging, but not abilities that ignore haste', () => {
    expect(seconds(enemy({ championId: 'Amumu', abilityHaste: 100 }), 'q')).toBe(8);
    expect(seconds(enemy({ championId: 'Samira', abilityHaste: 100 }), 'ult')).toBe(5);
  });

  it('uses the rank of each ability', () => {
    const e = enemy({ championId: 'Akali', ranks: { q: 1, w: 5, e: 2, ult: 3 } });
    expect([seconds(e, 'w'), seconds(e, 'e'), seconds(e, 'ult')]).toEqual([16, 19, 60]);
  });

  it('keeps typed haste in range', () => {
    expect([clampHaste(-5), clampHaste(Number.NaN), clampHaste(9999)]).toEqual([0, 0, 500]);
  });
});

describe('Riot data', () => {
  it('lists tracked abilities after the spells and ultimate', () => {
    expect(timerKeys(enemy({ championId: 'Akali' }), data)).toEqual([
      'spell0',
      'spell1',
      'ult',
      'w',
      'e',
    ]);
    expect(timerKeys(enemy({ championId: 'Ahri' }), data)).toEqual(['spell0', 'spell1', 'ult']);
  });

  it('only tracks real ability keys, without repeats', () => {
    for (const keys of Object.values(TRACKED_ABILITIES)) expect(keys).toMatch(/^(?=.)Q?W?E?$/);
  });

  it('reads charges and recharge time per rank', () => {
    const teemo = data.champions.Teemo!.ult;
    expect([teemo.cooldowns, teemo.charges]).toEqual([
      [35, 30, 25],
      [3, 4, 5],
    ]);
    expect(data.champions.Leblanc!.ult).toMatchObject({ cooldowns: [45, 35, 25], charges: null });
  });

  it('never shows the gap between casts when recharge times are missing', () => {
    const { champions } = parseGameData('16.24.1', rawChampions, rawSpells);
    expect(champions.Teemo!.ult.cooldowns).toBeNull();
    expect(champions.Amumu!.abilities[0]!.cooldowns).toBeNull();
    expect(champions.Leblanc!.ult.cooldowns).toEqual([45, 35, 25]);
  });

  it('times ultimates without a listed cooldown from the entered one', () => {
    const e = enemy({ championId: 'Shyvana', abilityHaste: 100 });
    expect(timingFor(e, 'ult', data)).toBeNull();
    expect(seconds({ ...e, customUlt: 100 }, 'ult')).toBe(50);
  });

  it('asks for a rank only when it changes something', () => {
    const { Ahri, Samira, Shyvana, Teemo } = data.champions;
    expect([Ahri, Samira, Shyvana, Teemo].map((c) => rankChoices(c!.ult))).toEqual([3, 1, 1, 3]);
  });

  it("lists only Summoner's Rift spells and leaves Smite untimed", () => {
    expect(Object.keys(data.spells)).toEqual(['SummonerFlash', 'SummonerDot', 'SummonerSmite']);
    expect(data.spells.SummonerSmite!.cooldown).toBeNull();
  });
});

describe('timers', () => {
  const flash = { row: 2, key: 'spell0', now: 1000 } as const;
  const start: Action = { ...flash, type: 'cast', timing: { seconds: 300, charges: 1 } };

  it('starts, adjusts and clears one timer without touching other enemies', () => {
    const fresh = freshGame();
    const started = reducer(fresh, start);
    expect(started[2]!.timers.spell0).toEqual({ startedAt: 1000, endsAt: 301_000 });
    expect(started[0]).toBe(fresh[0]);

    const adjusted = reducer(started, { ...flash, type: 'adjust', now: 2000, seconds: -5 });
    expect(adjusted[2]!.timers.spell0!.endsAt).toBe(296_000);
    expect(reducer(adjusted, { ...flash, type: 'takeBack' })[2]!.timers).toEqual({});
  });

  it('never adjusts a timer into the past', () => {
    const started = reducer(freshGame(), { ...start, timing: { seconds: 3, charges: 1 } });
    const adjusted = reducer(started, { ...flash, type: 'adjust', now: 2000, seconds: -5 });
    expect(adjusted[2]!.timers.spell0!.endsAt).toBe(2000);
  });

  it('swaps spells and their timers when the other slot already has the pick', () => {
    const swapped = reducer(reducer(freshGame(), start), {
      type: 'spell',
      row: 2,
      slot: 1,
      spellId: 'SummonerFlash',
    })[2]!;
    expect(swapped.spells).toEqual(['SummonerDot', 'SummonerFlash']);
    expect(swapped.timers.spell0).toBeUndefined();
    expect(swapped.timers.spell1!.endsAt).toBe(301_000);
  });

  it('keeps only summoner spell timers when the champion changes', () => {
    let game = reducer(freshGame(), start);
    game = reducer(game, { ...start, key: 'ult' });
    game = reducer(game, { ...start, key: 'w' });
    game = reducer(game, {
      type: 'settings',
      row: 2,
      settings: { ranks: { q: 1, w: 4, e: 1, ult: 2 } },
    });
    game = reducer(game, { type: 'champion', row: 2, championId: 'Ahri' });
    expect(Object.keys(game[2]!.timers)).toEqual(['spell0']);
    expect(game[2]!.ranks).toEqual({ q: 1, w: 1, e: 1, ult: 1 });
  });

  it('warns that a short cooldown is nearly back in its last third', () => {
    const state = (total: number, left: number) =>
      timerView({ startedAt: 0, endsAt: total * 1000 }, null, (total - left) * 1000).state;
    expect([state(18, 10), state(18, 6)]).toEqual(['down', 'soon']);
    expect([state(300, 16), state(300, 15)]).toEqual(['down', 'soon']);
  });
});

describe('charges', () => {
  const teemo = { seconds: 35, charges: 3 };
  /** Plays casts and corrections in order; times are in seconds. */
  const play = (steps: ['cast' | 'takeBack', number][], timing = teemo): Timer | undefined => {
    const row = { row: 0, key: 'ult' } as const;
    return steps.reduce(
      (game, [type, at]) =>
        reducer(
          game,
          type === 'cast'
            ? { ...row, type, now: at * 1000, timing }
            : { ...row, type, now: at * 1000 },
        ),
      freshGame(),
    )[0]!.timers.ult;
  };
  const left = (timer: Timer | undefined, at: number) => {
    const { charges, remaining, state } = timerView(timer, teemo, at * 1000);
    return [charges!.available, remaining, state];
  };

  it('uses one charge per cast and gives them back one at a time', () => {
    const timer = play([
      ['cast', 0],
      ['cast', 5],
    ]);
    expect(left(timer, 5)).toEqual([1, 30, 'partial']);
    expect(left(timer, 34)).toEqual([1, 1, 'partial']);
    expect(left(timer, 35)).toEqual([2, 35, 'partial']);
    expect(left(timer, 70)).toEqual([3, 0, 'ready']);
  });

  it('is only down at zero charges, until the next one lands', () => {
    const timer = play([
      ['cast', 0],
      ['cast', 1],
      ['cast', 2],
    ]);
    expect(left(timer, 2)).toEqual([0, 33, 'down']);
    expect(left(timer, 30)).toEqual([0, 5, 'soon']);
    expect(left(timer, 35)).toEqual([1, 35, 'just-ready']);
    expect(left(timer, 50)).toEqual([1, 20, 'partial']);
    expect(readyAt(timer!)).toBe(35_000);
  });

  it('does not announce charges that return before running out', () => {
    expect(readyAt(play([['cast', 0]])!)).toBeNull();
  });

  it('keeps the running recharge when another charge is used later', () => {
    const timer = play([
      ['cast', 0],
      ['cast', 1],
      ['cast', 40],
    ]);
    expect(left(timer, 40)).toEqual([1, 30, 'partial']);
  });

  it('restarts the recharge when they cast at zero', () => {
    const one = { seconds: 20, charges: 2 };
    const timer = play(
      [
        ['cast', 0],
        ['cast', 1],
        ['cast', 15],
      ],
      one,
    );
    expect(chargeState(timer!, 15_000)).toEqual({ available: 0, missing: 2, nextAt: 35_000 });
  });

  it('takes back exactly one cast', () => {
    const before = play([['cast', 0]]);
    const after = play([
      ['cast', 0],
      ['cast', 5],
      ['takeBack', 6],
    ]);
    expect(chargeState(after!, 6000)).toEqual(chargeState(before!, 6000));
    expect(
      play([
        ['cast', 0],
        ['takeBack', 1],
      ]),
    ).toBeUndefined();
  });

  it('does not hand out a charge when a rank-up raises the cap', () => {
    const timer = play([
      ['cast', 0],
      ['cast', 1],
    ]);
    const ranked = recordCast(timer, 2000, { seconds: 30, charges: 4 });
    expect(chargeState(ranked, 2000).available).toBe(0);
  });

  it('moves the next charge with the 5 second buttons', () => {
    const cast: Action = { type: 'cast', row: 0, key: 'ult', now: 0, timing: teemo };
    const game = reducer(reducer(freshGame(), cast), cast);
    const later = reducer(game, { type: 'adjust', row: 0, key: 'ult', now: 40_000, seconds: -5 });
    expect(left(later[0]!.timers.ult, 40)).toEqual([2, 25, 'partial']);
  });
});

it('formats seconds, rounding up so a running timer never shows 0', () => {
  expect([0.2, 59, 59.4, 272.7].map(formatSeconds)).toEqual(['1', '59', '1:00', '4:33']);
  expect([12, 59.4].map(formatDuration)).toEqual(['12s', '1:00']);
});

it('finds champions without punctuation and puts prefix matches first', () => {
  const options = ["Rek'Sai", "Kai'Sa", 'Sai Test'].map((name) => ({ id: name, name, icon: '' }));
  expect(filterOptions(options, 'kaisa').map((o) => o.name)).toEqual(["Kai'Sa"]);
  expect(filterOptions(options, 'sai').map((o) => o.name)).toEqual(['Sai Test', "Rek'Sai"]);
});

describe('overlay', () => {
  it('sizes the window to what it shows and swaps the sides for the wide layout', () => {
    expect(overlaySize(DEFAULT_OVERLAY, 0)).toEqual({ width: 216, height: 268 });
    expect(overlaySize(DEFAULT_OVERLAY, 2)).toEqual({ width: 320, height: 268 });
    expect(overlaySize({ ...DEFAULT_OVERLAY, layout: 'columns' }, 0)).toEqual({
      width: 268,
      height: 216,
    });
    const laner = { ...DEFAULT_OVERLAY, ults: false, enemies: [true, false, false, false, false] };
    expect(overlaySize(laner, 0)).toEqual({ width: 164, height: 60 });
  });

  it('makes room for the shown enemy with the most tracked abilities', () => {
    const enemies = freshGame();
    enemies[0] = { ...enemies[0]!, championId: 'Akali' };
    enemies[1] = { ...enemies[1]!, championId: 'Amumu' };
    const columns = (changes: object) =>
      abilityColumns({ ...DEFAULT_OVERLAY, ...changes }, enemies, data);
    expect(columns({})).toBe(2);
    expect(columns({ enemies: [false, true, true, true, true] })).toBe(1);
    expect(columns({ abilities: false })).toBe(0);
  });

  it('scales to the tighter side so nothing is cut off', () => {
    expect(fitScale({ width: 200, height: 100 }, { width: 400, height: 150 })).toBe(1.5);
  });

  it('follows a manual resize but ignores the pixel or two a browser adds', () => {
    const content = { width: 200, height: 100 };
    expect(chosenScale(content, 1.25, { width: 252, height: 127 })).toBe(1.25);
    expect(chosenScale(content, 1.25, { width: 400, height: 200 })).toBe(2);
  });

  it('falls back to defaults for saved settings that would show nothing', () => {
    const save = (changes: object) => JSON.stringify({ ...DEFAULT_OVERLAY, ...changes });
    const empty = { spells: false, ults: false, abilities: false };
    expect(parseOverlaySettings(save({ enemies: [] }))).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings(save(empty))).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings('not json')).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings(save({ layout: 'columns' })).layout).toBe('columns');
  });
});
