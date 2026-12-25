import type { ReactNode } from 'react';
import { formatDuration, formatSeconds } from '../lib/cooldowns';
import type { Timer, Timing } from '../lib/timer';
import { timerLabel, timerView, type TimerInfo } from '../lib/view';
import { timerClicks, TimerIcon } from './TimerIcon';

interface Props {
  owner: string;
  info: TimerInfo;
  timing: Timing | null;
  timer: Timer | undefined;
  now: number;
  onCast: () => void;
  onTakeBack: () => void;
  onAdjust: (seconds: number) => void;
  onChange?: () => void;
  /** Rank control, for abilities whose cooldown depends on it. */
  children?: ReactNode;
}

export function TimerTile(props: Props) {
  const { owner, info, timing } = props;
  const { name } = info;
  const view = timerView(props.timer, timing, props.now);

  return (
    <div className="tile" data-state={view.state}>
      <button
        type="button"
        className="tile-main"
        disabled={view.state === 'untimed'}
        aria-label={timerLabel(owner, info, timing, view)}
        {...timerClicks(view, props.onCast, props.onTakeBack)}
      >
        <span className="tile-icon">
          <TimerIcon info={info} view={view} />
        </span>
        <span className="tile-text">
          {view.usable ? (
            <>
              <span className="up">Up</span>
              <span className="full">
                {view.running
                  ? `+1 in ${formatDuration(view.remaining)}`
                  : timing && formatDuration(timing.seconds)}
              </span>
            </>
          ) : view.running ? (
            <span className="count">{formatSeconds(view.remaining)}</span>
          ) : (
            <span className="untimed">{info.untimedLabel}</span>
          )}
        </span>
      </button>
      <div className="tile-foot">
        {view.running ? (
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
            {view.charges && (
              <button
                type="button"
                aria-label={`Give ${owner} ${name} one charge back`}
                title="Give one charge back"
                onClick={props.onTakeBack}
              >
                +1
              </button>
            )}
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
        {props.children}
      </div>
    </div>
  );
}
