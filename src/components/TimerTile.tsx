import { formatSeconds } from '../lib/cooldowns';
import type { Timer } from '../lib/state';

const SOON_SECONDS = 15;
const JUST_READY_MS = 10_000;

interface Props {
  owner: string;
  name: string;
  icon: string | null;
  cooldown: number | null;
  untimedLabel: string;
  timer: Timer | undefined;
  now: number;
  onStart: () => void;
  onClear: () => void;
  onAdjust: (seconds: number) => void;
  onChange?: () => void;
}

export function TimerTile(props: Props) {
  const { owner, name, icon, cooldown, timer, now } = props;
  const total = timer ? (timer.endsAt - timer.startedAt) / 1000 : 0;
  // `now` can lag the click by one tick, which would briefly show an extra second.
  const remaining = timer ? Math.min(total, (timer.endsAt - now) / 1000) : 0;
  const running = remaining > 0;
  const progress = running ? remaining / total : 0;
  const disabled = !running && cooldown === null;

  let state = 'ready';
  if (running) state = remaining <= SOON_SECONDS ? 'soon' : 'down';
  else if (disabled) state = 'untimed';
  else if (timer && now - timer.endsAt < JUST_READY_MS) state = 'just-ready';

  let label = `Start ${owner} ${name}, ${cooldown === null ? '' : formatSeconds(cooldown)}`;
  if (running) label = `Clear ${owner} ${name} timer`;
  if (disabled) label = `${owner} ${name}: ${props.untimedLabel}`;

  return (
    <div className="tile" data-state={state}>
      <button
        type="button"
        className="tile-main"
        disabled={disabled}
        aria-label={label}
        onClick={running ? props.onClear : props.onStart}
      >
        <span className="tile-icon">
          {icon && <img src={icon} alt="" width={48} height={48} />}
          {running && (
            <span
              className="sweep"
              style={{ '--left': `${progress * 360}deg` } as React.CSSProperties}
            />
          )}
        </span>
        <span className="tile-text">
          {running ? (
            <span className="count">{formatSeconds(remaining)}</span>
          ) : disabled ? (
            <span className="untimed">{props.untimedLabel}</span>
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
