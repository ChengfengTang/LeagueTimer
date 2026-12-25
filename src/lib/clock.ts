import { useEffect, useState } from 'react';

const TICK_MS = 250;

/**
 * Browsers slow page timers to once a minute when the tab stays hidden, which
 * is the normal case with the game in front. Worker timers aren't slowed, so
 * the ready sound still plays on time.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    try {
      const url = URL.createObjectURL(
        new Blob([`setInterval(() => postMessage(0), ${TICK_MS})`], { type: 'text/javascript' }),
      );
      const worker = new Worker(url);
      worker.onmessage = tick;
      return () => {
        worker.terminate();
        URL.revokeObjectURL(url);
      };
    } catch {
      const id = setInterval(tick, TICK_MS);
      return () => clearInterval(id);
    }
  }, []);
  return now;
}

let audio: AudioContext | null = null;

/** Browsers only allow sound after a click, so this runs from click handlers. */
export function unlockSound(): void {
  audio ??= new AudioContext();
  void audio.resume();
}

export const TONES = { ready: [660, 880], started: [880], problem: [440, 330] };

export function playTones(frequencies: number[]): void {
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime;
  frequencies.forEach((frequency, i) => {
    const at = start + i * 0.13;
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.16, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.24);
  });
}
