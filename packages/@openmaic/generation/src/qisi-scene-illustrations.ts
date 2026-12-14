/**
 * Rich, multi-layered K12 Classroom Scene Illustrations (Zero-latency offline SVG artwork).
 *
 * Used both as first-class storybook/editorial visuals in the Award-Winning K12 Slide
 * Compiler (`k12-award-slide-compiler.ts`) AND as an instant zero-broken-image fallback
 * whenever Seedream 5.0 AI image generation is unconfigured or times out.
 *
 * All artwork is 100% text-free, cleanly composed with soft lighting and warm/academic
 * palettes so it pairs seamlessly with native editable PPTX text on top/beside it.
 */

export type SceneIllustrationId =
  | 'train_plateau'
  | 'boating_lake'
  | 'storybook_garden'
  | 'science_lab'
  | 'ink_landscape'
  | 'geometry_cosmos'
  | 'history_scroll'
  | 'earth_explore'
  | 'blackboard_chalk'
  | 'campus_reading';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const SCENE_SVGS: Record<SceneIllustrationId, string> = {
  train_plateau: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#DDF1FF"/><stop offset="65%" stop-color="#FFF4DE"/><stop offset="100%" stop-color="#FDE9C9"/></linearGradient>
    <linearGradient id="mtn1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6B93B8"/><stop offset="100%" stop-color="#456B8E"/></linearGradient>
    <linearGradient id="hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#87C38F"/><stop offset="100%" stop-color="#589B6C"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#sky1)"/>
  <circle cx="520" cy="96" r="44" fill="#FFD166" opacity="0.9"/>
  <circle cx="520" cy="96" r="62" fill="#FFD166" opacity="0.22"/>
  <g fill="#FFFFFF" opacity="0.88">
    <ellipse cx="145" cy="86" rx="46" ry="18"/><ellipse cx="180" cy="80" rx="34" ry="16"/>
    <ellipse cx="360" cy="112" rx="38" ry="14"/><ellipse cx="388" cy="108" rx="28" ry="12"/>
  </g>
  <polygon points="0,305 145,135 280,305" fill="url(#mtn1)" opacity="0.85"/>
  <polygon points="145,135 110,176 132,171 146,184 163,169 182,178" fill="#FFFFFF" opacity="0.95"/>
  <polygon points="190,315 355,112 520,315" fill="url(#mtn1)"/>
  <polygon points="355,112 315,161 340,154 358,170 378,153 398,164" fill="#FFFFFF"/>
  <polygon points="430,315 565,155 640,250 640,315" fill="#5D84A8" opacity="0.82"/>
  <path d="M0,310 Q180,260 360,300 T640,290 L640,480 L0,480 Z" fill="url(#hill1)"/>
  <path d="M0,378 Q220,340 440,370 T640,355 L640,480 L0,480 Z" fill="#4B8B60" opacity="0.55"/>
  <!-- Viaduct bridge -->
  <rect x="0" y="346" width="640" height="14" fill="#E8DFD1"/>
  <rect x="0" y="358" width="640" height="5" fill="#C9BCA8"/>
  <g fill="#D8CCBA">
    <rect x="65" y="362" width="16" height="82" rx="4"/><rect x="185" y="362" width="16" height="86" rx="4"/>
    <rect x="305" y="362" width="16" height="90" rx="4"/><rect x="425" y="362" width="16" height="88" rx="4"/>
    <rect x="545" y="362" width="16" height="84" rx="4"/>
  </g>
  <!-- High-speed plateau train -->
  <g transform="translate(88, 294)">
    <rect x="0" y="10" width="132" height="42" rx="10" fill="#FFFFFF" stroke="#334E68" stroke-width="2.5"/>
    <rect x="140" y="10" width="136" height="42" rx="10" fill="#FFFFFF" stroke="#334E68" stroke-width="2.5"/>
    <path d="M284,10 L402,10 Q448,10 468,38 Q472,46 462,52 L284,52 Z" fill="#FFFFFF" stroke="#334E68" stroke-width="2.5"/>
    <rect x="0" y="36" width="132" height="7" fill="#E76F51"/><rect x="140" y="36" width="136" height="7" fill="#E76F51"/>
    <path d="M284,36 L456,36 L463,43 L284,43 Z" fill="#E76F51"/>
    <g fill="#5BA8DF">
      <rect x="16" y="18" width="24" height="13" rx="3"/><rect x="50" y="18" width="24" height="13" rx="3"/><rect x="84" y="18" width="24" height="13" rx="3"/>
      <rect x="156" y="18" width="24" height="13" rx="3"/><rect x="190" y="18" width="24" height="13" rx="3"/><rect x="224" y="18" width="24" height="13" rx="3"/>
      <rect x="300" y="18" width="24" height="13" rx="3"/><rect x="334" y="18" width="24" height="13" rx="3"/>
      <path d="M388,18 L424,18 Q438,24 446,32 L388,32 Z" fill="#2A6F97"/>
    </g>
  </g>
  <!-- Route milestones dots -->
  <circle cx="96" cy="430" r="8" fill="#E76F51" stroke="#FFFFFF" stroke-width="3"/>
  <line x1="108" y1="430" x2="310" y2="430" stroke="#FFFFFF" stroke-width="3.5" stroke-dasharray="8,6"/>
  <circle cx="322" cy="430" r="8" fill="#F4A261" stroke="#FFFFFF" stroke-width="3"/>
  <line x1="334" y1="430" x2="532" y2="430" stroke="#FFFFFF" stroke-width="3.5" stroke-dasharray="8,6"/>
  <circle cx="544" cy="430" r="9" fill="#0E7490" stroke="#FFFFFF" stroke-width="3"/>
</svg>`,

  boating_lake: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="bsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#CBEBFF"/><stop offset="100%" stop-color="#FFF8E7"/></linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#62B6CB"/><stop offset="100%" stop-color="#2D829E"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#bsky)"/>
  <circle cx="110" cy="88" r="38" fill="#FFD166"/>
  <path d="M0,255 Q160,205 320,248 T640,235 L640,300 L0,300 Z" fill="#8CC98A"/>
  <rect x="0" y="275" width="640" height="205" rx="0" fill="url(#water)"/>
  <g stroke="#FFFFFF" stroke-width="3" opacity="0.45" fill="none" stroke-linecap="round">
    <path d="M60,330 Q95,320 130,330 T200,330"/><path d="M390,350 Q425,340 460,350 T530,350"/><path d="M180,425 Q230,415 280,425 T380,425"/>
  </g>
  <!-- Big boat -->
  <g transform="translate(115, 290)">
    <path d="M10,45 L200,45 L178,84 L32,84 Z" fill="#F48C56" stroke="#5A4640" stroke-width="3"/>
    <rect x="46" y="18" width="118" height="27" rx="8" fill="#FFFDF7" stroke="#5A4640" stroke-width="2.5"/>
    <circle cx="76" cy="31" r="7" fill="#5BA8DF"/><circle cx="105" cy="31" r="7" fill="#5BA8DF"/><circle cx="134" cy="31" r="7" fill="#5BA8DF"/>
    <line x1="105" y1="18" x2="105" y2="-16" stroke="#5A4640" stroke-width="3"/>
    <polygon points="105,-16 146,-4 105,8" fill="#FFD166" stroke="#5A4640" stroke-width="2"/>
  </g>
  <!-- Small boat -->
  <g transform="translate(385, 345)">
    <path d="M8,32 L138,32 L120,62 L26,62 Z" fill="#57B887" stroke="#5A4640" stroke-width="3"/>
    <rect x="34" y="12" width="76" height="20" rx="6" fill="#FFFDF7" stroke="#5A4640" stroke-width="2.5"/>
    <circle cx="58" cy="22" r="5.5" fill="#F48C56"/><circle cx="86" cy="22" r="5.5" fill="#F48C56"/>
  </g>
  <!-- Trees on bank -->
  <g transform="translate(490, 175)">
    <rect x="26" y="54" width="12" height="34" rx="4" fill="#8B5E3C"/>
    <circle cx="32" cy="40" r="28" fill="#57A773"/><circle cx="16" cy="48" r="18" fill="#6BC084"/><circle cx="48" cy="48" r="18" fill="#4E9666"/>
  </g>
</svg>`,

  storybook_garden: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="gsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFF6DC"/><stop offset="100%" stop-color="#FFE8C8"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#gsky)"/>
  <circle cx="530" cy="92" r="46" fill="#FFC857" opacity="0.85"/>
  <path d="M0,335 Q160,285 320,320 T640,305 L640,480 L0,480 Z" fill="#95D59B"/>
  <path d="M0,385 Q220,350 440,390 T640,375 L640,480 L0,480 Z" fill="#74C37F"/>
  <!-- Cute apple tree -->
  <rect x="132" y="218" width="32" height="132" rx="10" fill="#9C6B43"/>
  <circle cx="148" cy="178" r="82" fill="#5DBB7A"/>
  <circle cx="96" cy="196" r="54" fill="#6FCB8A"/>
  <circle cx="204" cy="198" r="52" fill="#52AD6F"/>
  <circle cx="118" cy="166" r="12" fill="#F26457"/><circle cx="176" cy="154" r="12" fill="#F26457"/>
  <circle cx="148" cy="206" r="12" fill="#F26457"/><circle cx="204" cy="195" r="11" fill="#F26457"/>
  <!-- Cute basket & blocks -->
  <g transform="translate(345, 305)">
    <path d="M10,36 L146,36 L132,92 Q128,104 114,104 L42,104 Q28,104 24,92 Z" fill="#E9A85B" stroke="#6B4423" stroke-width="3"/>
    <path d="M36,36 Q78,-20 120,36" fill="none" stroke="#6B4423" stroke-width="5"/>
    <circle cx="54" cy="30" r="17" fill="#F26457"/><circle cx="82" cy="24" r="17" fill="#FFA94D"/><circle cx="106" cy="32" r="16" fill="#F26457"/>
  </g>
  <g transform="translate(260, 368)">
    <rect x="0" y="0" width="44" height="44" rx="10" fill="#5BA8DF" stroke="#366E96" stroke-width="2.5"/>
    <rect x="48" y="8" width="36" height="36" rx="9" fill="#FFD166" stroke="#B88628" stroke-width="2.5"/>
  </g>
</svg>`,

  science_lab: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="labbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#EAF4FC"/><stop offset="100%" stop-color="#F6FAFE"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#labbg)"/>
  <!-- Subtle grid -->
  <g stroke="#D4E5F4" stroke-width="1">
    <line x1="80" y1="40" x2="80" y2="340"/><line x1="160" y1="40" x2="160" y2="340"/><line x1="240" y1="40" x2="240" y2="340"/>
    <line x1="320" y1="40" x2="320" y2="340"/><line x1="400" y1="40" x2="400" y2="340"/><line x1="480" y1="40" x2="480" y2="340"/>
    <line x1="560" y1="40" x2="560" y2="340"/><line x1="40" y1="120" x2="600" y2="120"/><line x1="40" y1="220" x2="600" y2="220"/>
  </g>
  <!-- Lab bench -->
  <rect x="48" y="346" width="544" height="22" rx="8" fill="#3B5B78"/>
  <rect x="74" y="368" width="492" height="72" rx="6" fill="#DCE8F2"/>
  <!-- Conical Flask -->
  <g transform="translate(135, 162)">
    <path d="M52,0 L84,0 L84,64 L134,172 Q138,184 124,184 L12,184 Q-2,184 2,172 L52,64 Z" fill="#FFFFFF" stroke="#2D5A7B" stroke-width="3.5"/>
    <path d="M26,120 L110,120 L130,170 Q133,180 122,180 L14,180 Q3,180 6,170 Z" fill="#46B3C2" opacity="0.72"/>
    <circle cx="56" cy="148" r="7" fill="#FFFFFF" opacity="0.8"/><circle cx="78" cy="134" r="5" fill="#FFFFFF" opacity="0.85"/><circle cx="68" cy="100" r="6" fill="#46B3C2" opacity="0.5"/>
  </g>
  <!-- Prism + light beam -->
  <g transform="translate(335, 178)">
    <polygon points="90,10 176,166 4,166" fill="#FFFFFF" fill-opacity="0.75" stroke="#2D5A7B" stroke-width="3.5"/>
    <line x1="-54" y1="112" x2="48" y2="88" stroke="#F59E0B" stroke-width="5" stroke-linecap="round"/>
    <line x1="126" y1="78" x2="236" y2="54" stroke="#EF4444" stroke-width="4" stroke-linecap="round"/>
    <line x1="132" y1="88" x2="236" y2="82" stroke="#10B981" stroke-width="4" stroke-linecap="round"/>
    <line x1="138" y1="98" x2="236" y2="112" stroke="#3B82F6" stroke-width="4" stroke-linecap="round"/>
  </g>
</svg>`,

  ink_landscape: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="xuan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FBF7EE"/><stop offset="100%" stop-color="#EFE6D5"/></linearGradient>
    <linearGradient id="ink1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5B7B7A"/><stop offset="100%" stop-color="#A6BDB8" stop-opacity="0.25"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#xuan)"/>
  <circle cx="486" cy="108" r="34" fill="#D96B52" opacity="0.82"/>
  <path d="M0,295 Q110,165 230,245 T460,210 Q560,180 640,260 L640,340 L0,340 Z" fill="url(#ink1)" opacity="0.7"/>
  <path d="M0,335 Q160,235 310,305 T640,285 L640,375 L0,375 Z" fill="#4A6B69" opacity="0.55"/>
  <!-- Misty river & lone boat -->
  <rect x="0" y="340" width="640" height="140" fill="#DDE6E3" opacity="0.55"/>
  <g transform="translate(215, 368)">
    <path d="M0,18 Q64,34 128,18 L112,30 Q64,40 16,30 Z" fill="#3B4E4D"/>
    <path d="M44,18 Q64,-12 88,18 Z" fill="#7D6249" opacity="0.85"/>
  </g>
  <g stroke="#3B4E4D" stroke-width="2" fill="none" opacity="0.55">
    <path d="M120,126 Q130,118 140,126 Q150,118 160,126"/>
    <path d="M180,152 Q188,146 196,152 Q204,146 212,152"/>
  </g>
</svg>`,

  geometry_cosmos: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="geobg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E354D"/><stop offset="100%" stop-color="#2E5272"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#geobg)"/>
  <g stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1">
    <line x1="80" y1="0" x2="80" y2="480"/><line x1="160" y1="0" x2="160" y2="480"/><line x1="240" y1="0" x2="240" y2="480"/>
    <line x1="320" y1="0" x2="320" y2="480"/><line x1="400" y1="0" x2="400" y2="480"/><line x1="480" y1="0" x2="480" y2="480"/>
    <line x1="0" y1="120" x2="640" y2="120"/><line x1="0" y1="240" x2="640" y2="240"/><line x1="0" y1="360" x2="640" y2="360"/>
  </g>
  <!-- Golden ratio circle & parabola curve -->
  <circle cx="320" cy="240" r="142" fill="none" stroke="#90C2E7" stroke-width="2.5" opacity="0.8"/>
  <circle cx="320" cy="240" r="96" fill="none" stroke="#E6B87A" stroke-width="2" stroke-dasharray="7,5" opacity="0.85"/>
  <path d="M88,360 Q320,40 552,360" fill="none" stroke="#5DD3B6" stroke-width="3.5" stroke-linecap="round"/>
  <line x1="110" y1="240" x2="530" y2="240" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.6"/>
  <line x1="320" y1="64" x2="320" y2="416" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.6"/>
  <polygon points="320,98 442,310 198,310" fill="#E6B87A" fill-opacity="0.14" stroke="#E6B87A" stroke-width="2.4"/>
  <circle cx="320" cy="98" r="6" fill="#FFD166"/><circle cx="442" cy="310" r="6" fill="#5DD3B6"/><circle cx="198" cy="310" r="6" fill="#5DD3B6"/>
</svg>`,

  history_scroll: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <rect width="640" height="480" rx="22" fill="#F8F2E6"/>
  <rect x="78" y="88" width="484" height="304" rx="14" fill="#FFFDF8" stroke="#C9AE82" stroke-width="3"/>
  <rect x="52" y="68" width="32" height="344" rx="14" fill="#A67C52" stroke="#6E4E2E" stroke-width="2.5"/>
  <rect x="556" y="68" width="32" height="344" rx="14" fill="#A67C52" stroke="#6E4E2E" stroke-width="2.5"/>
  <!-- Timeline ribbon inside scroll -->
  <line x1="130" y1="240" x2="510" y2="240" stroke="#B5844A" stroke-width="4" stroke-linecap="round"/>
  <circle cx="176" cy="240" r="14" fill="#C85A32" stroke="#FFFFFF" stroke-width="3"/>
  <circle cx="320" cy="240" r="16" fill="#2A6F97" stroke="#FFFFFF" stroke-width="3"/>
  <circle cx="464" cy="240" r="14" fill="#4B8A72" stroke="#FFFFFF" stroke-width="3"/>
  <rect x="136" y="148" width="84" height="54" rx="10" fill="#FCEEE8" stroke="#E3A58E" stroke-width="2"/>
  <rect x="274" y="278" width="92" height="54" rx="10" fill="#EAF4FA" stroke="#99C5E0" stroke-width="2"/>
  <rect x="420" y="148" width="84" height="54" rx="10" fill="#EBF6F1" stroke="#9CD0BC" stroke-width="2"/>
</svg>`,

  earth_explore: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="ebg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#E7F6F8"/><stop offset="100%" stop-color="#F4FBF6"/></linearGradient>
  </defs>
  <rect width="640" height="480" rx="22" fill="url(#ebg)"/>
  <circle cx="320" cy="240" r="148" fill="#5BA8DF" stroke="#2D6A96" stroke-width="3.5"/>
  <ellipse cx="320" cy="240" rx="76" ry="148" fill="none" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.8"/>
  <line x1="172" y1="240" x2="468" y2="240" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2"/>
  <path d="M232,160 Q282,135 335,162 Q370,192 342,235 Q306,256 266,232 Q220,204 232,160 Z" fill="#6BBF82"/>
  <path d="M356,248 Q402,240 434,274 Q428,325 384,344 Q346,318 356,248 Z" fill="#6BBF82"/>
  <path d="M210,275 Q248,266 270,308 Q256,348 224,335 Z" fill="#7AC98F"/>
  <ellipse cx="320" cy="240" rx="205" ry="56" fill="none" stroke="#F48C56" stroke-width="2.5" stroke-dasharray="8,6" transform="rotate(-18 320 240)"/>
  <circle cx="495" cy="182" r="10" fill="#F48C56" stroke="#FFFFFF" stroke-width="3"/>
</svg>`,

  blackboard_chalk: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <rect width="640" height="480" rx="22" fill="#FDF8EF"/>
  <rect x="44" y="48" width="552" height="346" rx="16" fill="#234B3E" stroke="#B6834C" stroke-width="14"/>
  <rect x="130" y="384" width="380" height="16" rx="6" fill="#C9965E"/>
  <rect x="210" y="376" width="56" height="10" rx="4" fill="#FFFFFF"/>
  <rect x="280" y="376" width="48" height="10" rx="4" fill="#FFD166"/>
  <rect x="366" y="366" width="76" height="20" rx="5" fill="#E76F51"/>
  <g stroke="#FFFFFF" stroke-opacity="0.72" stroke-width="3" fill="none" stroke-linecap="round">
    <path d="M110,136 L250,136"/><path d="M110,188 L320,188"/><path d="M110,242 L286,242"/>
    <circle cx="458" cy="210" r="64" stroke="#FFD166" stroke-dasharray="8,6"/>
    <polygon points="458,158 504,244 412,244" stroke="#8CE0C5"/>
  </g>
</svg>`,

  campus_reading: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <rect width="640" height="480" rx="22" fill="#FBF7EE"/>
  <rect x="76" y="334" width="488" height="26" rx="10" fill="#D9B382"/>
  <!-- Open textbook -->
  <g transform="translate(136, 178)">
    <path d="M12,18 Q98,0 184,24 L184,154 Q98,130 12,148 Z" fill="#FFFFFF" stroke="#3D6B8E" stroke-width="3"/>
    <path d="M356,18 Q270,0 184,24 L184,154 Q270,130 356,148 Z" fill="#FFFDF7" stroke="#3D6B8E" stroke-width="3"/>
    <g stroke="#B8C9D9" stroke-width="3" stroke-linecap="round">
      <line x1="42" y1="54" x2="148" y2="54"/><line x1="42" y1="82" x2="154" y2="82"/><line x1="42" y1="110" x2="128" y2="110"/>
      <line x1="214" y1="54" x2="322" y2="54"/><line x1="214" y1="82" x2="310" y2="82"/>
    </g>
    <rect x="216" y="100" width="96" height="26" rx="8" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2"/>
  </g>
  <!-- Warm desk lamp -->
  <circle cx="486" cy="120" r="36" fill="#FFD166" opacity="0.35"/>
  <path d="M460,124 L512,124 L498,92 L474,92 Z" fill="#F48C56" stroke="#5A4640" stroke-width="2.5"/>
</svg>`,
};

export function pickSceneIllustrationId(
  hint?: string,
  subject?: string,
  gradeLevel?: string,
): SceneIllustrationId {
  const s = `${hint ?? ''} ${subject ?? ''} ${gradeLevel ?? ''}`.toLowerCase();
  if (/铁路|火车|高原|列车|行程|速度|里程|青藏/.test(s)) return 'train_plateau';
  if (/租船|小船|大船|春游|湖|码头|游船|划船/.test(s)) return 'boating_lake';
  if (/古诗|文言|草船|山水|江|唐诗|宋词|语文|散文|意境|赤壁|岳阳/.test(s)) return 'ink_landscape';
  if (/实验|物理|化学|压强|浮力|电路|光学|烧杯|氧气|二氧化碳|酸碱|力学/.test(s)) return 'science_lab';
  if (/地理|地图|地球|气候|洋流|生物|生态|细胞|经纬|自然/.test(s)) return 'earth_explore';
  if (/历史|朝代|改革|战争|时间轴|道法|政治|文化/.test(s)) return 'history_scroll';
  if (/高中|竞赛|奥赛|三角|导数|圆锥|函数|数列|向量|复数|几何/.test(s)) return 'geometry_cosmos';
  if (/黑板|板书|口诀|总结|复习|运算|计算|括号/.test(s)) return 'blackboard_chalk';
  if (/小学|一年级|二年级|三年级|水果|苹果|乐园|童话|看图列式/.test(s)) return 'storybook_garden';
  return 'campus_reading';
}

export function renderSceneIllustrationSvg(id: SceneIllustrationId): string {
  return SCENE_SVGS[id] ?? SCENE_SVGS.campus_reading;
}

export function renderSceneIllustrationDataUrl(id: SceneIllustrationId): string {
  return svgToDataUrl(renderSceneIllustrationSvg(id));
}
