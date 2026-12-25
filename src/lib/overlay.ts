import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameData } from './ddragon';
import { championOf, type Enemy } from './state';

const STORAGE_KEY = 'league-timer:overlay';
const ENEMY_COUNT = 5;

export const CELL = 48;
export const GAP = 4;
export const PADDING = 6;
const FIRST_OPEN_SCALE = 1.25;
const SIZE_SLACK = 4;

export interface OverlaySettings {
  layout: 'rows' | 'columns';
  spells: boolean;
  ults: boolean;
  abilities: boolean;
  controls: boolean;
  enemies: boolean[];
}

export interface Size {
  width: number;
  height: number;
}

export const DEFAULT_OVERLAY: OverlaySettings = {
  layout: 'rows',
  spells: true,
  ults: true,
  abilities: true,
  controls: false,
  enemies: Array<boolean>(ENEMY_COUNT).fill(true),
};

/** Every enemy gets as many ability cells as the shown enemy with the most, so they line up. */
export function abilityColumns(
  settings: OverlaySettings,
  enemies: Enemy[],
  data: GameData,
): number {
  if (!settings.abilities) return 0;
  const shown = enemies.filter((_, i) => settings.enemies[i]);
  return Math.max(0, ...shown.map((enemy) => championOf(enemy, data)?.abilities.length ?? 0));
}

/** Cells per enemy: portrait, timers, then a rank for each ability and the two haste inputs. */
export function cellsPerEnemy(settings: OverlaySettings, columns: number): number {
  const ranked = (settings.ults ? 1 : 0) + columns;
  return 1 + (settings.spells ? 2 : 0) + ranked + (settings.controls ? ranked + 2 : 0);
}

export function overlaySize(settings: OverlaySettings, columns: number): Size {
  const span = (cells: number) => cells * CELL + (cells - 1) * GAP + PADDING * 2;
  const along = span(cellsPerEnemy(settings, columns));
  const across = span(settings.enemies.filter(Boolean).length);
  return settings.layout === 'rows'
    ? { width: along, height: across }
    : { width: across, height: along };
}

export function fitScale(content: Size, available: Size): number {
  return Math.min(available.width / content.width, available.height / content.height);
}

/**
 * Browsers can miss the requested window size by a pixel or two. Measuring the
 * scale from that every time would slowly grow the overlay, so a new scale only
 * counts once the player has clearly resized the window.
 */
export function chosenScale(content: Size, expected: number, actual: Size): number {
  const off = Math.max(
    Math.abs(actual.width - content.width * expected),
    Math.abs(actual.height - content.height * expected),
  );
  return off <= SIZE_SLACK ? expected : fitScale(content, actual);
}

export function parseOverlaySettings(raw: string | null): OverlaySettings {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<OverlaySettings> | null;
    if (!saved) return DEFAULT_OVERLAY;
    const merged = { ...DEFAULT_OVERLAY, ...saved };
    const enemiesValid =
      Array.isArray(merged.enemies) &&
      merged.enemies.length === ENEMY_COUNT &&
      merged.enemies.some(Boolean);
    const showsTimers = merged.spells || merged.ults || merged.abilities;
    if (!enemiesValid || !showsTimers) return DEFAULT_OVERLAY;
    return merged;
  } catch {
    return DEFAULT_OVERLAY;
  }
}

export function useOverlaySettings() {
  const [settings, setSettings] = useState(() => {
    try {
      return parseOverlaySettings(localStorage.getItem(STORAGE_KEY));
    } catch {
      return DEFAULT_OVERLAY;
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

export const overlaySupported = 'documentPictureInPicture' in globalThis;

function copyStyles(target: Document): void {
  for (const sheet of document.styleSheets) {
    if (sheet.href) {
      const link = target.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      target.head.append(link);
    } else if (sheet.ownerNode) {
      target.head.append(target.importNode(sheet.ownerNode, true));
    }
  }
}

/** Manages the always-on-top window. Only one can be open per tab. */
export function useOverlayWindow(content: Size) {
  const [win, setWin] = useState<Window | null>(null);
  const shown = useRef(content);
  const scale = useRef(FIRST_OPEN_SCALE);

  const open = useCallback(async () => {
    const pip = await documentPictureInPicture.requestWindow({
      width: Math.round(content.width * FIRST_OPEN_SCALE),
      height: Math.round(content.height * FIRST_OPEN_SCALE),
    });
    copyStyles(pip.document);
    pip.document.title = 'LeagueTimer';
    pip.document.documentElement.lang = 'en';
    pip.document.body.className = 'overlay-body';
    pip.addEventListener('pagehide', () => setWin(null));
    scale.current = FIRST_OPEN_SCALE;
    setWin(pip);
  }, [content.width, content.height]);

  // Keep the player's chosen scale when a setting changes the overlay's shape.
  useEffect(() => {
    const previous = shown.current;
    const next = { width: content.width, height: content.height };
    shown.current = next;
    if (!win || (previous.width === next.width && previous.height === next.height)) return;
    const actual = { width: win.innerWidth, height: win.innerHeight };
    scale.current = chosenScale(previous, scale.current, actual);
    try {
      win.resizeTo(
        Math.round(next.width * scale.current) + win.outerWidth - win.innerWidth,
        Math.round(next.height * scale.current) + win.outerHeight - win.innerHeight,
      );
    } catch {
      // Browsers can refuse a resize; the contents still scale to fit.
    }
  }, [win, content.width, content.height]);

  return { win, open, close: () => win?.close() };
}
