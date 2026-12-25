import type { CSSProperties, MouseEvent } from 'react';
import type { TimerInfo, TimerView } from '../lib/view';

export function TimerIcon({ info, view }: { info: TimerInfo; view: TimerView }) {
  return (
    <>
      {info.icon && <img src={info.icon} alt="" draggable={false} />}
      {view.running && (
        <span
          className="sweep"
          style={{ '--left': `${view.progress * 360}deg` } as CSSProperties}
        />
      )}
      {info.hotkey && <span className="hotkey">{info.hotkey}</span>}
      {view.charges && <span className="charges">{view.charges.available}</span>}
    </>
  );
}

/**
 * Left-click records a cast and right-click takes one back. Without charges
 * there is only one cast to take back, so clicking a running timer clears it.
 */
export function timerClicks(view: TimerView, onCast: () => void, onTakeBack: () => void) {
  return {
    onClick: view.running && !view.charges ? onTakeBack : onCast,
    onContextMenu: (event: MouseEvent) => {
      event.preventDefault();
      if (view.running) onTakeBack();
    },
  };
}
