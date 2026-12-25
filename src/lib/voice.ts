import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import { playTones, TONES } from './clock';
import { findCommands, type Command, type Language, type Skill, type Spoken } from './commands';
import { loadChineseNames, type AbilityKey, type ChineseNames, type GameData } from './ddragon';
import { useListener } from './listen';
import { speak } from './speak';
import {
  abilityFor,
  championOf,
  timerKeys,
  timingFor,
  type Action,
  type Enemy,
  type TimerKey,
} from './state';
import { chargeState, recordCast } from './timer';
import { HOTKEYS } from './view';

const STORAGE_KEY = 'league-timer:voice';
const UNDO_LIMIT_MS = 30_000;
/** One phrase can arrive twice, and without headphones the microphone also hears the app. */
const REPEAT_MS = 1500;
const LONGEST_SPEECH_MS = 10_000;

export interface VoiceSettings {
  /** The language to listen for, or null to not listen. */
  listen: Language | null;
  /** The language alerts are spoken in, or null for beeps. */
  speak: Language | null;
}

/** What each row can be called, in the order of the roles on the page. */
export const ROLE_NAMES: Record<Language, string[][]> = {
  en: [['top'], ['jungle', 'jungler'], ['mid', 'middle'], ['bot', 'bottom', 'ADC'], ['support']],
  zh: [['上单', '上路'], ['打野'], ['中单', '中路'], ['下路', 'ADC', '射手'], ['辅助']],
};

const CHINESE_SPELLS: Record<string, string> = {
  SummonerFlash: '闪现',
  SummonerDot: '点燃',
  SummonerTeleport: '传送',
  SummonerHeal: '治疗',
  SummonerBarrier: '屏障',
  SummonerExhaust: '虚弱',
  SummonerHaste: '疾跑',
  SummonerBoost: '净化',
  SummonerSmite: '惩戒',
};

const PHRASES = {
  en: {
    up: (timer: string) => `${timer} is up`,
    left: (timer: string, charges: number) => `${timer}, ${charges} left`,
    untimed: (timer: string) => `No timer for ${timer}`,
    undone: 'Undone',
    nothing: 'Nothing to undo',
  },
  zh: {
    up: (timer: string) => `${timer}好了`,
    left: (timer: string, charges: number) => `${timer}，还剩${charges}次`,
    untimed: (timer: string) => `${timer}没有计时`,
    undone: '已撤销',
    nothing: '没有可撤销的',
  },
};

/** Shorter ones, like the "Toss" in "Bandage Toss", sound too much like ordinary talk. */
const longWords = (name: string) => name.match(/[a-z]{5,}/gi) ?? [];

/** "Miss Fortune" also answers to "Miss", "Fortune" and "MF". */
export function englishNames(name: string): string[] {
  const parts = name.split(/[\s.&'’]+/).filter(Boolean);
  const initials = name.split(/[\s&]+/).filter(Boolean).map((part) => part[0]);
  return [
    ...new Set([
      parts.join(' '),
      ...parts.filter((part) => part.length > 2),
      ...(initials.length === 2 ? [initials.join('')] : []),
    ]),
  ];
}

function skillFor(enemy: Enemy, key: TimerKey): Skill {
  if (key === 'spell0' || key === 'spell1') return enemy.spells[key === 'spell0' ? 0 : 1] as Skill;
  return key;
}

export function spokenEnemies(
  enemies: Enemy[],
  data: GameData,
  language: Language,
  chinese: ChineseNames | null,
): Spoken[] {
  return enemies.map((enemy, row) => {
    const champion = championOf(enemy, data);
    const names =
      language === 'zh' ? chinese?.[champion?.id ?? ''] : champion && englishNames(champion.name);
    return {
      names: [...ROLE_NAMES[language][row]!, ...(names ?? [])],
      skills: timerKeys(enemy, data).map((key) => {
        // Recognizers miss single letters, so "Akali shroud" works as well as "Akali W".
        const ability = language === 'en' && key !== 'ult' && abilityFor(enemy, key, data);
        const name = ability ? ability.name : '';
        return { skill: skillFor(enemy, key), said: name ? [name, ...longWords(name)] : [] };
      }),
    };
  });
}

/** How a timer is said out loud, such as "Ahri Flash" or "阿狸闪现". */
export function spokenTimer(
  enemies: Enemy[],
  row: number,
  skill: Skill,
  data: GameData,
  language: Language,
  chinese: ChineseNames | null,
): string {
  const enemy = enemies[row]!;
  const champion = championOf(enemy, data);
  const letter = HOTKEYS[skill as AbilityKey];
  if (language === 'zh') {
    const owner = chinese?.[champion?.id ?? '']?.[0] ?? ROLE_NAMES.zh[row]![0]!;
    return owner + (skill === 'ult' ? '大招' : (letter ?? CHINESE_SPELLS[skill] ?? ''));
  }
  const owner = champion?.name ?? enemy.role;
  return `${owner} ${skill === 'ult' ? 'ultimate' : (letter ?? data.spells[skill]?.name ?? '')}`;
}

export function parseVoiceSettings(raw: string | null): VoiceSettings {
  const language = (value: unknown, fallback: Language | null) =>
    value === 'en' || value === 'zh' || value === null ? value : fallback;
  try {
    const saved = JSON.parse(raw ?? '{}') as Partial<VoiceSettings> | null;
    return { listen: language(saved?.listen, null), speak: language(saved?.speak, 'en') };
  } catch {
    return { listen: null, speak: 'en' };
  }
}

function useVoiceSettings() {
  const [settings, setSettings] = useState(() => {
    try {
      return parseVoiceSettings(localStorage.getItem(STORAGE_KEY));
    } catch {
      return parseVoiceSettings(null);
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Blocked storage only costs persistence.
    }
  }, [settings]);
  return [settings, setSettings] as const;
}

/** Starts timers from speech and says which ones are back. */
export function useVoice(
  enemies: Enemy[],
  data: GameData,
  dispatch: Dispatch<Action>,
  sound: boolean,
) {
  const [settings, setSettings] = useVoiceSettings();
  const [heard, setHeard] = useState<{ text: string; result: string } | null>(null);
  const [chinese, setChinese] = useState<ChineseNames | null>(null);
  const lastCasts = useRef<{ at: number; actions: Action[] }>({ at: 0, actions: [] });
  const ignoreUntil = useRef(new Map<string, number>());

  const needsChinese = settings.listen === 'zh' || settings.speak === 'zh';
  useEffect(() => {
    // Roles still work by voice when the names don't load.
    if (needsChinese) loadChineseNames(data.version).then(setChinese, () => {});
  }, [needsChinese, data.version]);

  /** Speaks or beeps. Until just after that, hearing the same timer again counts as an echo. */
  const alert = useCallback(
    async (tones: number[], phrase: (language: Language) => string, timer?: string) => {
      const ignoreFor = (ms: number) => timer && ignoreUntil.current.set(timer, Date.now() + ms);
      ignoreFor(REPEAT_MS);
      if (!sound) return;
      const language = settings.speak;
      if (!language) return playTones(tones);
      ignoreFor(LONGEST_SPEECH_MS);
      if (!(await speak(phrase(language), language))) playTones(tones);
      ignoreFor(REPEAT_MS);
    },
    [sound, settings.speak],
  );

  const announceReady = useCallback(
    (row: number, key: TimerKey) => {
      const skill = skillFor(enemies[row]!, key);
      void alert(
        TONES.ready,
        (language) => PHRASES[language].up(spokenTimer(enemies, row, skill, data, language, chinese)),
        `${row}:${skill}`,
      );
    },
    [alert, enemies, data, chinese],
  );

  const run = (command: Command, at: number, undo: Action[]): string | null => {
    if (command.type === 'undo') {
      if (at < (ignoreUntil.current.get('undo') ?? 0)) return null;
      ignoreUntil.current.set('undo', Date.now() + REPEAT_MS);
      const { actions, at: castAt } = lastCasts.current;
      const possible = actions.length > 0 && at - castAt < UNDO_LIMIT_MS;
      if (possible) actions.forEach(dispatch);
      lastCasts.current = { at: 0, actions: [] };
      const outcome = possible ? 'undone' : 'nothing';
      void alert(possible ? TONES.started : TONES.problem, (language) => PHRASES[language][outcome]);
      return PHRASES.en[outcome];
    }

    const { row, skill } = command;
    const enemy = enemies[row]!;
    const id = `${row}:${skill}`;
    if (at < (ignoreUntil.current.get(id) ?? 0)) return null;
    const name = (language: Language) => spokenTimer(enemies, row, skill, data, language, chinese);
    const key = timerKeys(enemy, data).find((k) => skillFor(enemy, k) === skill);
    const timing = key && timingFor(enemy, key, data);
    if (!timing) {
      void alert(TONES.problem, (language) => PHRASES[language].untimed(name(language)), id);
      return PHRASES.en.untimed(name('en'));
    }
    const previous = enemy.timers[key];
    dispatch({ type: 'cast', row, key, now: at, timing });
    undo.push({ type: 'restoreTimer', row, key, timer: previous });
    const next = recordCast(previous, at, timing);
    const phrase = (language: Language) =>
      next.charges
        ? PHRASES[language].left(name(language), chargeState(next, at).available)
        : name(language);
    void alert(TONES.started, phrase, id);
    return `Started ${phrase('en')}`;
  };

  const spoken = useMemo(
    () => settings.listen && spokenEnemies(enemies, data, settings.listen, chinese),
    [enemies, data, settings.listen, chinese],
  );

  const onPhrase = (versions: string[], startedAt: number) => {
    if (!settings.listen || !spoken) return;
    const commands = findCommands(versions, spoken, settings.listen);
    const undo: Action[] = [];
    const results = commands.map((command) => run(command, startedAt, undo));
    if (undo.length > 0) lastCasts.current = { at: startedAt, actions: undo };
    if (commands.length > 0 && results.every((result) => result === null)) return;
    setHeard({
      text: versions.at(-1)!.trim(),
      result: results.filter(Boolean).join(', ') || 'Not a command',
    });
  };
  const { status, retry } = useListener(settings.listen, onPhrase);

  return { settings, setSettings, status, retry, heard, announceReady };
}
