import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'league-timer:overlay';
const ENEMY_COUNT = 5;

export const CELL = 48;
export const GAP = 4;
export const PADDING = 6;
const FIRST_OPEN_SCALE = 1.25;

export interface OverlaySettings {
  layout: 'rows' | 'columns';
  spells: boolean;
  ults: boolean;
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
  controls: false,
  enemies: Array<boolean>(ENEMY_COUNT).fill(true),
};

/** Cells per enemy: portrait, then timers, then ult rank and the two haste inputs. */
export function cellsPerEnemy(settings: OverlaySettings): number {
  return 1 + (settings.spells ? 2 : 0) + (settings.ults ? 1 : 0) + (settings.controls ? 3 : 0);
}

export function overlaySize(settings: OverlaySettings): Size {
  const span = (cells: number) => cells * CELL + (cells - 1) * GAP + PADDING * 2;
  const along = span(cellsPerEnemy(settings));
  const across = span(settings.enemies.filter(Boolean).length);
  return settings.layout === 'rows'
    ? { width: along, height: across }
    : { width: across, height: along };
}

export function fitScale(content: Size, available: Size): number {
  return Math.min(available.width / content.width, available.height / content.height);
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
    if (!enemiesValid || !(merged.spells || merged.ults)) return DEFAULT_OVERLAY;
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
    setWin(pip);
  }, [content.width, content.height]);

  // Keep the player's chosen scale when a setting changes the overlay's shape.
  useEffect(() => {
    const previous = shown.current;
    const next = { width: content.width, height: content.height };
    shown.current = next;
    if (!win || (previous.width === next.width && previous.height === next.height)) return;
    const scale = fitScale(previous, { width: win.innerWidth, height: win.innerHeight });
    try {
      win.resizeTo(
        Math.round(next.width * scale) + win.outerWidth - win.innerWidth,
        Math.round(next.height * scale) + win.outerHeight - win.innerHeight,
      );
    } catch {
      // Browsers can refuse a resize; the contents still scale to fit.
    }
  }, [win, content.width, content.height]);

  return { win, open, close: () => win?.close() };
}
