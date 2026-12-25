export const MAX_HASTE = 500;

export function clampHaste(value: number): number {
  return Math.min(MAX_HASTE, Math.max(0, Math.round(value) || 0));
}

export function withHaste(baseSeconds: number, haste: number): number {
  return (baseSeconds * 100) / (100 + Math.max(0, haste));
}

/**
 * Riot's data lists only the gap between casts for charge-based ultimates
 * (Corki, Teemo) and 0-1s placeholders for a few others (Bel'Veth, Shyvana).
 * Timing those would show a wrong number, so the player enters a value instead.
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
