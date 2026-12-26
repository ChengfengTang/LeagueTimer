import { describe, expect, it } from 'vitest';
import { findCommands, type Command, type Language } from './commands';
import type { Ability, AbilityKey, GameData } from './ddragon';
import { pickVoice } from './speak';
import { freshGame, reducer } from './state';
import { englishNames, parseVoiceSettings, spokenEnemies, spokenTimer } from './voice';

const ability = (key: AbilityKey, name: string): Ability => ({
  key,
  name,
  icon: '',
  cooldowns: [20],
  charges: null,
  ignoresHaste: false,
});
const champion = (id: string, name: string, ...abilities: Ability[]) => ({
  id,
  name,
  icon: '',
  ult: ability('ult', `${name} ultimate`),
  abilities,
});
const data: GameData = {
  version: '1.1.1',
  champions: {
    Aatrox: champion('Aatrox', 'Aatrox', ability('w', 'Infernal Chains')),
    Khazix: champion('Khazix', "Kha'Zix", ability('e', 'Leap')),
    Akali: champion('Akali', 'Akali', ability('w', 'Twilight Shroud'), ability('e', 'Shuriken Flip')),
    MissFortune: champion('MissFortune', 'Miss Fortune'),
  },
  spells: {
    SummonerFlash: { id: 'SummonerFlash', name: 'Flash', icon: '', cooldown: 300 },
    SummonerDot: { id: 'SummonerDot', name: 'Ignite', icon: '', cooldown: 180 },
  },
};
const chinese = { Akali: ['阿卡丽', '离群之刺', '之刺'] };
const enemies = freshGame().map((enemy, row) => ({
  ...enemy,
  championId: ['Aatrox', 'Khazix', 'Akali', 'MissFortune', null][row]!,
}));

function hear(versions: string[], language: Language = 'en'): string[] {
  const show = (c: Command) => (c.type === 'undo' ? 'undo' : `${enemies[c.row]!.role} ${c.skill}`);
  return findCommands(versions, spokenEnemies(enemies, data, language, chinese), language).map(show);
}

describe('spoken commands', () => {
  it.each([
    ['Mid flash', 'Mid SummonerFlash'],
    ['bottom heal', 'Bot SummonerHeal'],
    ['Top TP', 'Top SummonerTeleport'],
    ['Akali twilight shroud', 'Mid w'],
    ['Akali shroud', 'Mid w'],
    ["Kha'Zix leap", 'Jungle e'],
    ['MF ultimate', 'Bot ult'],
    ['Undo that', 'undo'],
  ])('understands "%s"', (text, command) => {
    expect(hear([text])).toEqual([command]);
  });

  // What Chrome wrote down when a synthetic voice said the command.
  it.each([
    ['Made flash', 'Mid SummonerFlash'],
    ['Midnight', 'Mid SummonerDot'],
    ['But flash', 'Bot SummonerFlash'],
    ['Middle out', 'Mid ult'],
    ['Support alt', 'Support ult'],
    ['Buttled', 'Bot ult'],
    ['Pop barrier', 'Bot SummonerBarrier'],
    ['I choke salt', 'Top ult'],
  ])('understands the misheard "%s"', (text, command) => {
    expect(hear([text])).toEqual([command]);
  });

  it('takes two skills after one name', () => {
    expect(hear(['Mid flash ignite'])).toEqual(['Mid SummonerFlash', 'Mid SummonerDot']);
  });

  it.each([
    'mid flash is up',
    'my flash is up in ten seconds',
    'does mid have flash',
    'I will flash for the kill',
    'jungle is on the top side',
    'mid is missing',
    'support is roaming mid',
    'good job everyone',
    'Support',
    'But',
    '',
  ])('ignores "%s"', (text) => {
    expect(hear([text])).toEqual([]);
  });

  it('uses an earlier version when the last one lost its ending', () => {
    expect(hear(['Sup', 'Support', 'Support out', 'Support'])).toEqual(['Support ult']);
  });

  it('ignores half-finished versions of a longer remark', () => {
    expect(hear(['Mid', 'Mid flash', 'Mid flash is up'])).toEqual([]);
  });

  it.each([
    ['中单闪现', 'Mid SummonerFlash'],
    ['中单交闪', 'Mid SummonerFlash'],
    ['重担点燃', 'Mid SummonerDot'],
    ['阿卡丽大招', 'Mid ult'],
    ['中单Q技能', 'Mid q'],
    ['撤销', 'undo'],
    ['撤回取消', 'undo'],
  ])('understands "%s"', (text, command) => {
    expect(hear([text], 'zh')).toEqual([command]);
  });

  it.each(['闪现', '陕县', '大眼', '中单'])('ignores the incomplete "%s"', (text) => {
    expect(hear([text], 'zh')).toEqual([]);
  });
});

describe('spoken names', () => {
  it('lists what a champion can be called', () => {
    expect(englishNames('Miss Fortune')).toEqual(['Miss Fortune', 'Miss', 'Fortune', 'MF']);
    expect(englishNames("Kha'Zix")).toEqual(['Kha Zix', 'Kha', 'Zix']);
    expect(englishNames('Jinx')).toEqual(['Jinx']);
  });

  it('names timers in the alert language', () => {
    const name = (row: number, skill: 'SummonerFlash' | 'ult' | 'w', language: Language) =>
      spokenTimer(enemies, row, skill, data, language, chinese);
    expect(name(2, 'SummonerFlash', 'en')).toBe('Akali Flash');
    expect(name(4, 'ult', 'en')).toBe('Support ultimate');
    expect(name(2, 'w', 'zh')).toBe('阿卡丽W');
    expect(name(4, 'SummonerFlash', 'zh')).toBe('辅助闪现');
  });
});

describe('voice settings', () => {
  it('starts with listening off and spoken alerts', () => {
    expect(parseVoiceSettings(null)).toEqual({ listen: null, speak: 'en' });
    expect(parseVoiceSettings('not json')).toEqual({ listen: null, speak: 'en' });
  });

  it('keeps saved choices, including beeps', () => {
    expect(parseVoiceSettings('{"listen":"zh","speak":null}')).toEqual({ listen: 'zh', speak: null });
  });

  it('prefers a voice that works offline', () => {
    const voice = (name: string, lang: string, localService: boolean) =>
      ({ name, lang, localService, default: false }) as SpeechSynthesisVoice;
    const voices = [
      voice('Google US English', 'en-US', false),
      voice('Hazel', 'en-GB', true),
      voice('Zira', 'en-US', true),
      voice('Huihui', 'zh-CN', true),
    ];
    expect(pickVoice(voices, 'en')?.name).toBe('Zira');
    expect(pickVoice(voices, 'zh')?.name).toBe('Huihui');
    expect(pickVoice([], 'en')).toBeUndefined();
  });
});

it('undoes a cast that had no timer before it', () => {
  const timing = { seconds: 300, charges: 1 };
  const cast = reducer(freshGame(), { type: 'cast', row: 2, key: 'spell0', now: 0, timing });
  const undone = reducer(cast, { type: 'restoreTimer', row: 2, key: 'spell0', timer: undefined });
  expect(undone[2]!.timers).toEqual({});
});
