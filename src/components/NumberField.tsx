import { useState } from 'react';

interface Props {
  label: string;
  /** Full name for screen readers, since every enemy has the same fields. */
  accessibleLabel: string;
  value: number;
  max: number;
  className?: string;
  onChange: (value: number) => void;
}

export function NumberField(props: Props) {
  const { label, accessibleLabel, value, max, className = 'field', onChange } = props;
  // The draft keeps a cleared field empty while typing instead of snapping to 0.
  const [draft, setDraft] = useState(String(value));
  const parse = (text: string) => Math.min(max, Number(text.replace(/\D/g, '')) || 0);
  const shown = parse(draft) === value ? draft : String(value);

  return (
    <label className={className}>
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        aria-label={accessibleLabel}
        value={shown}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const text = e.target.value.replace(/\D/g, '');
          setDraft(text);
          onChange(parse(text));
        }}
        onBlur={() => setDraft(String(value))}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}
