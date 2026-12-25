import { describe, expect, it } from 'vitest';
import { filterOptions } from '../components/Picker';
import { clampHaste, formatSeconds, withHaste } from './cooldowns';
import { parseGameData, type RawChampions, type RawSpells } from './ddragon';
import { DEFAULT_OVERLAY, fitScale, overlaySize, parseOverlaySettings } from './overlay';
import { cooldownFor, freshGame, reducer, type Enemy } from './state';

const champion = (id: string, cooldown: number[], maxammo = '-1') => {
  const ability = { name: `${id} R`, cooldown, maxammo, image: { full: `${id}R.png` } };
  return { id, name: id, image: { full: `${id}.png` }, spells: [ability, ability, ability, ability] };
};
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
    Corki: champion('Corki', [2, 2, 2], '4'),
    Leblanc: champion('Leblanc', [45, 35, 25], '2'),
    Shyvana: champion('Shyvana', [0, 0, 0]),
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
const data = parseGameData('16.24.1', rawChampions, rawSpells);
const enemy = (changes: Partial<Enemy>): Enemy => ({ ...freshGame()[2]!, ...changes });

describe('haste', () => {
  it('uses 100 / (100 + haste)', () => {
    expect(withHaste(300, 0)).toBe(300);
    expect(withHaste(300, 100)).toBe(150);
    expect(withHaste(120, 20)).toBe(100);
  });

  it('applies ability haste only to the ultimate and summoner haste only to spells', () => {
    const e = enemy({ championId: 'Ahri', abilityHaste: 100, summonerHaste: 50 });
    expect(cooldownFor(e, 'ult', data)).toBe(70);
    expect(cooldownFor(e, 'spell0', data)).toBe(200);
    expect(cooldownFor(e, 'spell1', data)).toBe(120);
  });

  it('uses the chosen ultimate rank', () => {
    expect(cooldownFor(enemy({ championId: 'Ahri', ultRank: 3 }), 'ult', data)).toBe(100);
  });

  it('keeps typed haste in range', () => {
    expect([clampHaste(-5), clampHaste(Number.NaN), clampHaste(9999)]).toEqual([0, 0, 500]);
  });
});

describe('Riot data', () => {
  it('drops placeholder and charge-gap cooldowns but keeps real ones', () => {
    expect(data.champions.Shyvana!.ultCooldowns).toBeNull();
    expect(data.champions.Corki!.ultCooldowns).toBeNull();
    expect(data.champions.Leblanc!.ultCooldowns).toEqual([45, 35, 25]);
  });

  it('times those ultimates from the entered cooldown', () => {
    const e = enemy({ championId: 'Shyvana', abilityHaste: 100 });
    expect(cooldownFor(e, 'ult', data)).toBeNull();
    expect(cooldownFor({ ...e, customUlt: 100 }, 'ult', data)).toBe(50);
  });

  it("lists only Summoner's Rift spells and leaves Smite untimed", () => {
    expect(Object.keys(data.spells)).toEqual(['SummonerFlash', 'SummonerDot', 'SummonerSmite']);
    expect(data.spells.SummonerSmite!.cooldown).toBeNull();
  });
});

describe('timers', () => {
  const start = { type: 'start', row: 2, key: 'spell0', now: 1000, seconds: 300 } as const;

  it('starts, adjusts and clears one timer without touching other enemies', () => {
    const fresh = freshGame();
    const started = reducer(fresh, start);
    expect(started[2]!.timers.spell0).toEqual({ startedAt: 1000, endsAt: 301_000 });
    expect(started[0]).toBe(fresh[0]);

    const adjusted = reducer(started, { ...start, type: 'adjust', now: 2000, seconds: -5 });
    expect(adjusted[2]!.timers.spell0!.endsAt).toBe(296_000);
    expect(reducer(adjusted, { type: 'clear', row: 2, key: 'spell0' })[2]!.timers).toEqual({});
  });

  it('never adjusts a timer into the past', () => {
    const started = reducer(freshGame(), { ...start, seconds: 3 });
    const adjusted = reducer(started, { ...start, type: 'adjust', now: 2000, seconds: -5 });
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

  it('drops only the ultimate timer when the champion changes', () => {
    let game = reducer(reducer(freshGame(), start), { ...start, key: 'ult' });
    game = reducer(game, { type: 'champion', row: 2, championId: 'Ahri' });
    expect(Object.keys(game[2]!.timers)).toEqual(['spell0']);
  });
});

it('formats seconds, rounding up so a running timer never shows 0', () => {
  expect([0.2, 59, 59.4, 272.7].map(formatSeconds)).toEqual(['1', '59', '1:00', '4:33']);
});

it('finds champions without punctuation and puts prefix matches first', () => {
  const options = ["Rek'Sai", "Kai'Sa", 'Sai Test'].map((name) => ({ id: name, name, icon: '' }));
  expect(filterOptions(options, 'kaisa').map((o) => o.name)).toEqual(["Kai'Sa"]);
  expect(filterOptions(options, 'sai').map((o) => o.name)).toEqual(['Sai Test', "Rek'Sai"]);
});

describe('overlay', () => {
  it('sizes the window to what it shows and swaps the sides for the wide layout', () => {
    expect(overlaySize(DEFAULT_OVERLAY)).toEqual({ width: 216, height: 268 });
    expect(overlaySize({ ...DEFAULT_OVERLAY, layout: 'columns' })).toEqual({
      width: 268,
      height: 216,
    });
    const laner = { ...DEFAULT_OVERLAY, ults: false, enemies: [true, false, false, false, false] };
    expect(overlaySize(laner)).toEqual({ width: 164, height: 60 });
  });

  it('scales to the tighter side so nothing is cut off', () => {
    expect(fitScale({ width: 200, height: 100 }, { width: 400, height: 150 })).toBe(1.5);
  });

  it('falls back to defaults for saved settings that would show nothing', () => {
    const save = (changes: object) => JSON.stringify({ ...DEFAULT_OVERLAY, ...changes });
    expect(parseOverlaySettings(save({ enemies: [] }))).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings(save({ spells: false, ults: false }))).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings('not json')).toEqual(DEFAULT_OVERLAY);
    expect(parseOverlaySettings(save({ layout: 'columns' })).layout).toBe('columns');
  });
});
