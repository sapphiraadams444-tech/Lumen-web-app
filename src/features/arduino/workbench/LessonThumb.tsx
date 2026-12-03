/** Small drawings of each lesson's circuit for the lesson strip (drawn on the device, no images). */
type Art = 'board' | 'code' | 'led' | 'traffic' | 'quiz' | 'button' | 'knob' | 'light' | 'fade' | 'rgb' | 'piano' | 'temp' | 'sonar' | 'servo' | 'lcd' | 'toolbox' | 'plant';

const ART: Record<string, Art> = {
  w1l1: 'board',
  w1l2: 'code',
  w2l1: 'led',
  w2l2: 'traffic',
  w3l1: 'button',
  w3l2: 'knob',
  w3l3: 'light',
  w4l1: 'fade',
  w4l2: 'rgb',
  w4l3: 'piano',
  w5l1: 'temp',
  w5l2: 'sonar',
  w5l3: 'servo',
  w5l4: 'lcd',
  w6l1: 'toolbox',
  w6l2: 'plant',
};

const INK = '#22252b';
const BOARD = '#175e78';

function Led({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g>
      <line x1={x - 2} y1={y + 6} x2={x - 2} y2={y + 13} stroke="#9aa0a8" strokeWidth="1.2" />
      <line x1={x + 2} y1={y + 6} x2={x + 2} y2={y + 11} stroke="#9aa0a8" strokeWidth="1.2" />
      <path d={`M${x - 5} ${y + 6} V${y} a5 5 0 0 1 10 0 V${y + 6} Z`} fill={fill} stroke={INK} strokeWidth="1" />
    </g>
  );
}

export function LessonThumb({ lessonId, quiz }: { lessonId: string; quiz: boolean }) {
  const art: Art = quiz ? 'quiz' : (ART[lessonId] ?? 'board');
  return (
    <svg viewBox="0 0 64 40" className="h-full w-full" aria-hidden focusable="false">
      {art === 'board' && (
        <g>
          <rect x="10" y="7" width="44" height="28" rx="3" fill={BOARD} stroke={INK} />
          <rect x="6" y="11" width="9" height="8" fill="#c9ccd2" stroke={INK} strokeWidth="0.8" />
          <rect x="28" y="22" width="20" height="5" fill={INK} />
          <rect x="20" y="8" width="30" height="3" fill={INK} />
          <rect x="22" y="31" width="26" height="3" fill={INK} />
        </g>
      )}
      {art === 'code' && (
        <g>
          <rect x="8" y="6" width="48" height="30" rx="3" fill="#1d2027" />
          <rect x="13" y="12" width="18" height="3" rx="1" fill="#f2c12e" />
          <rect x="17" y="18" width="26" height="3" rx="1" fill="#7fc8f8" />
          <rect x="17" y="24" width="20" height="3" rx="1" fill="#9fe08a" />
          <rect x="13" y="30" width="8" height="3" rx="1" fill="#f2c12e" />
        </g>
      )}
      {art === 'led' && <Led x={32} y={14} fill="#ff3b30" />}
      {art === 'traffic' && (
        <g>
          <Led x={20} y={14} fill="#ff3b30" />
          <Led x={32} y={14} fill="#ffc400" />
          <Led x={44} y={14} fill="#2fd158" />
        </g>
      )}
      {art === 'quiz' && (
        <g>
          <rect x="14" y="6" width="36" height="30" rx="3" fill="#fff" stroke={INK} />
          <circle cx="21" cy="14" r="2.5" fill="#2fd158" />
          <rect x="26" y="13" width="18" height="2.5" rx="1" fill={INK} />
          <circle cx="21" cy="21" r="2.5" fill="none" stroke={INK} />
          <rect x="26" y="20" width="14" height="2.5" rx="1" fill={INK} />
          <circle cx="21" cy="28" r="2.5" fill="none" stroke={INK} />
          <rect x="26" y="27" width="16" height="2.5" rx="1" fill={INK} />
        </g>
      )}
      {art === 'button' && (
        <g>
          <rect x="22" y="14" width="20" height="18" rx="2" fill="#2b2c30" />
          <circle cx="32" cy="23" r="6" fill="#d9473f" stroke={INK} />
        </g>
      )}
      {art === 'knob' && (
        <g>
          <rect x="20" y="16" width="24" height="18" rx="2" fill="#2d68d8" />
          <circle cx="32" cy="18" r="9" fill="#efe8d8" stroke={INK} />
          <line x1="32" y1="18" x2="37" y2="12" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {art === 'light' && (
        <g>
          <circle cx="32" cy="18" r="9" fill="#e8a13a" stroke={INK} />
          <path d="M26 15 H38 M26 18 H38 M26 21 H38" stroke="#7a3b12" strokeWidth="1.5" />
          <line x1="29" y1="27" x2="29" y2="36" stroke="#9aa0a8" />
          <line x1="35" y1="27" x2="35" y2="36" stroke="#9aa0a8" />
        </g>
      )}
      {art === 'fade' && (
        <g>
          <Led x={18} y={14} fill="#ffd2cf" />
          <Led x={32} y={14} fill="#ff8a82" />
          <Led x={46} y={14} fill="#ff3b30" />
        </g>
      )}
      {art === 'rgb' && (
        <g>
          <circle cx="27" cy="18" r="8" fill="#ff3b30" opacity="0.8" />
          <circle cx="37" cy="18" r="8" fill="#2f7bff" opacity="0.8" />
          <circle cx="32" cy="25" r="8" fill="#2fd158" opacity="0.8" />
        </g>
      )}
      {art === 'piano' && (
        <g>
          {[14, 26, 38].map((x) => (
            <rect key={x} x={x} y="10" width="11" height="24" rx="1.5" fill="#fff" stroke={INK} />
          ))}
          <rect x="23" y="10" width="5" height="14" fill={INK} />
          <rect x="35" y="10" width="5" height="14" fill={INK} />
        </g>
      )}
      {art === 'temp' && (
        <g>
          <path d="M24 26 a8 8 0 0 1 16 0 Z" fill={INK} />
          <rect x="24" y="16" width="16" height="10" fill={INK} />
          <line x1="28" y1="26" x2="28" y2="36" stroke="#9aa0a8" />
          <line x1="32" y1="26" x2="32" y2="36" stroke="#9aa0a8" />
          <line x1="36" y1="26" x2="36" y2="36" stroke="#9aa0a8" />
        </g>
      )}
      {art === 'sonar' && (
        <g>
          <rect x="8" y="12" width="30" height="16" rx="2" fill="#1d5fae" />
          <circle cx="16" cy="20" r="5.5" fill="#c9ccd2" stroke={INK} />
          <circle cx="30" cy="20" r="5.5" fill="#c9ccd2" stroke={INK} />
          <path d="M42 14 q4 6 0 12 M47 11 q6 9 0 18" fill="none" stroke="#e07a4f" strokeWidth="2" />
        </g>
      )}
      {art === 'servo' && (
        <g>
          <rect x="18" y="16" width="24" height="18" rx="2" fill="#2b5fd9" />
          <circle cx="36" cy="16" r="4" fill="#f2f2ee" stroke={INK} />
          <rect x="34" y="7" width="20" height="5" rx="2.5" fill="#f2f2ee" stroke={INK} transform="rotate(25 36 16)" />
        </g>
      )}
      {art === 'lcd' && (
        <g>
          <rect x="6" y="9" width="52" height="24" rx="2" fill="#2f7d3b" />
          <rect x="11" y="13" width="42" height="16" fill="#9fd46c" stroke={INK} />
          <rect x="14" y="16" width="22" height="3" fill="#14320a" />
          <rect x="14" y="23" width="14" height="3" fill="#14320a" />
        </g>
      )}
      {art === 'toolbox' && (
        <g>
          <rect x="12" y="15" width="40" height="19" rx="2" fill="#e07a4f" stroke={INK} />
          <path d="M25 15 v-4 h14 v4" fill="none" stroke={INK} strokeWidth="2" />
          <rect x="12" y="21" width="40" height="3" fill={INK} opacity="0.3" />
        </g>
      )}
      {art === 'plant' && (
        <g>
          <path d="M22 26 h20 l-3 10 h-14 Z" fill="#c2683f" stroke={INK} />
          <path d="M32 26 V14 M32 18 q-8 -2 -9 -8 q8 0 9 8 M32 16 q7 -3 9 -9 q-8 1 -9 9" fill="#3aa655" stroke="#256b38" />
        </g>
      )}
    </svg>
  );
}
