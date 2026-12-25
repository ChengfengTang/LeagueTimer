import type { ListenStatus } from '../lib/listen';

const LABELS: Record<ListenStatus, string | null> = {
  off: null,
  starting: 'Starting to listen',
  downloading: 'Downloading speech recognition',
  'download-slow': 'Downloading speech recognition',
  listening: 'Listening',
  unsupported: 'Not listening',
  'download-failed': 'Not listening',
  blocked: 'Not listening',
  'no-microphone': 'Not listening',
};

export function MicIcon({ status }: { status: ListenStatus }) {
  const label = LABELS[status];
  const muted = label === 'Not listening';
  return (
    <svg
      className="mic"
      data-status={muted ? 'problem' : status}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      role={label ? 'img' : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
    >
      <rect x="5.5" y="1" width="5" height="8.5" rx="2.5" fill="currentColor" />
      <path
        d="M3 7.5a5 5 0 0 0 10 0M8 12.5V15M5.5 15h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {muted && <path d="M2 2l12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}
