import type { Language } from '../lib/commands';
import type { ListenStatus } from '../lib/listen';
import type { VoiceSettings } from '../lib/voice';
import { Choices } from './Choices';

interface Props {
  settings: VoiceSettings;
  status: ListenStatus;
  /** The last phrase the app heard and what it did about it. */
  heard: { text: string; result: string } | null;
  onChange: (settings: VoiceSettings) => void;
  onRetry: () => void;
}

const DOWNLOAD_SIZES: Record<Language, string> = { en: '230 MB', zh: '120 MB' };

const PROBLEMS: Partial<Record<ListenStatus, string>> = {
  unsupported:
    'This browser can’t recognize speech on your computer. Open LeagueTimer in Chrome or Edge 139, or Firefox 160, or later.',
  'download-failed': 'The download didn’t finish. Check your connection, then try again.',
  'download-slow': 'Still downloading. If it never finishes, restart your browser and try again.',
  blocked:
    'LeagueTimer isn’t allowed to use your microphone. Allow it from the icon beside the address, then try again.',
  'no-microphone': 'No microphone found. Plug one in or choose one in your browser’s settings.',
};
const RETRYABLE: ListenStatus[] = ['download-failed', 'blocked'];

export function VoicePanel({ settings, status, heard, onChange, onRetry }: Props) {
  const { listen, speak } = settings;
  const problem = PROBLEMS[status];
  // Alerts follow the language you talk in, unless they're beeps.
  const listenFor = (language: Language | null) =>
    onChange({ listen: language, speak: speak && (language ?? speak) });

  return (
    <section className="overlay-panel voice-panel" aria-label="Voice settings">
      <div className="overlay-options">
        <Choices
          title="Listen"
          choices={[
            { label: 'Off', on: listen === null, onClick: () => listenFor(null) },
            { label: 'English', on: listen === 'en', onClick: () => listenFor('en') },
            { label: '中文', lang: 'zh', on: listen === 'zh', onClick: () => listenFor('zh') },
          ]}
        />
        <Choices
          title="Alerts"
          choices={[
            { label: 'Beep', on: speak === null, onClick: () => onChange({ listen, speak: null }) },
            { label: 'English', on: speak === 'en', onClick: () => onChange({ listen, speak: 'en' }) },
            {
              label: '中文',
              lang: 'zh',
              on: speak === 'zh',
              onClick: () => onChange({ listen, speak: 'zh' }),
            },
          ]}
        />
        <div className="voice-status" role="status">
          {problem && <p className="warning">{problem}</p>}
          {RETRYABLE.includes(status) && (
            <button type="button" className="solid" onClick={onRetry}>
              Try again
            </button>
          )}
          {status === 'downloading' && listen && (
            <p className="hint">
              Downloading speech recognition, about {DOWNLOAD_SIZES[listen]}. This only happens once.
            </p>
          )}
          {status === 'starting' && (
            <p className="hint">Allow the microphone if your browser asks.</p>
          )}
          {status === 'listening' && (
            <p className="hint">
              {heard ? (
                <>
                  Heard “{heard.text}”. <strong>{heard.result}</strong>
                </>
              ) : (
                'Listening. Try one of the examples.'
              )}
            </p>
          )}
        </div>
        {listen === 'zh' ? (
          <p className="hint">
            Say who, then what: <q lang="zh">中单闪现</q>, <q lang="zh">阿狸大招</q>,{' '}
            <q lang="zh">下路治疗</q>. Say <q lang="zh">撤销</q> to take back the last one.
          </p>
        ) : (
          <p className="hint">
            Say who, then what: “mid flash”, “Ahri ultimate”, “bottom heal”. For Q, W and E, the
            ability’s name works better than the letter: “Akali shroud”. Say “undo that” to take
            back the last one.
          </p>
        )}
        {listen === null && (
          <p className="hint">
            Your voice stays on your computer. The first time, your browser downloads speech
            recognition: about {DOWNLOAD_SIZES.en} for English or {DOWNLOAD_SIZES.zh} for Chinese.
          </p>
        )}
      </div>
    </section>
  );
}
