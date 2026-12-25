import { hasUsableCooldown } from './cooldowns';

const HOST = 'https://ddragon.leagueoflegends.com';
const CACHE_KEY = 'league-timer:data';

export interface Champion {
  id: string;
  name: string;
  icon: string;
  ultName: string;
  ultIcon: string;
  /** One entry per rank; null when Riot's data has no cooldown worth timing. */
  ultCooldowns: number[] | null;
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
export interface RawChampions {
  data: Record<string, { id: string; name: string; image: RawImage; spells: RawAbility[] }>;
}
export interface RawSpells {
  data: Record<
    string,
    { id: string; name: string; cooldown: number[]; modes: string[]; image: RawImage }
  >;
}

export function parseGameData(
  version: string,
  rawChampions: RawChampions,
  rawSpells: RawSpells,
): GameData {
  const img = `${HOST}/cdn/${version}/img`;
  const champions: GameData['champions'] = {};
  for (const c of Object.values(rawChampions.data)) {
    const ult = c.spells[3];
    if (!ult) continue;
    champions[c.id] = {
      id: c.id,
      name: c.name,
      icon: `${img}/champion/${c.image.full}`,
      ultName: ult.name,
      ultIcon: `${img}/spell/${ult.image.full}`,
      ultCooldowns: hasUsableCooldown(ult.cooldown, Number(ult.maxammo ?? -1))
        ? ult.cooldown
        : null,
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

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return (await res.json()) as T;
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
    const data = parseGameData(version, champions, spells);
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
