import { useEffect, useRef, useState } from 'react';
import type { Language } from './commands';

/* The parts of the Web Speech API that TypeScript has no types for yet. */
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
interface PackOptions {
  langs: string[];
  processLocally: true;
}
interface RecognitionClass {
  new (): Recognition;
  available(options: PackOptions): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  install(options: PackOptions): Promise<boolean>;
}

export const LOCALES: Record<Language, string> = { en: 'en-US', zh: 'zh-CN' };

export type ListenStatus =
  | 'off'
  | 'unsupported'
  | 'downloading'
  | 'download-slow'
  | 'download-failed'
  | 'starting'
  | 'listening'
  | 'blocked'
  | 'no-microphone';

const SLOW_DOWNLOAD_MS = 120_000;
const DOWNLOAD_CHECK_MS = 3000;
/** Short words often get partial results but never a final one. */
export const QUIET_MS = 1000;
const RESTART_MS = 300;
const MICROPHONE_RETRY_MS = 5000;

function recognitionClass(): RecognitionClass | null {
  const found = (globalThis as { SpeechRecognition?: Partial<RecognitionClass> }).SpeechRecognition;
  return found?.available && found.install ? (found as RecognitionClass) : null;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Listens on this computer in one language, or not at all when it's null. Each
 * finished phrase arrives as every version of its text, last one final, with the
 * time it began. Speech is never sent to a server: without on-device support the
 * status is `unsupported`.
 */
export function useListener(
  language: Language | null,
  onPhrase: (versions: string[], startedAt: number) => void,
): { status: ListenStatus; retry: () => void } {
  const [status, setStatus] = useState<ListenStatus>('off');
  const [attempt, setAttempt] = useState(0);
  const handler = useRef(onPhrase);
  useEffect(() => {
    handler.current = onPhrase;
  }, [onPhrase]);

  useEffect(() => {
    if (!language) return;
    const Recognition = recognitionClass();
    const pack: PackOptions = { langs: [LOCALES[language]], processLocally: true };
    let stopped = false;
    let recognition: Recognition | null = null;
    const report = (next: ListenStatus) => {
      if (!stopped) setStatus(next);
    };

    /** Browsers only start a download within a few seconds of a click. */
    const download = async (Class: RecognitionClass): Promise<boolean> => {
      report('downloading');
      const startedAt = Date.now();
      let finished: boolean | null = null;
      Class.install(pack).then(
        (ok) => (finished = ok),
        () => (finished = false),
      );
      // Chrome can finish a download without ever settling the promise.
      while (!stopped) {
        await wait(finished === null ? DOWNLOAD_CHECK_MS : 0);
        if (finished !== null) return finished;
        if ((await Class.available(pack)) === 'available') return true;
        if (Date.now() - startedAt > SLOW_DOWNLOAD_MS) report('download-slow');
      }
      return false;
    };

    const listen = (Class: RecognitionClass) => {
      let versions: string[] = [];
      let startedAt = 0;
      let quiet = 0;
      const finish = () => {
        clearTimeout(quiet);
        if (versions.length > 0 && !stopped) handler.current(versions, startedAt);
        versions = [];
      };
      let retryMs = RESTART_MS;
      let gaveUp = false;
      recognition = new Class();
      recognition.lang = LOCALES[language];
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.processLocally = true;
      recognition.onstart = () => report('listening');
      recognition.onresult = ({ results, resultIndex }) => {
        for (let i = resultIndex; i < results.length; i++) {
          const result = results[i]!;
          if (versions.length === 0) startedAt = Date.now();
          versions.push(result[0]!.transcript);
          clearTimeout(quiet);
          if (result.isFinal) finish();
          else quiet = window.setTimeout(finish, QUIET_MS);
        }
      };
      recognition.onerror = ({ error }) => {
        if (error === 'not-allowed') {
          gaveUp = true;
          report('blocked');
        } else if (error === 'service-not-allowed' || error === 'language-not-supported') {
          // The language pack is gone. Trying again checks for it and downloads it.
          gaveUp = true;
          report('download-failed');
        } else if (error === 'audio-capture') {
          retryMs = MICROPHONE_RETRY_MS;
          report('no-microphone');
        }
      };
      // Browsers end a session after a long silence or a microphone change.
      recognition.onend = () => {
        if (!stopped && !gaveUp) setTimeout(() => !stopped && listen(Class), retryMs);
      };
      recognition.start();
    };

    const begin = async () => {
      if (!Recognition) return report('unsupported');
      report('starting');
      const availability = await Recognition.available(pack);
      if (availability === 'unavailable') return report('unsupported');
      if (availability !== 'available' && !(await download(Recognition))) {
        return report('download-failed');
      }
      if (stopped) return;
      report('starting');
      listen(Recognition);
    };
    begin().catch(() => report('unsupported'));

    return () => {
      stopped = true;
      recognition?.abort();
      setStatus('off');
    };
  }, [language, attempt]);

  return { status, retry: () => setAttempt((n) => n + 1) };
}
