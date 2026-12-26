export interface Choice {
  label: string;
  on: boolean;
  locked?: boolean;
  lang?: string;
  onClick: () => void;
}

export function Choices({ title, choices }: { title: string; choices: Choice[] }) {
  return (
    <div className="choices" role="group" aria-label={title}>
      <span className="choices-title">{title}</span>
      <div className="choices-list">
        {choices.map((c) => (
          <button
            key={c.label}
            type="button"
            lang={c.lang}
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
