import type { ReactNode } from 'react';
import { rankChoices, type Ability } from '../lib/ddragon';
import { HOTKEYS } from '../lib/view';

interface Props {
  owner: string;
  ability: Ability;
  rank: number;
  className: string;
  children: ReactNode;
  onChange: (rank: number) => void;
}

/** Ranks go up one at a time in game, so one click moves to the next. */
export function RankButton({ owner, ability, rank, className, children, onChange }: Props) {
  const count = rankChoices(ability);
  const step = (by: number) => onChange(((rank - 1 + by + count) % count) + 1);
  return (
    <button
      type="button"
      className={className}
      aria-label={`${owner} ${HOTKEYS[ability.key]} rank ${rank} of ${count}, click for the next rank`}
      title="Click for the next rank, right-click to go back"
      onClick={() => step(1)}
      onContextMenu={(event) => {
        event.preventDefault();
        step(-1);
      }}
    >
      {children}
    </button>
  );
}
