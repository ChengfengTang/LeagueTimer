import { formatSeconds } from '../lib/cooldowns';
import type { Timer } from '../lib/state';
import { timerLabel, timerView, type TimerInfo } from '../lib/view';

interface Props {
  owner: string;
  info: TimerInfo;
  cooldown: number | null;
  timer: Timer | undefined;
  now: number;
  onStart: () => void;
  onClear: () => void;
  onAdjust: (seconds: number) => void;
  onChange?: () => void;
}

export function TimerTile(props: Props) {
  const { owner, info, cooldown } = props;
  const { name, icon } = info;
  const view = timerView(props.timer, cooldown, props.now);
  const { running } = view;
  const disabled = view.state === 'untimed';

  return (
    <div className="tile" data-state={view.state}>
      <button
        type="button"
        className="tile-main"
        disabled={disabled}
        aria-label={timerLabel(owner, info, cooldown, view)}
        onClick={running ? props.onClear : props.onStart}
      >
        <span className="tile-icon">
          {icon && <img src={icon} alt="" width={48} height={48} />}
          {running && (
            <span
              className="sweep"
              style={{ '--left': `${view.progress * 360}deg` } as React.CSSProperties}
            />
          )}
        </span>
        <span className="tile-text">
          {running ? (
            <span className="count">{formatSeconds(view.remaining)}</span>
          ) : disabled ? (
            <span className="untimed">{info.untimedLabel}</span>
          ) : (
            <>
              <span className="up">Up</span>
              <span className="full">
                {formatSeconds(cooldown!)}
                {cooldown! <= 59 && 's'}
              </span>
            </>
          )}
        </span>
      </button>
      <div className="tile-foot">
        {running ? (
          <>
            <button
              type="button"
              aria-label={`Take 5 seconds off ${owner} ${name}`}
              onClick={() => props.onAdjust(-5)}
            >
              −5s
            </button>
            <button
              type="button"
              aria-label={`Add 5 seconds to ${owner} ${name}`}
              onClick={() => props.onAdjust(5)}
            >
              +5s
            </button>
          </>
        ) : props.onChange ? (
          <button
            type="button"
            className="tile-name"
            aria-label={`Change ${owner} ${name}`}
            onClick={props.onChange}
          >
            {name}
            <svg viewBox="0 0 10 6" width="9" aria-hidden="true">
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        ) : (
          <span className="tile-name" title={name}>
            {name}
          </span>
        )}
      </div>
    </div>
  );
}
