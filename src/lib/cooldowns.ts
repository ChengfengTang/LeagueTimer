export const MAX_HASTE = 500;

export function clampHaste(value: number): number {
  return Math.min(MAX_HASTE, Math.max(0, Math.round(value) || 0));
}

export function withHaste(baseSeconds: number, haste: number): number {
  return (baseSeconds * 100) / (100 + Math.max(0, haste));
}

/**
 * Some cooldowns in Riot's data aren't real: 0-1s placeholders (Bel'Veth,
 * Shyvana) and, for abilities that store charges, the short gap between casts.
 * Timing those would show a wrong number.
 */
export function hasUsableCooldown(cooldowns: number[], maxCharges: number): boolean {
  const longest = Math.max(0, ...cooldowns);
  if (longest <= 1) return false;
  return !(maxCharges > 1 && longest < 10);
}

export function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  if (whole < 60) return String(whole);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  const text = formatSeconds(seconds);
  return text.includes(':') ? text : `${text}s`;
}
