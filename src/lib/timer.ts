export interface Timing {
  /** Seconds until the ability, or one charge of it, is back. */
  seconds: number;
  /** How many uses the ability can store; 1 for ordinary cooldowns. */
  charges: number;
}

/** Absolute times, so timers stay right through reloads and throttled tabs. */
export interface Timer {
  startedAt: number;
  /** When the ability, or the next charge of it, is back. */
  endsAt: number;
  /** Only on abilities that store charges. `missing` is how many were gone before `endsAt`. */
  charges?: { missing: number; max: number; rechargeMs: number };
}

export interface ChargeState {
  available: number;
  missing: number;
  /** When the next charge lands, while any are missing. */
  nextAt: number;
}

/** An ordinary cooldown acts like a single charge, so its recharge time never matters. */
const ONE_CHARGE = { missing: 1, max: 1, rechargeMs: 1 };

/** Charges come back one at a time, each starting when the one before it lands. */
export function chargeState(timer: Timer, now: number): ChargeState {
  const { missing, max, rechargeMs } = timer.charges ?? ONE_CHARGE;
  const returned =
    now < timer.endsAt ? 0 : Math.min(missing, 1 + Math.floor((now - timer.endsAt) / rechargeMs));
  return {
    available: max - missing + returned,
    missing: missing - returned,
    nextAt: timer.endsAt + returned * rechargeMs,
  };
}

/** Starts a cooldown, or uses one more charge of an ability that stores them. */
export function recordCast(timer: Timer | undefined, now: number, timing: Timing): Timer {
  const { charges: max } = timing;
  const rechargeMs = timing.seconds * 1000;
  const fresh = { startedAt: now, endsAt: now + rechargeMs };
  if (max === 1) return fresh;

  const state = timer && chargeState(timer, now);
  if (!state || state.missing === 0) return { ...fresh, charges: { missing: 1, max, rechargeMs } };
  // Casting at zero means a charge came back sooner than expected, so the next one just started.
  if (state.available === 0) return { ...fresh, charges: { missing: max, max, rechargeMs } };
  // Counting from what's available means a rank-up that raises the cap doesn't add a free charge.
  const missing = Math.max(1, max - state.available + 1);
  return { startedAt: now, endsAt: state.nextAt, charges: { missing, max, rechargeMs } };
}

/** Undoes one cast. Returns null when that leaves nothing to time. */
export function takeBackCast(timer: Timer, now: number): Timer | null {
  const { missing, nextAt } = chargeState(timer, now);
  if (!timer.charges || missing <= 1) return null;
  return { ...timer, endsAt: nextAt, charges: { ...timer.charges, missing: missing - 1 } };
}

/** Moves the next return earlier or later, but never into the past. */
export function adjustTimer(timer: Timer, now: number, seconds: number): Timer {
  const { missing, nextAt } = chargeState(timer, now);
  if (missing === 0) return timer;
  return {
    ...timer,
    endsAt: Math.max(now, nextAt + seconds * 1000),
    charges: timer.charges && { ...timer.charges, missing },
  };
}

/** When the enemy can use the ability again, or null if they never ran out of charges. */
export function readyAt(timer: Timer): number | null {
  const { charges, endsAt } = timer;
  return charges && charges.missing < charges.max ? null : endsAt;
}
