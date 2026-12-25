import { hasUsableCooldown } from './cooldowns';
import { TRACKED_ABILITIES } from './tracked';

const HOST = 'https://ddragon.leagueoflegends.com';
/** Riot's own files leave out how long a charge takes to come back. */
const CHARGES_HOST = 'https://raw.communitydragon.org';
const CHARGES_TIMEOUT_MS = 6000;
// Raise the number whenever GameData changes shape, so old caches are ignored.
const CACHE_KEY = 'league-timer:data:2';

export type AbilityKey = 'q' | 'w' | 'e' | 'ult';
const SLOTS: AbilityKey[] = ['q', 'w', 'e', 'ult'];

/** Flagged in the game files as not affected by ability haste. */
const IGNORES_HASTE = new Set(['Samira:ult']);

export interface Ability {
  key: AbilityKey;
  name: string;
  icon: string;
  /** Seconds per rank (per charge for charge abilities); null when unknown. */
  cooldowns: number[] | null;
  /** Charges held per rank; null for ordinary abilities. */
  charges: number[] | null;
  ignoresHaste: boolean;
}

/** How many ranks the player has to choose between; 1 when rank changes nothing. */
export function rankChoices({ cooldowns, charges }: Ability): number {
  const varies = (values: number[] | null) => new Set(values).size > 1;
  return cooldowns && (varies(cooldowns) || varies(charges)) ? cooldowns.length : 1;
}

export interface Champion {
  id: string;
  name: string;
  icon: string;
  ult: Ability;
  abilities: Ability[];
}

export interface Spell {
  id: string;
  name: string;
  icon: string;
  /** null for Smite, whose listed cooldown is the gap between charges. */
  cooldown: number | null;
}

export interface GameData {
  version: string;
  champions: Record<string, Champion>;
  spells: Record<string, Spell>;
}

interface RawImage {
  full: string;
}
interface RawAbility {
  name: string;
  cooldown: number[];
  maxammo?: string;
  image: RawImage;
}
interface RawChampion {
  id: string;
  key: string;
  name: string;
  image: RawImage;
  spells: RawAbility[];
}
export interface RawChampions {
  data: Record<string, RawChampion>;
}
interface RawCharges {
  ammoRechargeTime: number[];
  maxAmmo: number[];
}
/** Charge data for a champion's Q, W, E and R, in that order. */
export type ChargeData = Record<string, (RawCharges | undefined)[]>;
export interface RawSpells {
  data: Record<
    string,
    { id: string; name: string; cooldown: number[]; modes: string[]; image: RawImage }
  >;
}

function isTracked(championId: string, key: AbilityKey): boolean {
  return key === 'ult' || Boolean(TRACKED_ABILITIES[championId]?.includes(key.toUpperCase()));
}

function maxCharges(ability: RawAbility): number {
  return Number(ability.maxammo ?? -1);
}

function parseAbility(
  championId: string,
  key: AbilityKey,
  raw: RawAbility,
  charge: RawCharges | undefined,
  img: string,
): Ability {
  const ranks = raw.cooldown.length;
  const recharge = charge?.ammoRechargeTime.slice(0, ranks) ?? [];
  const max = charge?.maxAmmo.slice(0, ranks) ?? [];
  // LeBlanc's R lists two charges, but its cooldown is what limits it.
  const usesCharges =
    Math.max(0, ...max) > 1 && recharge.every((seconds, i) => seconds > (raw.cooldown[i] ?? 0));
  let cooldowns: number[] | null = null;
  if (usesCharges) cooldowns = recharge;
  else if (hasUsableCooldown(raw.cooldown, maxCharges(raw))) cooldowns = raw.cooldown;
  return {
    key,
    name: raw.name,
    icon: `${img}/spell/${raw.image.full}`,
    cooldowns,
    charges: usesCharges ? max : null,
    ignoresHaste: IGNORES_HASTE.has(`${championId}:${key}`),
  };
}

export function parseGameData(
  version: string,
  rawChampions: RawChampions,
  rawSpells: RawSpells,
  charges: ChargeData = {},
): GameData {
  const img = `${HOST}/cdn/${version}/img`;
  const champions: GameData['champions'] = {};
  for (const c of Object.values(rawChampions.data)) {
    const tracked = SLOTS.flatMap((key, i) => {
      const raw = c.spells[i];
      if (!raw || !isTracked(c.id, key)) return [];
      return [parseAbility(c.id, key, raw, charges[c.id]?.[i], img)];
    });
    const ult = tracked.find((ability) => ability.key === 'ult');
    if (!ult) continue;
    champions[c.id] = {
      id: c.id,
      name: c.name,
      icon: `${img}/champion/${c.image.full}`,
      ult,
      abilities: tracked.filter((ability) => ability !== ult),
    };
  }

  const spells: GameData['spells'] = {};
  for (const s of Object.values(rawSpells.data)) {
    if (!s.modes.includes('CLASSIC')) continue;
    spells[s.id] = {
      id: s.id,
      name: s.name,
      icon: `${img}/spell/${s.image.full}`,
      cooldown: s.id === 'SummonerSmite' ? null : (s.cooldown[0] ?? null),
    };
  }
  return { version, champions, spells };
}

function readCache(): GameData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as GameData) : null;
  } catch {
    return null;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return (await res.json()) as T;
}

/** Loads recharge times for the few champions that need them. The app still works without them. */
async function loadCharges(
  version: string,
  champions: RawChampions,
): Promise<{ charges: ChargeData; complete: boolean }> {
  const patch = version.split('.').slice(0, 2).join('.');
  const signal = AbortSignal.timeout(CHARGES_TIMEOUT_MS);
  const load = (folder: string, champion: RawChampion) =>
    getJson<{ spells: { ammo?: RawCharges }[] }>(
      `${CHARGES_HOST}/${folder}/plugins/rcp-be-lol-game-data/global/default/v1/champions/${champion.key}.json`,
      signal,
    );
  const needed = Object.values(champions.data).filter((c) =>
    SLOTS.some((key, i) => {
      const raw = c.spells[i];
      return raw && isTracked(c.id, key) && maxCharges(raw) > 1;
    }),
  );
  const charges: ChargeData = {};
  let complete = true;
  await Promise.all(
    needed.map(async (c) => {
      try {
        const file = await load(patch, c).catch(() => {
          // A new patch can reach Riot's files first, and recharge times rarely change.
          complete = false;
          return load('latest', c);
        });
        charges[c.id] = file.spells.map((spell) => spell.ammo);
      } catch {
        complete = false;
      }
    }),
  );
  return { charges, complete };
}

export async function loadGameData(): Promise<GameData> {
  const cached = readCache();
  try {
    const [version] = await getJson<string[]>(`${HOST}/api/versions.json`);
    if (!version) throw new Error('Riot returned no patch versions');
    if (cached?.version === version) return cached;

    const base = `${HOST}/cdn/${version}/data/en_US`;
    const [champions, spells] = await Promise.all([
      getJson<RawChampions>(`${base}/championFull.json`),
      getJson<RawSpells>(`${base}/summoner.json`),
    ]);
    const { charges, complete } = await loadCharges(version, champions);
    const data = parseGameData(version, champions, spells, charges);
    // Try again next visit instead of keeping missing or older recharge times all patch.
    if (!complete) return data;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    } catch {
      // Storage can be full or blocked; the app works without the cache.
    }
    return data;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

/** Champion names in Chinese by champion ID, as players say them: 阿狸, 九尾妖狐, 妖狐. */
export type ChineseNames = Record<string, string[]>;

export async function loadChineseNames(version: string): Promise<ChineseNames> {
  const { data } = await getJson<{ data: Record<string, { title: string; name: string }> }>(
    `${HOST}/cdn/${version}/data/zh_CN/champion.json`,
  );
  // This file has the champion's name under `title` and their epithet under `name`.
  return Object.fromEntries(
    Object.entries(data).map(([id, { title, name }]) => [id, [title, name, name.slice(-2)]]),
  );
}
