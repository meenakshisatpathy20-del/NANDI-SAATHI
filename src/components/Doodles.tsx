/** Hand-drawn doodles: sun, clouds, grass, hoof prints, and a friendly cow/buffalo face. */

export function DoodleBg() {
  const hooves = [
    [12, 30], [18, 36], [86, 55], [80, 61], [8, 78], [15, 84], [92, 18],
  ];
  return (
    <div className="doodle-bg" aria-hidden>
      <svg className="sun" viewBox="0 0 100 100">
        <g stroke="#161210" strokeWidth="2.5" strokeLinecap="round">
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <line key={i} x1={50 + Math.cos(a) * 30} y1={50 + Math.sin(a) * 30} x2={50 + Math.cos(a) * 44} y2={50 + Math.sin(a) * 44} />;
          })}
        </g>
        <circle cx="50" cy="50" r="22" fill="#FF8C69" stroke="#161210" strokeWidth="2.5" />
        <circle cx="43" cy="47" r="2.2" fill="#161210" />
        <circle cx="57" cy="47" r="2.2" fill="#161210" />
        <path d="M42 56 Q50 63 58 56" fill="none" stroke="#161210" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <svg className="cloud1" viewBox="0 0 120 60">
        <path d="M20 45 Q8 45 10 34 Q12 24 24 26 Q28 10 46 14 Q58 4 72 14 Q90 10 92 26 Q108 26 106 38 Q104 47 92 46 Z" fill="#fff" stroke="#161210" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <svg className="cloud2" viewBox="0 0 120 60">
        <path d="M20 45 Q8 45 10 34 Q12 24 24 26 Q28 10 46 14 Q58 4 72 14 Q90 10 92 26 Q108 26 106 38 Q104 47 92 46 Z" fill="#fff" stroke="#161210" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      {hooves.map(([x, y], i) => (
        <svg key={i} className="hoof" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${i * 37}deg)` }} viewBox="0 0 40 40">
          <path d="M10 8 Q4 20 9 32 Q14 36 17 30 Q18 18 15 8 Z M30 8 Q36 20 31 32 Q26 36 23 30 Q22 18 25 8 Z" fill="#7a4a2a" />
        </svg>
      ))}
      <svg className="grass" viewBox="0 0 400 80" preserveAspectRatio="none">
        <path d="M0 80 L0 50 Q20 40 30 55 Q40 30 55 52 Q70 38 85 55 Q100 34 115 52 Q130 40 145 56 Q160 32 175 52 Q190 42 205 55 Q220 30 235 52 Q250 40 265 55 Q280 34 295 52 Q310 42 325 56 Q340 32 355 52 Q370 40 385 55 Q395 45 400 50 L400 80 Z" fill="#7ed492" stroke="#161210" strokeWidth="2" />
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
  const colours = ['#FF8C69', '#FF8A1F', '#2FB36B', '#47B8F5', '#FF6FA5'];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 40 }).map((_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colours[i % 5], animationDelay: `${(i % 10) * 0.06}s`, transform: `rotate(${i * 23}deg)` }} />
      ))}
    </div>
  );
}
