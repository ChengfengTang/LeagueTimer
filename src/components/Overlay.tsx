import { useEffect, useState, type Dispatch, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatSeconds, MAX_HASTE } from '../lib/cooldowns';
import { rankChoices, type AbilityKey, type GameData } from '../lib/ddragon';
import type { ListenStatus } from '../lib/listen';
import {
  CELL,
  cellsPerEnemy,
  fitScale,
  GAP,
  overlaySize,
  PADDING,
  type OverlaySettings,
} from '../lib/overlay';
import {
  abilityFor,
  championOf,
  timingFor,
  type Action,
  type Enemy,
  type Settings,
  type TimerKey,
} from '../lib/state';
import { HOTKEYS, ownerName, timerInfo, timerLabel, timerView } from '../lib/view';
import { MicIcon } from './MicIcon';
import { NumberField } from './NumberField';
import { RankButton } from './RankButton';
import { timerClicks, TimerIcon } from './TimerIcon';

interface Props {
  enemies: Enemy[];
  data: GameData;
  now: number;
  settings: OverlaySettings;
  /** Ability cells per enemy, from `abilityColumns`. */
  columns: number;
  listening: ListenStatus;
  dispatch: Dispatch<Action>;
  onCast: (row: number, key: TimerKey) => void;
  onTakeBack: (row: number, key: TimerKey) => void;
}

const blank = (key: string) => <span key={key} className="cell cell-blank" />;

export function Overlay(props: Props) {
  const { enemies, data, now, settings, columns, dispatch } = props;
  const cells = `repeat(${cellsPerEnemy(settings, columns)}, ${CELL}px)`;
  const change = (row: number, next: Settings) =>
    dispatch({ type: 'settings', row, settings: next });

  const timer = (enemy: Enemy, row: number, key: TimerKey) => {
    const info = timerInfo(enemy, key, data);
    const timing = timingFor(enemy, key, data);
    const view = timerView(enemy.timers[key], timing, now);
    const label = timerLabel(ownerName(enemy, data), info, timing, view);
    return (
      <button
        key={key}
        type="button"
        className="cell cell-timer"
        data-state={view.state}
        disabled={view.state === 'untimed'}
        aria-label={label}
        title={view.charges && view.running ? `${label}. Right-click to give one back.` : label}
        {...timerClicks(
          view,
          () => props.onCast(row, key),
          () => props.onTakeBack(row, key),
        )}
      >
        <TimerIcon info={info} view={view} />
        {view.running && <span className="cell-count">{formatSeconds(view.remaining)}</span>}
      </button>
    );
  };

  const rank = (enemy: Enemy, row: number, key: AbilityKey) => {
    const ability = abilityFor(enemy, key, data);
    if (!ability || rankChoices(ability) < 2) return blank(`rank-${key}`);
    return (
      <RankButton
        key={`rank-${key}`}
        className="cell cell-rank"
        owner={ownerName(enemy, data)}
        ability={ability}
        rank={enemy.ranks[key]}
        onChange={(next) => change(row, { ranks: { ...enemy.ranks, [key]: next } })}
      >
        <span>{HOTKEYS[key]}</span>
        <strong>{enemy.ranks[key]}</strong>
      </RankButton>
    );
  };

  return (
    <div
      className="overlay"
      style={{
        ...overlaySize(settings, columns),
        padding: PADDING,
        gap: GAP,
        ...(settings.layout === 'rows'
          ? { gridTemplateColumns: cells, gridAutoRows: CELL }
          : { gridTemplateRows: cells, gridAutoColumns: CELL, gridAutoFlow: 'column' }),
      }}
    >
      {enemies.map((enemy, row) => {
        if (!settings.enemies[row]) return null;
        const champion = championOf(enemy, data);
        const owner = ownerName(enemy, data);
        const abilities = Array.from({ length: columns }, (_, i) => champion?.abilities[i]?.key);
        const ranked = settings.ults ? ['ult' as const, ...abilities] : abilities;
        return (
          <div key={enemy.role} className="overlay-enemy" role="group" aria-label={enemy.role}>
            {champion ? (
              <img className="cell" src={champion.icon} alt={champion.name} title={champion.name} />
            ) : (
              <span className="cell cell-role">{enemy.role.slice(0, 3)}</span>
            )}
            {settings.spells && timer(enemy, row, 'spell0')}
            {settings.spells && timer(enemy, row, 'spell1')}
            {ranked.map((key, i) => (key ? timer(enemy, row, key) : blank(`timer-${i}`)))}
            {settings.controls && (
              <>
                {ranked.map((key, i) => (key ? rank(enemy, row, key) : blank(`rank-${i}`)))}
                <NumberField
                  className="cell cell-field"
                  label="AH"
                  accessibleLabel={`${owner} ability haste`}
                  value={enemy.abilityHaste}
                  max={MAX_HASTE}
                  onChange={(v) => change(row, { abilityHaste: v })}
                />
                <NumberField
                  className="cell cell-field"
                  label="SH"
                  accessibleLabel={`${owner} summoner spell haste`}
                  value={enemy.summonerHaste}
                  max={MAX_HASTE}
                  onChange={(v) => change(row, { summonerHaste: v })}
                />
              </>
            )}
          </div>
        );
      })}
      {props.listening !== 'off' && (
        <span className="overlay-mic">
          <MicIcon status={props.listening} />
        </span>
      )}
    </div>
  );
}

interface WindowProps extends Props {
  win: Window;
  children?: ReactNode;
}

export function OverlayWindow({ win, children, ...props }: WindowProps) {
  const [available, setAvailable] = useState({ width: win.innerWidth, height: win.innerHeight });
  useEffect(() => {
    const measure = () => setAvailable({ width: win.innerWidth, height: win.innerHeight });
    measure();
    win.addEventListener('resize', measure);
    return () => win.removeEventListener('resize', measure);
  }, [win]);

  const content = overlaySize(props.settings, props.columns);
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
