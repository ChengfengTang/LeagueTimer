import type { AbilityKey } from './ddragon';
import { editCosts, sounds, words } from './sounds';

export type Language = 'en' | 'zh';
/** A summoner spell's ID, or an ability slot. */
export type Skill = AbilityKey | `Summoner${string}`;

export type Command = { type: 'cast'; row: number; skill: Skill } | { type: 'undo' };

/** What an enemy can be called, and the skills they have a timer for, with any extra names. */
export interface Spoken {
  names: string[];
  skills: { skill: Skill; said: string[] }[];
}

const SKILLS: Record<Language, Partial<Record<Skill, string[]>>> = {
  en: {
    SummonerFlash: ['flash'],
    SummonerDot: ['ignite'],
    SummonerTeleport: ['teleport', 'TP'],
    SummonerHeal: ['heal'],
    SummonerBarrier: ['barrier'],
    SummonerExhaust: ['exhaust'],
    SummonerHaste: ['ghost'],
    SummonerBoost: ['cleanse'],
    SummonerSmite: ['smite'],
    ult: ['ult', 'ultimate', 'R'],
    q: ['Q'],
    w: ['W'],
    e: ['E'],
  },
  zh: {
    SummonerFlash: ['闪现', '交闪'],
    SummonerDot: ['点燃'],
    SummonerTeleport: ['传送', 'TP'],
    SummonerHeal: ['治疗'],
    SummonerBarrier: ['屏障'],
    SummonerExhaust: ['虚弱'],
    SummonerHaste: ['疾跑', '疾步'],
    SummonerBoost: ['净化'],
    SummonerSmite: ['惩戒'],
    ult: ['大招'],
    q: ['Q'],
    w: ['W'],
    e: ['E'],
  },
};

const UNDO: Record<Language, string[]> = {
  en: ['undo', 'undo that', 'cancel that'],
  zh: ['撤销', '撤回', '取消'],
};

/** Words that turn a callout into a remark, such as "mid flash is up". */
const REMARK = /\b(up|ready|soon|has|have|my|your|our|if|when|no|not|wait|need|nice)\b|.\bback\b|好了|有|没|我|等/i;
const FILLER = /^(the|uh|um|oh|ok|okay|so|and|used?|uses|enemy|lane|了|的|用)$/i;

const MAX_WORDS = 10;
/** Versions much shorter than the last one are half-finished, such as "mid fl". */
const MIN_LENGTH = 0.75;
/** How far off the sounds can be, from 0 (the same) to 1 (nothing in common). */
const MAX_DISTANCE = 0.24;
const MAX_NAME_DISTANCE = 0.35;
const MAX_SKILL_DISTANCE = 0.35;
/** Favors skills the enemy really has when two sound alike. */
const UNTRACKED_COST = 0.1;

const joined = (text: string) => words(text).map(sounds).join('');
const reversed = (text: string) => [...text].reverse().join('');

interface Match {
  cost: number;
  command: Command;
}
interface Reading {
  cost: number;
  commands: Command[];
}

type Matcher = (heard: string, previous?: Command) => Match | null;

/** Compares sounds with every "who, then what" the enemies allow. */
function matcher(enemies: Spoken[], language: Language): Matcher {
  const undo = UNDO[language].map(joined);
  const names = enemies.flatMap((enemy, row) =>
    enemy.names.flatMap((name) =>
      (language === 'en' ? [name, `${name} used`] : [name]).map((said) => ({ row, target: joined(said) })),
    ),
  );
  const common = Object.entries(SKILLS[language]) as [Skill, string[]][];
  const skills = [
    ...common.map(([skill, said]) => ({ skill, said, only: null })),
    ...enemies.flatMap((enemy, row) => enemy.skills.map((extra) => ({ ...extra, only: row }))),
  ].flatMap(({ said, ...rest }) => said.map((word) => ({ ...rest, target: joined(word) })));
  const tracked = enemies.map((enemy) => new Set(enemy.skills.map(({ skill }) => skill)));

  return (heard, previous) => {
    let best: Match | null = null;
    let limit = MAX_DISTANCE;
    const consider = (cost: number, command: Command) => {
      if (cost < limit) best = { cost: (limit = cost), command };
    };
    const share = (cost: number, target: string) => cost / Math.max(heard.length, target.length);

    // A name on its own isn't a command, so "support" must not pass for "support ult".
    for (const { target } of names) limit = Math.min(limit, share(editCosts(heard, target).at(-1)!, target));
    for (const target of undo) consider(share(editCosts(heard, target).at(-1)!, target), { type: 'undo' });

    const skillCosts = skills.map(({ target }) => editCosts(reversed(heard), reversed(target)).reverse());
    // "Mid flash ignite" names the enemy once for both.
    const sameEnemy = previous?.type === 'cast' ? [{ row: previous.row, target: '' }] : [];
    for (const { row, target: name } of [...names, ...sameEnemy]) {
      const nameCosts = editCosts(heard, name);
      skills.forEach(({ skill, only, target }, s) => {
        if (only !== null && only !== row) return;
        const penalty = tracked[row]!.has(skill) ? 0 : UNTRACKED_COST;
        nameCosts.forEach((nameCost, split) => {
          // Most of the name and the skill have to be heard. Otherwise "闪现" counts as "下路闪现".
          if (split < name.length * 0.55 || heard.length - split < target.length * 0.55) return;
          const skillCost = skillCosts[s]![split]!;
          if (nameCost > MAX_NAME_DISTANCE * Math.max(split, name.length)) return;
          if (skillCost > MAX_SKILL_DISTANCE * Math.max(heard.length - split, target.length)) return;
          consider(share(nameCost + skillCost, name + target) + penalty, { type: 'cast', row, skill });
        });
      });
    }
    return best;
  };
}

/** Splits a transcript into commands. Any word left over makes it talk, so there's no reading. */
function read(text: string, match: Matcher): Reading | null {
  const heard = words(text.replaceAll('技能', ''))
    .filter((word) => !FILLER.test(word))
    .filter((word, i, all) => word.toLowerCase() !== all[i - 1]?.toLowerCase())
    .map(sounds);
  const readings: (Reading | null)[] = [{ cost: 0, commands: [] }];
  for (let end = 1; end <= heard.length; end++) {
    let best: Reading | null = null;
    for (let start = Math.max(0, end - 6); start < end; start++) {
      const earlier = readings[start];
      const found = earlier && match(heard.slice(start, end).join(''), earlier.commands.at(-1));
      if (found && (!best || earlier.cost + found.cost < best.cost)) {
        best = { cost: earlier.cost + found.cost, commands: [...earlier.commands, found.command] };
      }
    }
    readings.push(best);
  }
  return readings.at(-1)!;
}

/**
 * Finds the commands in a phrase from every version of its text, last one final.
 * Returns none for ordinary talk. Recognizers sometimes drop the end of a phrase
 * or change it for the worse, so any version about as long as the last can win.
 */
export function findCommands(versions: string[], enemies: Spoken[], language: Language): Command[] {
  const shortest = (versions.at(-1) ?? '').length * MIN_LENGTH;
  const complete = [...new Set(versions)].filter((text) => text.length >= shortest);
  if (complete.some((text) => REMARK.test(text) || words(text).length > MAX_WORDS)) return [];
  const match = matcher(enemies, language);
  const readings = complete
    .slice(-4)
    .map((text) => read(text, match))
    .filter((reading) => reading !== null);
  const commands = readings.sort((a, b) => a.cost - b.cost)[0]?.commands ?? [];
  const unique = commands.filter((command, i) => JSON.stringify(command) !== JSON.stringify(commands[i - 1]));
  // "中单Q技能" with the Q missing is not "中单闪现".
  if (versions.some((text) => text.includes('技能'))) {
    return unique.filter((command) => command.type === 'cast' && 'qwe'.includes(command.skill));
  }
  return unique;
}
