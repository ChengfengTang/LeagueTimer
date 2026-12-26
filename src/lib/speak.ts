import type { Language } from './commands';

const RATE = 1.1;

// Voices load in the background the first time a page asks for them.
globalThis.speechSynthesis?.getVoices();

/** Voices on this computer come first, because online ones need a connection to their maker. */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  language: Language,
): SpeechSynthesisVoice | undefined {
  const [locale, prefix] = language === 'zh' ? ['zh-CN', 'zh'] : ['en-US', 'en'];
  const score = (voice: SpeechSynthesisVoice) =>
    (voice.localService ? 4 : 0) + (voice.lang.replace('_', '-') === locale ? 2 : 0) + (voice.default ? 1 : 0);
  return voices
    .filter((voice) => voice.lang.toLowerCase().startsWith(prefix))
    .sort((a, b) => score(b) - score(a))[0];
}

/** Says something out loud and reports whether that worked. */
export function speak(text: string, language: Language): Promise<boolean> {
  const synthesis = globalThis.speechSynthesis;
  const voice = synthesis && pickVoice(synthesis.getVoices(), language);
  if (!voice) return Promise.resolve(false);
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = RATE;
    utterance.onend = () => resolve(true);
    utterance.onerror = () => resolve(false);
    synthesis.speak(utterance);
  });
}
