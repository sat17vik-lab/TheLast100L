// SVG character portraits for dialogue & decision UIs, generated from NPC data
const OUTFIT_COL = { doctor: '#f2f2ee', nurse: '#3fa7a0', admin: '#5d4b7a', saree: '#c33a3a', elder: '#e8e2d2', child: '#3a7bd5', manager: '#4a5568', worker: '#ff7a1a', fire: '#b33a1e', police: '#b8a57a', suit: '#3a3d47' };
export function portrait(n, size = 96, mood = 'mid') {
  const sk = n.skin || '#a3714e', hr = n.hair || '#111', oc = OUTFIT_COL[n.outfit] || '#666';
  const bg = mood === 'critical' ? ['#4a1010', '#1a0606'] : mood === 'low' ? ['#4a2a10', '#1a0e06'] : mood === 'high' ? ['#103a4a', '#061a20'] : ['#1f2a3a', '#0a0f16'];
  const id = 'p' + n.id + size + mood;
  const brow = mood === 'critical' || mood === 'low' ? 'M38 41 L46 39 M58 39 L66 41' : 'M38 40 L46 39 M58 39 L66 40';
  const mouth = mood === 'high' ? 'M45 62 Q52 67 59 62' : mood === 'critical' ? 'M45 65 Q52 60 59 65' : 'M46 63 L58 63';
  return `<svg viewBox="0 0 104 104" width="${size}" height="${size}" class="portrait"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
  <rect width="104" height="104" fill="url(#${id})"/>
  <path d="M10 104 Q14 76 52 74 Q90 76 94 104Z" fill="${oc}"/>
  ${n.outfit === 'doctor' ? '<path d="M44 76 L52 90 L60 76" fill="#9fb7c9"/><path d="M40 80 Q38 96 48 98" stroke="#222" stroke-width="2" fill="none"/>' : ''}
  ${n.outfit === 'worker' ? '<rect x="30" y="84" width="44" height="4" fill="#e6e04a"/>' : ''}
  ${n.outfit === 'fire' ? '<rect x="16" y="88" width="72" height="5" fill="#e6e04a"/>' : ''}
  ${n.outfit === 'saree' ? '<path d="M60 76 L92 104 L78 104 L54 78Z" fill="#e8b24a"/>' : ''}
  <rect x="45" y="62" width="14" height="14" fill="${sk}"/>
  <ellipse cx="52" cy="48" rx="${n.child ? 17 : 18}" ry="22" fill="${sk}"/>
  ${n.turban ? `<path d="M32 42 Q30 18 52 16 Q74 18 72 42 Q52 34 32 42Z" fill="#1d2f6b"/>` : n.outfit === 'worker' ? `<path d="M30 38 Q32 16 52 16 Q72 16 74 38Z" fill="#ffd21a"/><rect x="28" y="36" width="48" height="4" rx="2" fill="#e6b80a"/>` : n.outfit === 'police' ? `<path d="M32 36 Q34 20 52 20 Q70 20 72 36Z" fill="#2a3550"/><rect x="40" y="34" width="30" height="4" fill="#111"/>` : `<path d="M33 46 Q30 22 52 22 Q76 22 71 46 Q66 32 52 32 Q38 32 33 46Z" fill="${hr}"/>${n.female ? `<path d="M33 44 Q28 64 36 70 L36 46Z M71 44 Q76 64 68 70 L68 46Z" fill="${hr}"/>` : ''}`}
  <path d="${brow}" stroke="${n.hair === '#d8d8d8' ? '#bbb' : '#1a120c'}" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="43" cy="46" r="2.4" fill="#120c08"/><circle cx="61" cy="46" r="2.4" fill="#120c08"/>
  ${n.glasses ? '<circle cx="43" cy="46" r="6" stroke="#111" stroke-width="1.6" fill="none"/><circle cx="61" cy="46" r="6" stroke="#111" stroke-width="1.6" fill="none"/><path d="M49 46 L55 46" stroke="#111" stroke-width="1.6"/>' : ''}
  <path d="M51 50 L49 57 L53 57" stroke="rgba(0,0,0,.25)" stroke-width="1.6" fill="none"/>
  ${n.beard ? `<path d="M35 52 Q36 74 52 74 Q68 74 69 52 Q64 66 52 66 Q40 66 35 52Z" fill="${hr === '#d8d8d8' ? '#ccc' : '#1a1410'}"/>` : ''}
  <path d="${mouth}" stroke="#5a2a22" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  </svg>`;
}
export function advisorPortrait(size = 96) {
  return `<svg viewBox="0 0 104 104" width="${size}" height="${size}" class="portrait"><rect width="104" height="104" fill="#04161e"/>
  <g stroke="#4fdcff" fill="rgba(79,220,255,.12)" stroke-width="1.2"><ellipse cx="52" cy="44" rx="17" ry="21"/><path d="M14 104 Q18 74 52 72 Q86 74 90 104Z"/><path d="M35 40 Q52 30 69 40 M40 56 Q52 62 64 56 M52 23 L52 65"/></g>
  <circle cx="44" cy="44" r="2" fill="#bff4ff"/><circle cx="60" cy="44" r="2" fill="#bff4ff"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="${22 + i * 7}" y="${90 - (i % 4) * 3}" width="3" height="${4 + (i % 4) * 3}" fill="#4fdcff" opacity=".7"/>`).join('')}</svg>`;
}
