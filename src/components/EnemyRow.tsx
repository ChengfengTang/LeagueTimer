import type { Dispatch } from 'react';
import { MAX_HASTE } from '../lib/cooldowns';
import { rankChoices, type GameData } from '../lib/ddragon';
import {
  abilityFor,
  championOf,
  timerKeys,
  timingFor,
  type Action,
  type Enemy,
  type Settings,
  type TimerKey,
} from '../lib/state';
import { ownerName, timerInfo } from '../lib/view';
import { NumberField } from './NumberField';
import { RankButton } from './RankButton';
import { TimerTile } from './TimerTile';

const MAX_CUSTOM_ULT = 300;

interface Props {
  enemy: Enemy;
  row: number;
  data: GameData;
  now: number;
  dispatch: Dispatch<Action>;
  onCast: (row: number, key: TimerKey) => void;
  onTakeBack: (row: number, key: TimerKey) => void;
  onPickChampion: () => void;
  onPickSpell: (slot: 0 | 1) => void;
}

export function EnemyRow(props: Props) {
  const { enemy, row, data, now, dispatch } = props;
  const champion = championOf(enemy, data);
  const owner = ownerName(enemy, data);
  const change = (settings: Settings) => dispatch({ type: 'settings', row, settings });

  const tile = (key: TimerKey) => {
    const ability = abilityFor(enemy, key, data);
    return (
      <TimerTile
        key={key}
        owner={owner}
        info={timerInfo(enemy, key, data)}
        timing={timingFor(enemy, key, data)}
        timer={enemy.timers[key]}
        now={now}
        onCast={() => props.onCast(row, key)}
        onTakeBack={() => props.onTakeBack(row, key)}
        onAdjust={(seconds) => dispatch({ type: 'adjust', row, key, now: Date.now(), seconds })}
        onChange={
          key === 'spell0' || key === 'spell1'
            ? () => props.onPickSpell(key === 'spell0' ? 0 : 1)
            : undefined
        }
      >
        {ability && rankChoices(ability) > 1 && (
          <RankButton
            className="rank"
            owner={owner}
            ability={ability}
            rank={enemy.ranks[ability.key]}
            onChange={(rank) => change({ ranks: { ...enemy.ranks, [ability.key]: rank } })}
          >
            Rank {enemy.ranks[ability.key]}
          </RankButton>
        )}
      </TimerTile>
    );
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

      <div className="tiles">{timerKeys(enemy, data).map(tile)}</div>

      <div className="settings">
        {champion && !champion.ult.cooldowns && (
          <NumberField
            label="Ult cooldown"
            accessibleLabel={`${owner} ultimate cooldown in seconds`}
            value={enemy.customUlt ?? 0}
            max={MAX_CUSTOM_ULT}
            onChange={(v) => change({ customUlt: v || null })}
          />
        )}
        <NumberField
          label="Ability haste"
          accessibleLabel={`${owner} ability haste`}
          value={enemy.abilityHaste}
          max={MAX_HASTE}
          onChange={(v) => change({ abilityHaste: v })}
        />
        <NumberField
          label="Summoner haste"
          accessibleLabel={`${owner} summoner spell haste`}
          value={enemy.summonerHaste}
          max={MAX_HASTE}
          onChange={(v) => change({ summonerHaste: v })}
        />
      </div>
    </section>
  );
}
