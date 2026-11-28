/** Folk-art doodles (Madhubani sun, Warli people and cows, rangoli dots) and a friendly cow/buffalo face. */

export function DoodleBg() {
  // Warli-style motifs (people, cows, dotted circles) scattered like a painted mud wall.
  const motifs: [number, number, 'man' | 'cow' | 'dots'][] = [
    [6, 28, 'man'], [88, 36, 'cow'], [4, 62, 'cow'], [90, 70, 'man'], [12, 88, 'dots'], [84, 14, 'dots'], [48, 94, 'man'],
  ];
  return (
    <div className="doodle-bg" aria-hidden>
      <svg className="sun" viewBox="0 0 100 100">
        <g stroke="#161210" strokeWidth="2.5" strokeLinejoin="round">
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            const p = (r: number, da = 0) => `${50 + Math.cos(a + da) * r},${50 + Math.sin(a + da) * r}`;
            return <polygon key={i} points={`${p(28, -0.16)} ${p(46)} ${p(28, 0.16)}`} fill={i % 2 ? '#ff4f9a' : '#0fa9a0'} />;
          })}
        </g>
        <circle cx="50" cy="50" r="24" fill="#f2613f" stroke="#161210" strokeWidth="2.5" />
        <circle cx="50" cy="50" r="19" fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="2 3" />
        <circle cx="43" cy="47" r="2.4" fill="#161210" />
        <circle cx="57" cy="47" r="2.4" fill="#161210" />
        <path d="M42 56 Q50 63 58 56" fill="none" stroke="#161210" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <svg className="cloud1" viewBox="0 0 120 60">
        <path d="M20 45 Q8 45 10 34 Q12 24 24 26 Q28 10 46 14 Q58 4 72 14 Q90 10 92 26 Q108 26 106 38 Q104 47 92 46 Z" fill="#fff" stroke="#161210" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M30 36 q8 -8 16 0 q8 8 16 0 q8 -8 16 0" fill="none" stroke="#7c8cff" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <svg className="cloud2" viewBox="0 0 120 60">
        <path d="M20 45 Q8 45 10 34 Q12 24 24 26 Q28 10 46 14 Q58 4 72 14 Q90 10 92 26 Q108 26 106 38 Q104 47 92 46 Z" fill="#fff" stroke="#161210" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M30 36 q8 -8 16 0 q8 8 16 0 q8 -8 16 0" fill="none" stroke="#ff4f9a" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {motifs.map(([x, y, kind], i) =>
        kind === 'dots' ? (
          <svg key={i} className="dots" style={{ left: `${x}%`, top: `${y}%` }} viewBox="0 0 60 60">
            {[8, 16, 24].map((r, k) => Array.from({ length: 6 + k * 6 }).map((_, j) => {
              const a = (j / (6 + k * 6)) * Math.PI * 2;
              return <circle key={`${k}-${j}`} cx={30 + Math.cos(a) * r} cy={30 + Math.sin(a) * r} r="1.8" fill={['#f2613f', '#0fa9a0', '#3b3fb6'][k]} />;
            }))}
          </svg>
        ) : kind === 'man' ? (
          <svg key={i} className="warli" style={{ left: `${x}%`, top: `${y}%` }} viewBox="0 0 40 60">
            <g fill="#d9532f" stroke="#d9532f" strokeWidth="2.4" strokeLinecap="round">
              <circle cx="20" cy="8" r="5" />
              <polygon points="11,16 29,16 20,30" />
              <polygon points="20,30 11,44 29,44" />
              <line x1="11" y1="17" x2="3" y2="28" /><line x1="29" y1="17" x2="37" y2="10" />
              <line x1="14" y1="44" x2="10" y2="56" /><line x1="26" y1="44" x2="30" y2="56" />
            </g>
          </svg>
        ) : (
          <svg key={i} className="warli" style={{ left: `${x}%`, top: `${y}%`, width: 80 }} viewBox="0 0 70 44">
            <g fill="none" stroke="#d9532f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="14,12 50,12 32,26" fill="#d9532f" />
              <polygon points="14,12 50,12 32,2" fill="#d9532f" opacity=".7" />
              <line x1="18" y1="16" x2="14" y2="40" /><line x1="24" y1="18" x2="22" y2="40" />
              <line x1="42" y1="18" x2="44" y2="40" /><line x1="47" y1="15" x2="52" y2="40" />
              <path d="M50 10 L60 6 L64 12 L58 16 Z" fill="#d9532f" />
              <path d="M60 6 L58 0 M62 7 L66 2" /><path d="M14 12 Q6 20 8 30" />
            </g>
          </svg>
        ),
      )}
      <svg className="grass" viewBox="0 0 400 80" preserveAspectRatio="none">
        <path d="M0 80 L0 50 Q20 40 30 55 Q40 30 55 52 Q70 38 85 55 Q100 34 115 52 Q130 40 145 56 Q160 32 175 52 Q190 42 205 55 Q220 30 235 52 Q250 40 265 55 Q280 34 295 52 Q310 42 325 56 Q340 32 355 52 Q370 40 385 55 Q395 45 400 50 L400 80 Z" fill="#23b574" stroke="#161210" strokeWidth="2" />
        {Array.from({ length: 26 }).map((_, i) => <circle key={i} cx={8 + i * 15.5} cy={68} r="2.2" fill="#fff" />)}
      </svg>
    </div>
  );
}

export function CowFace({ colour = '#f4efe6', species = 'cow', size = 90, mood = 'happy' }: { colour?: string; species?: 'cow' | 'buffalo'; size?: number; mood?: 'happy' | 'sick' }) {
  const buff = species === 'buffalo';
  const coat = buff ? '#3b3330' : colour;
  const muzzle = buff ? '#5a504b' : '#FF8FB1';
  return (
    <svg width={size} height={size} viewBox="0 0 128 128" role="img" aria-label={buff ? 'buffalo' : 'cow'}>
      {buff ? (
        <>
          <path d="M34 42 C 10 40, 6 22, 22 14 C 20 28, 30 34, 44 36 Z" fill="#4b433e" stroke="#161210" strokeWidth="4" strokeLinejoin="round" />
          <path d="M94 42 C 118 40, 122 22, 106 14 C 108 28, 98 34, 84 36 Z" fill="#4b433e" stroke="#161210" strokeWidth="4" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d="M40 38 C 34 26, 34 16, 40 12 C 42 24, 46 30, 50 34 Z" fill="#fff4dc" stroke="#161210" strokeWidth="4" strokeLinejoin="round" />
          <path d="M88 38 C 94 26, 94 16, 88 12 C 86 24, 82 30, 78 34 Z" fill="#fff4dc" stroke="#161210" strokeWidth="4" strokeLinejoin="round" />
        </>
      )}
      <ellipse cx="24" cy="58" rx="15" ry="8" fill={coat} stroke="#161210" strokeWidth="4" transform="rotate(-20 24 58)" />
      <ellipse cx="104" cy="58" rx="15" ry="8" fill={coat} stroke="#161210" strokeWidth="4" transform="rotate(20 104 58)" />
      <path d="M38 40 Q64 28 90 40 Q98 70 88 92 Q64 110 40 92 Q30 70 38 40 Z" fill={coat} stroke="#161210" strokeWidth="4" />
      {!buff && <path d="M44 44 Q52 40 56 50 Q50 58 44 52 Z" fill="#fff" opacity=".85" />}
      <ellipse cx="64" cy="92" rx="24" ry="15" fill={muzzle} stroke="#161210" strokeWidth="4" />
      <circle cx="55" cy="92" r="3.5" fill="#161210" />
      <circle cx="73" cy="92" r="3.5" fill="#161210" />
      {mood === 'happy' ? (
        <>
          <circle cx="51" cy="62" r="5" fill="#161210" />
          <circle cx="77" cy="62" r="5" fill="#161210" />
          <circle cx="53" cy="60" r="1.6" fill="#fff" />
          <circle cx="79" cy="60" r="1.6" fill="#fff" />
          <circle cx="43" cy="74" r="5" fill="#FF8FB1" opacity=".6" />
          <circle cx="85" cy="74" r="5" fill="#FF8FB1" opacity=".6" />
        </>
      ) : (
        <>
          <path d="M45 62 L57 62" stroke="#161210" strokeWidth="4" strokeLinecap="round" />
          <path d="M71 62 L83 62" stroke="#161210" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function Confetti() {
  const colours = ['#f2613f', '#0fa9a0', '#23b574', '#7c8cff', '#ff4f9a'];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 40 }).map((_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colours[i % 5], animationDelay: `${(i % 10) * 0.06}s`, transform: `rotate(${i * 23}deg)` }} />
      ))}
    </div>
  );
}
