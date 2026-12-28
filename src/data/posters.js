// 档案收藏卡 / 图鉴缩略图的 SVG 海报（纯函数，不依赖 DOM）。
// 新增观测对象时在 POSTERS 中补一条绘制函数；未命中时返回通用探测器图案。
const VIEW_BOX = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"';
const STARS =
  '<circle cx="34" cy="28" r="1.2" fill="#e0f2fe" opacity="0.7"/>' +
  '<circle cx="268" cy="34" r="1.3" fill="#a5f3fc" opacity="0.75"/>' +
  '<circle cx="295" cy="140" r="1" fill="#fff" opacity="0.6"/>' +
  '<circle cx="48" cy="162" r="1.1" fill="#fde68a" opacity="0.5"/>';

function poster(background, body, withStars = true) {
  return `<svg ${VIEW_BOX}><rect width="320" height="200" fill="${background}"/>${withStars ? STARS : ''}${body}</svg>`;
}

const SOLGATE_BODY =
  '<circle cx="160" cy="100" r="54" stroke="#2dd4bf" stroke-width="4" fill="rgba(45,212,191,0.14)"/>' +
  '<circle cx="160" cy="100" r="16" fill="#5eead4"/>';

const SPIRAL_BODY =
  '<g transform="translate(160,100) rotate(-20)">' +
  '<ellipse rx="110" ry="34" fill="rgba(167,139,250,0.35)"/>' +
  '<ellipse rx="78" ry="22" fill="none" stroke="#c4b5fd" stroke-width="4" stroke-dasharray="18 8"/>' +
  '<ellipse rx="20" ry="9" fill="#fffbeb"/></g>';

const IRREGULAR_BODY =
  '<ellipse cx="155" cy="102" rx="74" ry="38" fill="rgba(244,114,182,0.45)"/>' +
  '<circle cx="185" cy="88" r="18" fill="rgba(56,189,248,0.55)"/>' +
  '<circle cx="155" cy="102" r="8" fill="#fff"/>';

const POSTERS = {
  mercury: () =>
    poster(
      '#06070d',
      '<circle cx="160" cy="100" r="60" fill="#78716c"/><circle cx="138" cy="84" r="12" fill="#57534e"/><circle cx="176" cy="114" r="16" fill="#44403c"/>'
    ),
  venus: () =>
    poster(
      '#07080f',
      '<circle cx="160" cy="100" r="62" fill="#ca8a04"/><path d="M104 82 Q160 66 218 86" stroke="#fef9c3" stroke-width="6" fill="none" opacity="0.45"/><path d="M102 114 Q160 130 218 108" stroke="#a16207" stroke-width="6" fill="none" opacity="0.4"/>'
    ),
  earth: () =>
    poster(
      '#02050c',
      '<line x1="120" y1="0" x2="215" y2="200" stroke="rgba(251,191,36,0.18)" stroke-width="26"/><circle cx="168" cy="102" r="14" fill="rgba(56,189,248,0.2)"/><circle cx="168" cy="102" r="4.5" fill="#38bdf8"/><circle cx="168" cy="102" r="2" fill="#e0f2fe"/>'
    ),
  mars: () =>
    poster(
      '#3b1106',
      '<circle cx="160" cy="112" r="36" fill="rgba(56,189,248,0.35)"/><circle cx="160" cy="112" r="8" fill="#f0f9ff"/><path d="M0 142 Q75 118 150 138 T320 130 L320 200 L0 200 Z" fill="#1f0904"/>',
      false
    ),
  ceres: () =>
    poster(
      '#050810',
      '<circle cx="160" cy="100" r="58" fill="#64748b"/><circle cx="144" cy="92" r="14" fill="#475569"/><circle cx="144" cy="92" r="4.5" fill="#f8fafc"/>'
    ),
  jupiter: () =>
    poster(
      '#050812',
      '<circle cx="160" cy="100" r="64" fill="#c2410c"/><rect x="100" y="68" width="120" height="12" fill="#9a3412" opacity="0.7"/><rect x="98" y="92" width="124" height="10" fill="#ffedd5" opacity="0.5"/><ellipse cx="136" cy="120" rx="18" ry="9" fill="#b91c1c"/>'
    ),
  saturn: () =>
    poster(
      '#050811',
      '<g transform="rotate(-18 160 100)"><ellipse cx="160" cy="100" rx="126" ry="28" stroke="rgba(253,230,138,0.45)" stroke-width="14" fill="none"/><ellipse cx="160" cy="100" rx="96" ry="20" stroke="rgba(254,249,195,0.65)" stroke-width="5" fill="none"/></g><circle cx="160" cy="100" r="46" fill="#d97706"/>'
    ),
  uranus: () =>
    poster(
      '#040914',
      '<ellipse cx="160" cy="100" rx="22" ry="84" stroke="rgba(165,243,252,0.4)" stroke-width="2.5" fill="none" transform="rotate(14 160 100)"/><circle cx="160" cy="100" r="56" fill="#67e8f9"/>'
    ),
  neptune: () =>
    poster(
      '#040814',
      '<circle cx="160" cy="100" r="64" fill="#2563eb"/><ellipse cx="145" cy="96" rx="18" ry="10" fill="#1e3a8a"/>'
    ),
  pluto: () =>
    poster(
      '#060913',
      '<circle cx="160" cy="100" r="62" fill="#9c8067"/><path d="M150 92 C140 76 122 88 134 108 L156 130 L182 108 C194 88 176 74 162 90 Z" fill="#f7efe2" opacity="0.85"/>'
    ),
  voyager: () =>
    poster(
      '#060512',
      '<line x1="160" y1="92" x2="236" y2="140" stroke="#cbd5e1" stroke-width="3"/><line x1="160" y1="92" x2="92" y2="52" stroke="#94a3b8" stroke-width="2"/><path d="M116 104 A52 52 0 0 1 212 82 L160 100 Z" fill="#e2e8f0" opacity="0.9"/><circle cx="160" cy="100" r="30" fill="#f59e0b" stroke="#fde68a" stroke-width="3"/><circle cx="160" cy="100" r="11" fill="none" stroke="#92400e" stroke-width="2"/>'
    ),
  newhorizons: () =>
    poster(
      '#03101c',
      '<path d="M160 44 L204 132 L160 116 L116 132 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.5"/><circle cx="160" cy="94" r="14" fill="#f59e0b"/><path d="M138 148 L182 148 M146 162 L174 162" stroke="rgba(125,211,252,0.7)" stroke-width="4" stroke-linecap="round"/>'
    ),
  cassini: () =>
    poster(
      '#0a0810',
      '<g transform="rotate(-16 160 100)"><ellipse cx="160" cy="100" rx="112" ry="26" stroke="rgba(252,211,77,0.55)" stroke-width="8" fill="none"/></g><circle cx="160" cy="100" r="42" fill="#d97706"/><path d="M124 78 Q160 62 196 82" stroke="#fef3c7" stroke-width="5" fill="none" opacity="0.6"/><circle cx="160" cy="100" r="10" fill="#fde68a" opacity="0.7"/>'
    ),
  opportunity: () =>
    poster(
      '#180704',
      '<rect x="92" y="86" width="62" height="34" rx="4" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><rect x="166" y="86" width="62" height="34" rx="4" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><rect x="150" y="76" width="20" height="52" rx="4" fill="#e2e8f0"/><circle cx="160" cy="66" r="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/><circle cx="118" cy="130" r="12" fill="#475569" stroke="#cbd5e1" stroke-width="3"/><circle cx="202" cy="130" r="12" fill="#475569" stroke="#cbd5e1" stroke-width="3"/>'
    ),
  m31: () => poster('#03050d', SPIRAL_BODY),
  m33: () =>
    poster(
      '#04061a',
      '<g transform="translate(160,100) rotate(24)"><ellipse rx="106" ry="30" fill="rgba(129,140,248,0.32)"/><ellipse rx="72" ry="20" fill="none" stroke="#a5b4fc" stroke-width="4" stroke-dasharray="14 8"/><ellipse rx="34" ry="10" fill="none" stroke="#818cf8" stroke-width="3"/><circle r="14" fill="#eef2ff"/></g>'
    ),
  m51: () =>
    poster(
      '#150516',
      '<g transform="translate(140,102) rotate(-28)"><ellipse rx="92" ry="30" fill="rgba(244,114,182,0.38)"/><ellipse rx="60" ry="18" fill="none" stroke="#f9a8d4" stroke-width="4" stroke-dasharray="16 8"/><circle r="14" fill="#fdf2f8"/></g><circle cx="246" cy="72" r="22" fill="rgba(253,164,175,0.75)"/>'
    ),
  m31_core: () =>
    poster(
      '#080417',
      '<circle cx="145" cy="100" r="24" fill="#c084fc" opacity="0.6"/><circle cx="178" cy="100" r="18" fill="#38bdf8" opacity="0.65"/><circle cx="160" cy="100" r="64" stroke="rgba(192,132,252,0.5)" stroke-width="2" fill="none"/>'
    ),
  m31_alpha: () =>
    poster(
      '#04081a',
      '<circle cx="160" cy="100" r="46" fill="#38bdf8"/><circle cx="160" cy="100" r="68" fill="rgba(56,189,248,0.22)"/><rect x="210" y="94" width="22" height="12" fill="#e0f2fe"/>'
    ),
  m31_halo: () =>
    poster(
      '#050514',
      '<circle cx="160" cy="100" r="58" fill="#1e1b4b" stroke="#818cf8" stroke-width="3" stroke-dasharray="10 6"/><circle cx="160" cy="100" r="14" fill="#6366f1"/>'
    ),
  m31_solgate: () => poster('#030d16', SOLGATE_BODY),
  m51_solgate: () =>
    poster(
      '#150512',
      '<circle cx="160" cy="100" r="54" stroke="#f472b6" stroke-width="4" fill="rgba(244,114,182,0.14)"/><circle cx="160" cy="100" r="70" stroke="rgba(192,132,252,0.5)" stroke-width="2" stroke-dasharray="10 8" fill="none"/><circle cx="160" cy="100" r="16" fill="#fbcfe8"/>'
    ),
  m51_bridge: () =>
    poster(
      '#140413',
      '<path d="M55 120 Q160 65 265 105" stroke="#f472b6" stroke-width="10" fill="none" opacity="0.55"/><circle cx="95" cy="108" r="24" fill="#e879f9" opacity="0.65"/><circle cx="225" cy="96" r="18" fill="#fb7185" opacity="0.75"/>'
    ),
  m51_arm: () =>
    poster(
      '#120518',
      '<g transform="translate(160,100)"><circle r="68" stroke="#e879f9" stroke-width="4" stroke-dasharray="24 12" fill="none" opacity="0.65"/><circle r="40" stroke="#f472b6" stroke-width="5" stroke-dasharray="14 8" fill="none"/><circle r="14" fill="#fdf4ff"/></g>'
    ),
  m51_ngc: () =>
    poster(
      '#17060f',
      '<circle cx="160" cy="100" r="46" fill="#fb7185" opacity="0.55"/><circle cx="160" cy="100" r="20" fill="#ffe4e6"/>'
    ),
  lmc: () => poster('#040610', IRREGULAR_BODY),
  smc: () =>
    poster(
      '#030714',
      '<ellipse cx="166" cy="96" rx="58" ry="30" fill="rgba(56,189,248,0.4)"/><circle cx="128" cy="112" r="14" fill="rgba(125,211,252,0.75)"/><circle cx="204" cy="80" r="10" fill="rgba(224,242,254,0.85)"/><circle cx="166" cy="98" r="5" fill="#fff"/>'
    ),
  m104: () =>
    poster(
      '#03050c',
      '<g transform="translate(160,100) rotate(-6)"><ellipse rx="110" ry="36" fill="rgba(252,211,77,0.3)"/><ellipse rx="112" ry="10" fill="#f8fafc" opacity="0.85"/><ellipse rx="114" ry="4" fill="#1e1b18"/><ellipse rx="30" ry="18" fill="#fef3c7"/></g>'
    ),
};

const DEFAULT_POSTER = () =>
  poster(
    '#050814',
    '<polygon points="160,52 198,108 160,124 122,108" fill="#cbd5e1" stroke="#38bdf8" stroke-width="2"/><circle cx="160" cy="88" r="16" fill="#f59e0b"/>'
  );

export function buildPosterSVG(id) {
  const make = POSTERS[id] || DEFAULT_POSTER;
  return make();
}
