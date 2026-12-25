import { useEffect, useState, type CSSProperties, type Dispatch } from 'react';
import { createPortal } from 'react-dom';
import { formatSeconds, MAX_HASTE } from '../lib/cooldowns';
import type { GameData } from '../lib/ddragon';
import {
  CELL,
  cellsPerEnemy,
  fitScale,
  GAP,
  overlaySize,
  PADDING,
  type OverlaySettings,
} from '../lib/overlay';
import { cooldownFor, type Action, type Enemy, type TimerKey } from '../lib/state';
import { ownerName, timerInfo, timerLabel, timerView } from '../lib/view';
import { NumberField } from './NumberField';

interface Props {
  enemies: Enemy[];
  data: GameData;
  now: number;
  settings: OverlaySettings;
  dispatch: Dispatch<Action>;
  onClear: (row: number, key: TimerKey) => void;
}

export function Overlay({ enemies, data, now, settings, dispatch, onClear }: Props) {
  const keys: TimerKey[] = [
    ...(settings.spells ? (['spell0', 'spell1'] as const) : []),
    ...(settings.ults ? (['ult'] as const) : []),
  ];
  const cells = `repeat(${cellsPerEnemy(settings)}, ${CELL}px)`;

  const timer = (enemy: Enemy, row: number, key: TimerKey) => {
    const info = timerInfo(enemy, key, data);
    const cooldown = cooldownFor(enemy, key, data);
    const view = timerView(enemy.timers[key], cooldown, now);
    const label = timerLabel(ownerName(enemy, data), info, cooldown, view);
    return (
      <button
        key={key}
        type="button"
        className="cell cell-timer"
        data-state={view.state}
        disabled={view.state === 'untimed'}
        aria-label={label}
        title={label}
        onClick={() => {
          if (view.running) onClear(row, key);
          else if (cooldown !== null) {
            dispatch({ type: 'start', row, key, now: Date.now(), seconds: cooldown });
          }
        }}
      >
        {info.icon && <img src={info.icon} alt="" draggable={false} />}
        {view.running && (
          <>
            <span
              className="sweep"
              style={{ '--left': `${view.progress * 360}deg` } as CSSProperties}
            />
            <span className="cell-count">{formatSeconds(view.remaining)}</span>
          </>
        )}
      </button>
    );
  };

  const controls = (enemy: Enemy, row: number) => {
    const owner = ownerName(enemy, data);
    const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
    const ranks = champion?.ultCooldowns?.length ?? 0;
    const change = (next: Partial<Enemy>) => dispatch({ type: 'settings', row, settings: next });
    return (
      <>
        <button
          type="button"
          className="cell cell-rank"
          disabled={ranks < 2}
          aria-label={`${owner} ultimate rank ${enemy.ultRank}, click for the next rank`}
          onClick={() => change({ ultRank: (enemy.ultRank % ranks) + 1 })}
        >
          <span>Ult</span>
          <strong>{ranks < 2 ? '–' : enemy.ultRank}</strong>
        </button>
        <NumberField
          className="cell cell-field"
          label="AH"
          accessibleLabel={`${owner} ability haste`}
          value={enemy.abilityHaste}
          max={MAX_HASTE}
          onChange={(v) => change({ abilityHaste: v })}
        />
        <NumberField
          className="cell cell-field"
          label="SH"
          accessibleLabel={`${owner} summoner spell haste`}
          value={enemy.summonerHaste}
          max={MAX_HASTE}
          onChange={(v) => change({ summonerHaste: v })}
        />
      </>
    );
  };

  return (
    <div
      className="overlay"
      style={{
        ...overlaySize(settings),
        padding: PADDING,
        gap: GAP,
        ...(settings.layout === 'rows'
          ? { gridTemplateColumns: cells, gridAutoRows: CELL }
          : { gridTemplateRows: cells, gridAutoColumns: CELL, gridAutoFlow: 'column' }),
      }}
    >
      {enemies.map((enemy, row) => {
        if (!settings.enemies[row]) return null;
        const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
        return (
          <div key={enemy.role} className="overlay-enemy" role="group" aria-label={enemy.role}>
            {champion ? (
              <img className="cell" src={champion.icon} alt={champion.name} title={champion.name} />
            ) : (
              <span className="cell cell-role">{enemy.role.slice(0, 3)}</span>
            )}
            {keys.map((key) => timer(enemy, row, key))}
            {settings.controls && controls(enemy, row)}
          </div>
        );
      })}
    </div>
  );
}

interface WindowProps extends Props {
  win: Window;
  children?: React.ReactNode;
}

export function OverlayWindow({ win, children, ...props }: WindowProps) {
  const [available, setAvailable] = useState({ width: win.innerWidth, height: win.innerHeight });
  useEffect(() => {
    const measure = () => setAvailable({ width: win.innerWidth, height: win.innerHeight });
    measure();
    win.addEventListener('resize', measure);
    return () => win.removeEventListener('resize', measure);
  }, [win]);

  const content = overlaySize(props.settings);
  const scale = fitScale(content, available);
  const left = Math.max(0, (available.width - content.width * scale) / 2);

  return createPortal(
    <>
      <div
        className="overlay-fit"
        style={{ transform: `translateX(${left}px) scale(${scale})` }}
      >
        <Overlay {...props} />
      </div>
      {children}
    </>,
    win.document.body,
  );
}
