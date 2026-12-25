import { PINYIN } from './pinyin';

/*
 * Speech recognizers write short game words as everyday ones: "mid ult" comes
 * back as "made out", and "中单" as "重担". The text is wrong but the sounds are
 * close, so commands are compared by rough pronunciation, one capital letter per
 * sound. X is sh, C is ch, Q is ng and 0 is th.
 */

/** Applied in order. Capitals are finished sounds, so later rules skip them. */
const ENGLISH: [RegExp, string][] = [
  [/^[kg]n/, 'N'],
  [/^wr/, 'R'],
  [/^gh/, 'G'],
  [/tch|ch/g, 'C'],
  [/sh|[ts]ion/g, 'X'],
  [/ph/g, 'F'],
  [/th/g, '0'],
  [/ck/g, 'K'],
  [/igh/g, 'AI'],
  [/gh/g, ''],
  [/qu/g, 'KW'],
  [/^x/, 'Z'],
  [/x/g, 'KS'],
  [/dge/g, 'J'],
  [/ng/g, 'Q'],
  [/c(?=[eiy])/g, 'S'],
  [/c|q/g, 'K'],
  [/ee|ea|ie|ei/g, 'I'],
  [/oo|ew|ue|ui/g, 'U'],
  [/ou|ow/g, 'AU'],
  [/ai|ay|ey/g, 'E'],
  [/oa|au|aw/g, 'O'],
  [/a([^aeiouyA-Z])e$/, 'E$1'],
  [/[iy]([^aeiouyA-Z])e$/, 'AI$1'],
  [/(?<=[^aeiouyA-Z])le(?=[ds]?$)/, 'UL'],
  [/(?<=.[^aeiouy])e$/, ''],
  [/^([^aeiouyA-Z]+|[A-Z])y$/, '$1AI'],
  [/(?<=.)y(?![aeiouAEIOU])/g, 'I'],
];

/** Everyday words that aren't said the way they're spelled. */
const IRREGULAR: Record<string, string> = {
  are: 'AR', do: 'DU', eye: 'AI', of: 'OV', one: 'WAN', queue: 'KYU', to: 'TU', two: 'TU', what: 'WOT', who: 'HU', you: 'YU',
  tough: 'TUF', '1': 'WAN', '2': 'TU', '4': 'FOR', '8': 'ET',
};

const CHINESE: [RegExp, string][] = [
  [/^zh|^j/, 'J'],
  [/^ch|^q|^c/, 'C'],
  [/^sh|^x/, 'X'],
  [/ng$/, 'Q'],
  [/v/, 'U'],
];

/** How the letters are said when a word is spelled out, as in "TP" or "Q". */
const LETTERS: Record<string, string> = {
  a: 'E', b: 'BI', c: 'SI', d: 'DI', e: 'I', f: 'EF', g: 'JI', h: 'EC', i: 'AI', j: 'JE', k: 'KE', l: 'EL', m: 'EM',
  n: 'EN', o: 'O', p: 'PI', q: 'KYU', r: 'AR', s: 'ES', t: 'TI', u: 'YU', v: 'VI', w: 'DABLYU', x: 'EKS', y: 'WAI', z: 'ZI',
};

const PINYIN_OF = new Map(
  Object.entries(PINYIN).flatMap(([sound, characters]) =>
    [...characters].map((character) => [character, apply(CHINESE, sound)] as const),
  ),
);

function apply(rules: [RegExp, string][], text: string): string {
  return rules.reduce((out, [pattern, sound]) => out.replace(pattern, sound), text).toUpperCase();
}

/** Splits a transcript into words, and Chinese into single characters. */
export function words(text: string): string[] {
  return text.match(/[\u4e00-\u9fff]|[a-z0-9'’]+/gi) ?? [];
}

export function sounds(word: string): string {
  const chinese = PINYIN_OF.get(word);
  if (chinese) return chinese;
  const irregular = IRREGULAR[word.toLowerCase()];
  if (irregular) return irregular;
  const letters = word.toLowerCase().replace(/[^a-z]/g, '');
  const spelledOut = letters.length === 1 || !/[aeiouy]/.test(letters) || /^[A-Z]{2,3}$/.test(word);
  if (spelledOut) return [...letters].map((letter) => LETTERS[letter]).join('');
  return apply(ENGLISH, letters).replace(/(.)\1+/g, '$1');
}

const VOWELS = 'AEIOU';
/** Sounds that recognizers, accents and noise often swap. */
const ALIKE = ['BP', 'PTK', 'PF', 'DT', 'GKJ', 'FV', 'SZ', 'XCJZ', 'XS', 'CT', 'MNQ', '0FST', 'LRN', 'WU', 'YI', 'FH'];
/** Sounds that are easily missed or added, especially at the end of a word. */
const WEAK = 'HWYLRTD';

function swapCost(a: string, b: string): number {
  if (a === b) return 0;
  const vowels = Number(VOWELS.includes(a)) + Number(VOWELS.includes(b));
  if (vowels === 2) return 0.3;
  if (ALIKE.some((pair) => pair.includes(a) && pair.includes(b))) return 0.35;
  return vowels === 1 ? 1.2 : 1;
}

function gapCost(sound: string): number {
  if (VOWELS.includes(sound)) return 0.4;
  return WEAK.includes(sound) ? 0.5 : 0.9;
}

/** The cost of turning each beginning of `heard`, from none of it to all of it, into `target`. */
export function editCosts(heard: string, target: string): number[] {
  let costs = [0];
  for (const sound of heard) costs.push(costs.at(-1)! + gapCost(sound));
  for (const wanted of target) {
    const next = [costs[0]! + gapCost(wanted)];
    [...heard].forEach((sound, i) => {
      next.push(
        Math.min(costs[i]! + swapCost(sound, wanted), costs[i + 1]! + gapCost(wanted), next[i]! + gapCost(sound)),
      );
    });
    costs = next;
  }
  return costs;
}
