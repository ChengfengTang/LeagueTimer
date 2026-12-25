import type { ReactNode } from 'react';
import { overlaySupported, type OverlaySettings } from '../lib/overlay';

interface Props {
  settings: OverlaySettings;
  roles: string[];
  failed: boolean;
  onChange: (settings: OverlaySettings) => void;
  preview: ReactNode;
}

interface Choice {
  label: string;
  on: boolean;
  locked?: boolean;
  onClick: () => void;
}

function Choices({ title, choices }: { title: string; choices: Choice[] }) {
  return (
    <div className="choices" role="group" aria-label={title}>
      <span className="choices-title">{title}</span>
      <div className="choices-list">
        {choices.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={c.on}
            disabled={c.locked}
            onClick={c.onClick}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OverlaySettingsPanel({ settings, roles, failed, onChange, preview }: Props) {
  const set = (changes: Partial<OverlaySettings>) => onChange({ ...settings, ...changes });
  const enemyCount = settings.enemies.filter(Boolean).length;
  const timerKinds = [settings.spells, settings.ults, settings.abilities].filter(Boolean).length;

  return (
    <section className="overlay-panel" aria-label="Overlay settings">
      <div className="overlay-options">
        {!overlaySupported && (
          <p className="warning">
            This browser can’t keep a window in front of the game. Open LeagueTimer in Chrome, Edge
            or Firefox 151 or later on your computer.
          </p>
        )}
        {failed && <p className="warning">The overlay didn’t open. Click Open overlay again.</p>}
        <Choices
          title="Layout"
          choices={[
            {
              label: 'Tall',
              on: settings.layout === 'rows',
              onClick: () => set({ layout: 'rows' }),
            },
            {
              label: 'Wide',
              on: settings.layout === 'columns',
              onClick: () => set({ layout: 'columns' }),
            },
          ]}
        />
        <Choices
          title="Show"
          choices={[
            {
              label: 'Summoner spells',
              on: settings.spells,
              locked: settings.spells && timerKinds === 1,
              onClick: () => set({ spells: !settings.spells }),
            },
            {
              label: 'Ultimates',
              on: settings.ults,
              locked: settings.ults && timerKinds === 1,
              onClick: () => set({ ults: !settings.ults }),
            },
            {
              label: 'Abilities',
              on: settings.abilities,
              locked: settings.abilities && timerKinds === 1,
              onClick: () => set({ abilities: !settings.abilities }),
            },
            {
              label: 'Haste and ranks',
              on: settings.controls,
              onClick: () => set({ controls: !settings.controls }),
            },
          ]}
        />
        <Choices
          title="Enemies"
          choices={roles.map((role, i) => ({
            label: role,
            on: settings.enemies[i] ?? true,
            locked: Boolean(settings.enemies[i]) && enemyCount === 1,
            onClick: () => set({ enemies: settings.enemies.map((on, j) => (j === i ? !on : on)) }),
          }))}
        />
        <p className="hint">
          In League, press Esc, then set Video → Window Mode to Borderless. Drag the overlay’s edges
          to resize it.
        </p>
        <p className="hint">
          Click an ability when they use it. On one with a charge count, each click uses a charge and
          a right-click gives one back.
        </p>
      </div>
      <div className="overlay-preview" inert>
        {preview}
      </div>
    </section>
  );
}
