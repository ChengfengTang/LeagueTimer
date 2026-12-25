import type { Dispatch } from 'react';
import { formatSeconds, MAX_HASTE } from '../lib/cooldowns';
import type { GameData } from '../lib/ddragon';
import { cooldownFor, TIMER_KEYS, type Action, type Enemy, type TimerKey } from '../lib/state';
import { NumberField } from './NumberField';
import { TimerTile } from './TimerTile';

const MAX_CUSTOM_ULT = 300;

interface Props {
  enemy: Enemy;
  row: number;
  data: GameData;
  now: number;
  dispatch: Dispatch<Action>;
  onClear: (row: number, key: TimerKey) => void;
  onPickChampion: () => void;
  onPickSpell: (slot: 0 | 1) => void;
}

export function EnemyRow(props: Props) {
  const { enemy, row, data, now, dispatch } = props;
  const champion = enemy.championId ? data.champions[enemy.championId] : undefined;
  const owner = champion?.name ?? enemy.role;
  const ranks = champion?.ultCooldowns ?? [];

  const tile = (key: TimerKey) => {
    if (key === 'ult') {
      return {
        name: champion?.ultName ?? 'Ultimate',
        icon: champion?.ultIcon ?? null,
        untimedLabel: champion ? 'Enter cooldown' : 'Pick champion',
      };
    }
    const slot = key === 'spell0' ? 0 : 1;
    const spell = data.spells[enemy.spells[slot]];
    return {
      name: spell?.name ?? 'Choose spell',
      icon: spell?.icon ?? null,
      untimedLabel: 'Not timed',
      onChange: () => props.onPickSpell(slot),
    };
  };

  return (
    <section className="enemy" aria-label={`${enemy.role}: ${champion?.name ?? 'no champion'}`}>
      <button
        type="button"
        className="who"
        onClick={props.onPickChampion}
        aria-label={champion ? `Change ${champion.name}` : `Pick ${enemy.role} champion`}
      >
        {champion ? (
          <img src={champion.icon} alt="" width={64} height={64} />
        ) : (
          <span className="who-empty" aria-hidden="true">
            +
          </span>
        )}
        <span className="who-text">
          <span className="who-name">{champion?.name ?? 'Pick champion'}</span>
          <span className="who-role">{enemy.role}</span>
        </span>
      </button>

      <div className="tiles">
        {TIMER_KEYS.map((key) => {
          const cooldown = cooldownFor(enemy, key, data);
          return (
            <TimerTile
              key={key}
              owner={owner}
              {...tile(key)}
              cooldown={cooldown}
              timer={enemy.timers[key]}
              now={now}
              onStart={() =>
                cooldown !== null &&
                dispatch({ type: 'start', row, key, now: Date.now(), seconds: cooldown })
              }
              onClear={() => props.onClear(row, key)}
              onAdjust={(seconds) =>
                dispatch({ type: 'adjust', row, key, now: Date.now(), seconds })
              }
            />
          );
        })}
      </div>

      <div className="settings">
        {champion && !champion.ultCooldowns && (
          <NumberField
            label="Ult cooldown"
            accessibleLabel={`${owner} ultimate cooldown in seconds`}
            value={enemy.customUlt ?? 0}
            max={MAX_CUSTOM_ULT}
            onChange={(v) => dispatch({ type: 'settings', row, settings: { customUlt: v || null } })}
          />
        )}
        {ranks.length > 1 && (
          <div className="field">
            <span>Ult rank</span>
            <div className="ranks" role="group" aria-label={`${owner} ultimate rank`}>
              {ranks.map((seconds, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={enemy.ultRank === i + 1}
                  title={`${formatSeconds(seconds)} before haste`}
                  onClick={() => dispatch({ type: 'settings', row, settings: { ultRank: i + 1 } })}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        )}
        <NumberField
          label="Ability haste"
          accessibleLabel={`${owner} ability haste`}
          value={enemy.abilityHaste}
          max={MAX_HASTE}
          onChange={(v) => dispatch({ type: 'settings', row, settings: { abilityHaste: v } })}
        />
        <NumberField
          label="Summoner haste"
          accessibleLabel={`${owner} summoner spell haste`}
          value={enemy.summonerHaste}
          max={MAX_HASTE}
          onChange={(v) => dispatch({ type: 'settings', row, settings: { summonerHaste: v } })}
        />
      </div>
    </section>
  );
}
