import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EnemyRow } from './components/EnemyRow';
import { Picker } from './components/Picker';
import { playReady, unlockSound, useNow } from './lib/clock';
import { loadGameData, type GameData } from './lib/ddragon';
import {
  loadGame,
  reducer,
  saveGame,
  TIMER_KEYS,
  type Action,
  type Enemy,
  type TimerKey,
} from './lib/state';

const SOUND_KEY = 'league-timer:sound';
const UNDO_MS = 6000;

type Picking = { row: number; slot: 'champion' | 0 | 1 } | null;

function timerName(enemy: Enemy, key: TimerKey, data: GameData): string {
  const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
  const owner = champion?.name ?? enemy.role;
  if (key === 'ult') return `${owner} ultimate`;
  const spell = data.spells[enemy.spells[key === 'spell0' ? 0 : 1]];
  return `${owner} ${spell?.name ?? 'spell'}`;
}

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function App() {
  const [data, setData] = useState<GameData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    loadGameData().then(setData, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (data) return <Tracker data={data} />;
  return (
    <main className="notice">
      {failed ? (
        <>
          <h1>Champion data didn’t load</h1>
          <p>LeagueTimer gets cooldowns from Riot. Check your connection and try again.</p>
          <button type="button" className="solid" onClick={load}>
            Try again
          </button>
        </>
      ) : (
        <p role="status">Loading champions…</p>
      )}
    </main>
  );
}

function Tracker({ data }: { data: GameData }) {
  const [enemies, dispatch] = useReducer(reducer, null, loadGame);
  const [picking, setPicking] = useState<Picking>(null);
  const [sound, setSound] = useState(readSound);
  const [undo, setUndo] = useState<{ text: string; action: Action } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const now = useNow();
  const lastTick = useRef(now);

  useEffect(() => saveGame(enemies), [enemies]);

  useEffect(() => {
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, []);

  useEffect(() => {
    const since = lastTick.current;
    lastTick.current = now;
    const ready = enemies.flatMap((enemy) =>
      TIMER_KEYS.filter((key) => {
        const endsAt = enemy.timers[key]?.endsAt;
        return endsAt !== undefined && since < endsAt && endsAt <= now;
      }).map((key) => timerName(enemy, key, data)),
    );
    if (ready.length === 0) return;
    setAnnouncement(`${ready.join(', ')} ready`);
    if (sound) playReady();
  }, [now, enemies, data, sound]);

  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);

  const champions = useMemo(
    () => Object.values(data.champions).sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );
  const spells = useMemo(
    () => Object.values(data.spells).sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );

  const clearTimer = (row: number, key: TimerKey) => {
    const enemy = enemies[row];
    const timer = enemy?.timers[key];
    if (!enemy || !timer) return;
    dispatch({ type: 'clear', row, key });
    setUndo({
      text: `Cleared ${timerName(enemy, key, data)}`,
      action: { type: 'restoreTimer', row, key, timer },
    });
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    if (next) playReady();
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      // The choice still applies until the page reloads.
    }
  };

  const pickingEnemy = picking ? enemies[picking.row] : undefined;

  return (
    <>
      <header className="top">
        <h1>LeagueTimer</h1>
        <p className="patch">Patch {data.version.split('.').slice(0, 2).join('.')}</p>
        <div className="top-actions">
          <button type="button" className="quiet" aria-pressed={sound} onClick={toggleSound}>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              setUndo({ text: 'Started a new game', action: { type: 'replace', enemies } });
              dispatch({ type: 'newGame' });
            }}
          >
            New game
          </button>
        </div>
      </header>

      <main className="board">
        {enemies.map((enemy, row) => (
          <EnemyRow
            key={enemy.role}
            enemy={enemy}
            row={row}
            data={data}
            now={now}
            dispatch={dispatch}
            onClear={clearTimer}
            onPickChampion={() => setPicking({ row, slot: 'champion' })}
            onPickSpell={(slot) => setPicking({ row, slot })}
          />
        ))}
      </main>

      <footer className="legal">
        LeagueTimer isn’t endorsed by Riot Games and doesn’t reflect the views or opinions of Riot
        Games or anyone officially involved in producing or managing Riot Games properties. Riot
        Games and all associated properties are trademarks or registered trademarks of Riot Games,
        Inc.
      </footer>

      {picking && pickingEnemy && (
        <Picker
          title={
            picking.slot === 'champion' ? `${pickingEnemy.role} champion` : 'Summoner spell'
          }
          searchable={picking.slot === 'champion'}
          options={picking.slot === 'champion' ? champions : spells}
          selected={
            picking.slot === 'champion'
              ? pickingEnemy.championId
              : pickingEnemy.spells[picking.slot]
          }
          onClose={() => setPicking(null)}
          onPick={(id) => {
            const { row, slot } = picking;
            dispatch(
              slot === 'champion'
                ? { type: 'champion', row, championId: id }
                : { type: 'spell', row, slot, spellId: id },
            );
            setPicking(null);
          }}
        />
      )}

      {undo && (
        <div className="toast">
          <span role="status">{undo.text}</span>
          <button
            type="button"
            onClick={() => {
              dispatch(undo.action);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}
