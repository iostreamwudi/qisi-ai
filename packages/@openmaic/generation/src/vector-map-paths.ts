/**
 * Built-in Zero-Latency Vector Maps for K12 Geography & History Slides.
 *
 * 1. World Map (`renderWorldMapSvg`): Equirectangular projection with accurate
 *    continent/island silhouettes, latitude/longitude graticule (Equator, Tropics,
 *    Polar circles), continent highlighting, and classroom pins.
 * 2. Compliant Standard China Map (`renderChinaMapSvg`):
 *    - STRICT COMPLIANCE: Always renders the complete standard territory of China
 *      including complete Taiwan Island, Hainan Island, Diaoyu Islands, and the
 *      mandatory South China Sea Nine-Dash Line inset box (南海诸岛附图).
 *    - Always locked to fixed aspect ratio (800 x 640); never crops islands.
 *    - Supports highlighting 7 geographic regions / key provinces, Yangtze & Yellow
 *      rivers, Qinling-Huaihe Line, Hu Huanyong Line, and custom city/landmark pins.
 */

export interface MapPin {
  readonly label: string;
  readonly lon: number;
  readonly lat: number;
  readonly color?: string;
}

export interface WorldMapParams {
  readonly title: string;
  readonly highlightContinents: readonly string[];
  readonly showGraticule: boolean;
  readonly showLabels: boolean;
  readonly oceanBg?: string;
  readonly pins: readonly MapPin[];
}

export interface ChinaMapParams {
  readonly title: string;
  readonly highlightRegions: readonly string[];
  readonly showRivers: boolean;
  readonly showQinlingHuaihe: boolean;
  readonly showHuLine: boolean;
  readonly showCities: boolean;
  readonly pins: readonly MapPin[];
}

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ────────────────────────── WORLD MAP ──────────────────────────

const WORLD_W = 900;
const WORLD_H = 500;
const WORLD_TOP = 54;
const WORLD_MAP_H = 412;

function projectWorld(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * (WORLD_W - 40) + 20;
  const y = ((90 - lat) / 180) * WORLD_MAP_H + WORLD_TOP;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function polyPath(
  coords: readonly (readonly [number, number])[],
  project: (lon: number, lat: number) => [number, number],
  close = true,
): string {
  if (coords.length === 0) return '';
  const pts = coords.map(([lon, lat]) => project(lon, lat));
  const d = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  return close ? `${d} Z` : d;
}

interface ContinentDef {
  readonly id: string;
  readonly name: string;
  readonly labelPos: readonly [number, number];
  readonly fill: string;
  readonly highlightFill: string;
  readonly polygons: readonly (readonly (readonly [number, number])[])[];
}

// Geographically accurate simplified lat/lon polygons for all continents & major islands
const WORLD_CONTINENTS: readonly ContinentDef[] = [
  {
    id: '北美洲',
    name: '北美洲',
    labelPos: [-102, 46],
    fill: '#E5EFE3',
    highlightFill: '#F4A261',
    polygons: [
      [
        [-166, 65], [-162, 70], [-140, 70], [-125, 70], [-110, 68], [-94, 68],
        [-84, 62], [-94, 57], [-79, 52], [-77, 61], [-64, 60], [-55, 52],
        [-60, 46], [-66, 44], [-70, 42], [-75, 36], [-81, 30], [-81, 25],
        [-83, 29], [-90, 29], [-97, 26], [-97, 20], [-89, 21], [-87, 17],
        [-83, 14], [-82, 9], [-78, 8], [-83, 9], [-88, 13], [-94, 15],
        [-105, 20], [-110, 24], [-114, 31], [-117, 32], [-122, 38], [-124, 48],
        [-134, 57], [-148, 61], [-160, 56], [-166, 61],
      ],
      // Greenland
      [
        [-52, 60], [-42, 60], [-36, 66], [-22, 70], [-18, 78], [-25, 83],
        [-48, 82], [-64, 78], [-56, 72], [-53, 66],
      ],
      // Cuba / Caribbean
      [[-84, 22], [-75, 20], [-76, 22], [-83, 23]],
    ],
  },
  {
    id: '南美洲',
    name: '南美洲',
    labelPos: [-60, -14],
    fill: '#E5EFE3',
    highlightFill: '#E9C46A',
    polygons: [
      [
        [-78, 9], [-72, 12], [-62, 10], [-52, 4], [-49, 0], [-40, -3],
        [-35, -6], [-38, -14], [-41, -22], [-48, -26], [-53, -34], [-58, -38],
        [-65, -42], [-68, -50], [-67, -55], [-73, -53], [-75, -44], [-72, -33],
        [-71, -18], [-77, -12], [-81, -5], [-80, 2],
      ],
    ],
  },
  {
    id: '欧洲',
    name: '欧洲',
    labelPos: [16, 52],
    fill: '#E5EFE3',
    highlightFill: '#4E86D6',
    polygons: [
      [
        [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [9, 57],
        [5, 61], [12, 66], [20, 70], [31, 70], [42, 67], [58, 69], [60, 55],
        [52, 47], [40, 45], [36, 45], [29, 41], [23, 37], [19, 40], [15, 45],
        [14, 41], [16, 38], [12, 42], [8, 44], [3, 43], [-1, 38], [-5, 36],
      ],
      // UK & Ireland
      [[-6, 50], [-1, 51], [1, 53], [-2, 58], [-6, 58], [-5, 54]],
      [[-10, 52], [-6, 52], [-6, 55], [-10, 54]],
      // Iceland
      [[-24, 64], [-14, 64], [-14, 66], [-23, 66]],
    ],
  },
  {
    id: '非洲',
    name: '非洲',
    labelPos: [20, 4],
    fill: '#E5EFE3',
    highlightFill: '#2A9D8F',
    polygons: [
      [
        [-17, 15], [-13, 27], [-6, 36], [10, 37], [15, 32], [25, 32],
        [33, 31], [38, 22], [43, 12], [51, 11], [45, 2], [40, -6],
        [40, -15], [35, -24], [28, -33], [20, -35], [15, -28], [12, -16],
        [9, -4], [9, 4], [2, 6], [-8, 5], [-16, 11],
      ],
      // Madagascar
      [[44, -25], [47, -25], [50, -13], [48, -13], [44, -20]],
    ],
  },
  {
    id: '亚洲',
    name: '亚洲',
    labelPos: [94, 42],
    fill: '#E5EFE3',
    highlightFill: '#E76F51',
    polygons: [
      [
        [27, 40], [36, 37], [36, 31], [44, 13], [59, 22], [56, 26], [49, 30],
        [60, 25], [68, 24], [73, 18], [77, 8], [81, 16], [89, 22], [94, 16],
        [99, 13], [103, 2], [101, 10], [105, 11], [109, 13], [108, 21],
        [114, 22], [121, 29], [121, 35], [118, 39], [124, 40], [128, 35],
        [130, 42], [138, 48], [141, 55], [156, 52], [162, 60], [178, 66],
        [168, 70], [140, 73], [105, 77], [78, 72], [60, 69], [60, 55],
        [52, 47], [46, 42], [38, 41],
      ],
      // Japan
      [[130, 32], [136, 34], [141, 37], [144, 44], [140, 42], [135, 36], [130, 34]],
      // Taiwan
      [[120.2, 22.0], [121.6, 22.7], [121.9, 25.1], [120.8, 24.8], [120.1, 23.1]],
      // Philippines
      [[120, 18], [123, 16], [126, 8], [122, 7], [120, 14]],
      // Indonesia (Sumatra, Java, Borneo)
      [[96, 5], [105, -5], [103, -6], [95, 3]],
      [[106, -6], [115, -8], [114, -9], [106, -7]],
      [[109, 2], [118, 6], [118, -3], [111, -3]],
    ],
  },
  {
    id: '大洋洲',
    name: '大洋洲',
    labelPos: [134, -25],
    fill: '#E5EFE3',
    highlightFill: '#9B72CF',
    polygons: [
      [
        [114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [146, -18],
        [153, -27], [150, -37], [141, -38], [135, -34], [126, -32], [115, -34],
        [113, -26],
      ],
      // New Zealand
      [[167, -46], [174, -41], [178, -37], [175, -36], [172, -41], [166, -45]],
      // Papua New Guinea
      [[132, -2], [141, -3], [150, -9], [145, -9], [136, -5]],
    ],
  },
  {
    id: '南极洲',
    name: '南极洲',
    labelPos: [15, -79],
    fill: '#EDF3F7',
    highlightFill: '#74B3CE',
    polygons: [
      [
        [-180, -72], [-140, -74], [-100, -72], [-64, -64], [-56, -73],
        [-20, -71], [30, -69], [80, -68], [140, -67], [180, -72],
        [180, -86], [-180, -86],
      ],
    ],
  },
];

export function renderWorldMapSvg(params: WorldMapParams): string {
  const highlights = new Set(params.highlightContinents.map((s) => s.trim()));
  const oceanBg = params.oceanBg || '#EAF4FB';

  const graticuleLines: string[] = [];
  if (params.showGraticule) {
    // Latitude lines: Equator, Tropics, Polar Circles
    const lats: readonly { lat: number; label: string; dash: string; color: string }[] = [
      { lat: 66.5, label: '北极圈 66.5°N', dash: '4,4', color: '#8FB4CE' },
      { lat: 23.5, label: '北回归线 23.5°N', dash: '5,4', color: '#D99B52' },
      { lat: 0, label: '赤道 0°', dash: '', color: '#E07A5F' },
      { lat: -23.5, label: '南回归线 23.5°S', dash: '5,4', color: '#D99B52' },
      { lat: -66.5, label: '南极圈 66.5°S', dash: '4,4', color: '#8FB4CE' },
    ];
    for (const item of lats) {
      const [x1, y] = projectWorld(-180, item.lat);
      const [x2] = projectWorld(180, item.lat);
      graticuleLines.push(
        `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${item.color}" stroke-width="${item.lat === 0 ? 1.4 : 0.9}" ${item.dash ? `stroke-dasharray="${item.dash}"` : ''} opacity="0.72"/>`,
      );
      graticuleLines.push(
        `<text x="${x1 + 6}" y="${y - 4}" font-size="10" fill="${item.color}" font-family="'Noto Sans SC', sans-serif">${esc(item.label)}</text>`,
      );
    }
    // Longitude lines every 60 deg
    for (const lon of [-120, -60, 0, 60, 120]) {
      const [x, y1] = projectWorld(lon, 90);
      const [, y2] = projectWorld(lon, -90);
      graticuleLines.push(
        `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#9BBAD0" stroke-width="${lon === 0 ? 1.2 : 0.7}" stroke-dasharray="${lon === 0 ? '4,3' : '2,4'}" opacity="0.55"/>`,
      );
    }
  }

  const continentPaths = WORLD_CONTINENTS.map((c) => {
    const isHl = highlights.has(c.id);
    const fill = isHl ? c.highlightFill : c.fill;
    const stroke = isHl ? '#9C4221' : '#7D9E8B';
    const sw = isHl ? 1.6 : 1.0;
    const paths = c.polygons
      .map((poly) => `<path d="${polyPath(poly, projectWorld)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`)
      .join('');
    const [lx, ly] = projectWorld(c.labelPos[0], c.labelPos[1]);
    const label = params.showLabels
      ? `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="13" font-weight="${isHl ? '700' : '600'}" fill="${isHl ? '#FFFFFF' : '#324B43'}" stroke="${isHl ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.8)'}" stroke-width="3" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">${esc(c.name)}</text>`
      : '';
    return `<g>${paths}${label}</g>`;
  }).join('');

  const oceans = params.showLabels
    ? [
        { name: '太平洋', lon: -145, lat: -8 },
        { name: '大西洋', lon: -32, lat: 14 },
        { name: '印度洋', lon: 78, lat: -22 },
        { name: '北冰洋', lon: 15, lat: 81 },
      ]
        .map((o) => {
          const [x, y] = projectWorld(o.lon, o.lat);
          return `<text x="${x}" y="${y}" text-anchor="middle" font-size="11.5" font-style="italic" fill="#4E7FA3" opacity="0.82" font-family="'Noto Sans SC', sans-serif">${esc(o.name)}</text>`;
        })
        .join('')
    : '';

  const pinMarkup = (Array.isArray(params.pins) ? params.pins : [])
    .filter((p) => p && Number.isFinite(Number(p.lon)) && Number.isFinite(Number(p.lat)))
    .map((p) => {
      const [x, y] = projectWorld(Number(p.lon), Number(p.lat));
      const col = p.color || '#D94848';
      const label = String(p.label ?? (p as { name?: string }).name ?? '').trim() || '标注点';
      return `<g>
        <circle cx="${x}" cy="${y}" r="6" fill="${col}" stroke="#FFFFFF" stroke-width="2"/>
        <rect x="${x + 8}" y="${y - 11}" width="${Math.max(46, label.length * 13 + 12)}" height="20" rx="6" fill="#FFFFFF" fill-opacity="0.94" stroke="${col}" stroke-width="1"/>
        <text x="${x + 14}" y="${y + 3}" font-size="11.5" font-weight="600" fill="#233442" font-family="'Noto Sans SC', sans-serif">${esc(label)}</text>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORLD_W} ${WORLD_H}" width="${WORLD_W}" height="${WORLD_H}">
  <rect x="0" y="0" width="${WORLD_W}" height="${WORLD_H}" rx="16" fill="#FFFDF9" stroke="#DCE6EE" stroke-width="2"/>
  <text x="24" y="34" font-size="19" font-weight="700" fill="#23394D" font-family="'Noto Sans SC', sans-serif">${esc(params.title || '世界地理教学示意地图')}</text>
  <rect x="20" y="${WORLD_TOP}" width="${WORLD_W - 40}" height="${WORLD_MAP_H}" rx="12" fill="${oceanBg}" stroke="#B8D4E8" stroke-width="1.4"/>
  ${graticuleLines.join('')}
  ${continentPaths}
  ${oceans}
  ${pinMarkup}
  <text x="${WORLD_W - 24}" y="${WORLD_H - 11}" text-anchor="end" font-size="10.5" fill="#6F8699" font-family="'Noto Sans SC', sans-serif">Qisi AI 内置矢量教学地图 · 等距圆柱投影</text>
</svg>`;
}

// ────────────────────── COMPLIANT STANDARD CHINA MAP ──────────────────────

const CN_W = 800;
const CN_H = 640;

/**
 * Conic-like gentle projection centered on China (73°E..136°E, 17°N..54°N)
 * with guaranteed space for complete Taiwan, Hainan, Diaoyu Islands, and
 * the mandatory bottom-right South China Sea Nine-Dash Line inset.
 */
function projectChina(lon: number, lat: number): [number, number] {
  const lon0 = 104.5;
  const lat0 = 35.5;
  const cosScale = Math.cos((lat * Math.PI) / 180) * 0.12 + 0.88;
  const x = 408 + (lon - lon0) * 10.6 * cosScale;
  const y = 326 - (lat - lat0) * 12.6;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

// High-recognition standard China mainland outline (lon, lat)
const CHINA_MAINLAND_POLY: readonly (readonly [number, number])[] = [
  [121.5, 53.3], [126.5, 52.5], [130.5, 48.2], [135.0, 48.4], [133.2, 45.2],
  [131.0, 42.7], [128.0, 42.0], [126.5, 41.3], [124.2, 39.9], [122.0, 39.2],
  [121.2, 38.8], [122.1, 40.6], [120.0, 40.0], [118.2, 39.0], [117.8, 38.4],
  [119.5, 37.3], [122.5, 37.4], [121.2, 36.1], [119.3, 35.1], [120.2, 33.4],
  [121.9, 31.3], [121.5, 30.2], [122.0, 29.0], [120.6, 27.5], [119.6, 25.5],
  [117.8, 24.0], [116.2, 22.8], [114.2, 22.2], [113.0, 21.8], [110.4, 20.3],
  [109.7, 20.6], [108.1, 21.6], [106.7, 22.4], [105.2, 23.1], [102.2, 22.4],
  [101.2, 21.2], [99.3, 22.2], [97.6, 24.5], [98.5, 27.6], [97.3, 28.4],
  [94.8, 28.0], [91.8, 27.4], [88.9, 27.5], [85.8, 28.2], [81.6, 30.2],
  [79.0, 32.0], [77.8, 34.8], [75.8, 37.0], [73.6, 39.2], [75.0, 40.5],
  [79.8, 42.5], [80.2, 45.0], [85.6, 47.2], [87.5, 49.1], [90.8, 47.6],
  [96.2, 43.2], [104.5, 41.8], [111.5, 43.5], [116.5, 45.2], [119.8, 46.8],
  [115.6, 48.2], [117.5, 49.6], [119.6, 51.0],
];

// Complete Taiwan Island (mandatory!)
const CHINA_TAIWAN_POLY: readonly (readonly [number, number])[] = [
  [121.55, 25.25], [122.0, 25.0], [121.75, 24.1], [121.35, 23.1],
  [120.85, 21.95], [120.25, 22.6], [120.05, 23.4], [120.6, 24.4], [121.1, 25.05],
];

// Hainan Island
const CHINA_HAINAN_POLY: readonly (readonly [number, number])[] = [
  [110.2, 20.1], [111.0, 19.6], [110.4, 18.7], [109.5, 18.2], [108.7, 18.9], [109.1, 19.8],
];

// Seven geographic regions (approximate teaching highlight polygons)
const CHINA_REGIONS: readonly {
  readonly id: string;
  readonly labelPos: readonly [number, number];
  readonly color: string;
  readonly poly: readonly (readonly [number, number])[];
}[] = [
  {
    id: '东北地区',
    labelPos: [125.5, 45.5],
    color: '#6BB5E8',
    poly: [[119.5, 51.2], [121.5, 53.3], [135.0, 48.4], [131.0, 42.7], [124.2, 39.9], [121.2, 38.8], [120.0, 40.5], [118.5, 44.5]],
  },
  {
    id: '华北地区',
    labelPos: [115.0, 40.2],
    color: '#F4A261',
    poly: [[105.0, 41.8], [119.5, 46.5], [120.0, 40.0], [118.0, 38.2], [116.5, 36.2], [111.0, 35.0], [106.5, 37.8]],
  },
  {
    id: '华东地区',
    labelPos: [118.8, 31.2],
    color: '#57B887',
    poly: [[115.0, 36.5], [122.5, 37.4], [121.9, 31.3], [120.6, 27.5], [117.8, 24.0], [114.2, 25.0], [114.0, 31.5]],
  },
  {
    id: '华中地区',
    labelPos: [112.5, 31.2],
    color: '#E9C46A',
    poly: [[109.5, 34.8], [115.0, 35.8], [114.8, 26.2], [109.2, 26.2], [108.8, 31.5]],
  },
  {
    id: '华南地区',
    labelPos: [111.5, 23.2],
    color: '#E76F51',
    poly: [[106.5, 25.8], [116.8, 24.8], [116.2, 22.8], [110.4, 20.3], [108.1, 21.6], [105.5, 23.0]],
  },
  {
    id: '西南地区',
    labelPos: [98.0, 29.8],
    color: '#9B72CF',
    poly: [[79.0, 32.0], [89.0, 35.5], [102.5, 34.2], [109.5, 31.8], [109.0, 25.5], [101.2, 21.2], [97.6, 24.5], [88.9, 27.5]],
  },
  {
    id: '西北地区',
    labelPos: [90.5, 40.5],
    color: '#D49A6A',
    poly: [[73.6, 39.2], [87.5, 49.1], [105.0, 41.8], [110.8, 37.5], [108.5, 32.5], [99.0, 32.5], [89.0, 35.5], [77.8, 34.8]],
  },
];

// Yangtze & Yellow Rivers
const YANGTZE_RIVER: readonly (readonly [number, number])[] = [
  [91.0, 33.4], [96.0, 32.8], [99.2, 28.5], [102.5, 26.5], [104.8, 28.8],
  [106.6, 29.6], [111.3, 30.7], [114.3, 30.6], [117.2, 31.2], [119.5, 32.2], [121.6, 31.3],
];
const YELLOW_RIVER: readonly (readonly [number, number])[] = [
  [96.0, 34.9], [102.0, 34.0], [103.8, 36.1], [106.3, 38.5], [108.5, 40.7],
  [111.2, 40.2], [110.4, 34.6], [113.7, 34.9], [117.0, 36.7], [119.1, 37.7],
];

// Qinling-Huaihe Line (~33°N, 104°E -> 120°E)
const QINLING_HUAIHE: readonly (readonly [number, number])[] = [
  [104.2, 33.8], [108.8, 33.9], [113.5, 32.6], [117.5, 33.0], [120.2, 34.0],
];

// Hu Huanyong Line (Heihe 127.5°E, 50.2°N -> Tengchong 98.5°E, 25.0°N)
const HU_LINE: readonly (readonly [number, number])[] = [
  [127.5, 50.2], [98.5, 25.0],
];

const KEY_CITIES: readonly { name: string; lon: number; lat: number; capital?: boolean }[] = [
  { name: '北京', lon: 116.4, lat: 39.9, capital: true },
  { name: '上海', lon: 121.5, lat: 31.2 },
  { name: '广州', lon: 113.3, lat: 23.1 },
  { name: '成都', lon: 104.1, lat: 30.7 },
  { name: '武汉', lon: 114.3, lat: 30.6 },
  { name: '西安', lon: 108.9, lat: 34.3 },
  { name: '哈尔滨', lon: 126.6, lat: 45.8 },
  { name: '乌鲁木齐', lon: 87.6, lat: 43.8 },
  { name: '拉萨', lon: 91.1, lat: 29.7 },
  { name: '台北', lon: 121.5, lat: 25.0 },
];

export function renderChinaMapSvg(params: ChinaMapParams): string {
  const highlights = new Set(params.highlightRegions.map((s) => s.trim()));
  const mainlandD = polyPath(CHINA_MAINLAND_POLY, projectChina);
  const taiwanD = polyPath(CHINA_TAIWAN_POLY, projectChina);
  const hainanD = polyPath(CHINA_HAINAN_POLY, projectChina);

  const regionLayers = CHINA_REGIONS.filter((r) => highlights.has(r.id))
    .map((r) => {
      const d = polyPath(r.poly, projectChina);
      const [lx, ly] = projectChina(r.labelPos[0], r.labelPos[1]);
      return `<g clip-path="url(#cn-mainland-clip)">
        <path d="${d}" fill="${r.color}" fill-opacity="0.48" stroke="${r.color}" stroke-width="1.4"/>
        <text x="${lx}" y="${ly}" text-anchor="middle" font-size="13.5" font-weight="700" fill="#2A2420" stroke="#FFFFFF" stroke-width="3" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">${esc(r.id)}</text>
      </g>`;
    })
    .join('');

  const taiwanHighlighted = highlights.has('华东地区') || highlights.has('台湾省');
  const hainanHighlighted = highlights.has('华南地区') || highlights.has('海南省');

  const riversMarkup = params.showRivers
    ? `<g>
        <path d="${polyPath(YANGTZE_RIVER, projectChina, false)}" fill="none" stroke="#2D82C9" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="${projectChina(111.5, 29.4)[0]}" y="${projectChina(111.5, 29.4)[1]}" font-size="11.5" font-weight="600" fill="#1E65A3" font-family="'Noto Sans SC', sans-serif">长江</text>
        <path d="${polyPath(YELLOW_RIVER, projectChina, false)}" fill="none" stroke="#D98A2B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="${projectChina(109.2, 41.6)[0]}" y="${projectChina(109.2, 41.6)[1]}" font-size="11.5" font-weight="600" fill="#B56D17" font-family="'Noto Sans SC', sans-serif">黄河</text>
      </g>`
    : '';

  const qinlingMarkup = params.showQinlingHuaihe
    ? `<g>
        <path d="${polyPath(QINLING_HUAIHE, projectChina, false)}" fill="none" stroke="#D94848" stroke-width="2.4" stroke-dasharray="7,4"/>
        <text x="${projectChina(112.2, 34.0)[0]}" y="${projectChina(112.2, 34.0)[1]}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#C92A2A" stroke="#FFFFFF" stroke-width="2.5" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">秦岭—淮河一线</text>
      </g>`
    : '';

  const huMarkup = params.showHuLine
    ? `<g>
        <path d="${polyPath(HU_LINE, projectChina, false)}" fill="none" stroke="#7048E8" stroke-width="2.2" stroke-dasharray="6,4"/>
        <text x="${projectChina(112.5, 38.0)[0]}" y="${projectChina(112.5, 38.0)[1]}" transform="rotate(-38 ${projectChina(112.5, 38.0)[0]} ${projectChina(112.5, 38.0)[1]})" text-anchor="middle" font-size="11.5" font-weight="700" fill="#5F3DC4" stroke="#FFFFFF" stroke-width="2.5" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">黑河—腾冲线（胡焕庸线）</text>
      </g>`
    : '';

  const cityMarkup = params.showCities
    ? KEY_CITIES.map((c) => {
        const [x, y] = projectChina(c.lon, c.lat);
        if (c.capital) {
          return `<g>
            <circle cx="${x}" cy="${y}" r="5.5" fill="#E03131" stroke="#FFFFFF" stroke-width="1.6"/>
            <text x="${x + 8}" y="${y + 4}" font-size="12" font-weight="700" fill="#B91C1C" stroke="#FFFFFF" stroke-width="2.5" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">★ ${esc(c.name)}</text>
          </g>`;
        }
        return `<g>
          <circle cx="${x}" cy="${y}" r="3.4" fill="#2E5A7E" stroke="#FFFFFF" stroke-width="1.2"/>
          <text x="${x + 6}" y="${y + 3.5}" font-size="10.8" font-weight="600" fill="#2C3E50" stroke="#FFFFFF" stroke-width="2.2" paint-order="stroke" font-family="'Noto Sans SC', sans-serif">${esc(c.name)}</text>
        </g>`;
      }).join('')
    : '';

  const pinMarkup = (Array.isArray(params.pins) ? params.pins : [])
    .filter((p) => p && Number.isFinite(Number(p.lon)) && Number.isFinite(Number(p.lat)))
    .map((p) => {
      const [x, y] = projectChina(Number(p.lon), Number(p.lat));
      const col = p.color || '#E05A47';
      const label = String(p.label ?? (p as { name?: string }).name ?? '').trim() || '标注点';
      return `<g>
        <circle cx="${x}" cy="${y}" r="5.5" fill="${col}" stroke="#FFFFFF" stroke-width="1.8"/>
        <rect x="${x + 7}" y="${y - 10}" width="${Math.max(44, label.length * 12.5 + 12)}" height="19" rx="5" fill="#FFFFFF" fill-opacity="0.94" stroke="${col}" stroke-width="1"/>
        <text x="${x + 13}" y="${y + 3}" font-size="11" font-weight="600" fill="#233442" font-family="'Noto Sans SC', sans-serif">${esc(label)}</text>
      </g>`;
    })
    .join('');

  // Diaoyu Islands marker east of Taiwan
  const [dyX, dyY] = projectChina(123.5, 25.8);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CN_W} ${CN_H}" width="${CN_W}" height="${CN_H}">
  <defs>
    <clipPath id="cn-mainland-clip">
      <path d="${mainlandD}"/>
    </clipPath>
  </defs>
  <rect x="0" y="0" width="${CN_W}" height="${CN_H}" rx="16" fill="#FFFDF9" stroke="#DCE5EC" stroke-width="2"/>
  <rect x="20" y="52" width="${CN_W - 40}" height="546" rx="12" fill="#EEF6FC" stroke="#C5DAEA" stroke-width="1.4"/>
  <text x="26" y="34" font-size="19" font-weight="700" fill="#23394D" font-family="'Noto Sans SC', sans-serif">${esc(params.title || '中国地理标准教学示意地图')}</text>

  <!-- Mainland China -->
  <path d="${mainlandD}" fill="#F6EEDB" stroke="#7E6B53" stroke-width="1.8" stroke-linejoin="round"/>
  ${regionLayers}
  <path d="${mainlandD}" fill="none" stroke="#6E5A43" stroke-width="1.8" stroke-linejoin="round"/>

  <!-- Hainan Island -->
  <path d="${hainanD}" fill="${hainanHighlighted ? '#E76F51' : '#F6EEDB'}" fill-opacity="${hainanHighlighted ? '0.68' : '1'}" stroke="#6E5A43" stroke-width="1.5" stroke-linejoin="round"/>
  <text x="${projectChina(109.8, 19.1)[0]}" y="${projectChina(109.8, 19.1)[1] + 22}" text-anchor="middle" font-size="10" fill="#5A4B3C" font-family="'Noto Sans SC', sans-serif">海南岛</text>

  <!-- Taiwan Island (Complete & Mandatory) -->
  <path d="${taiwanD}" fill="${taiwanHighlighted ? '#57B887' : '#F6EEDB'}" fill-opacity="${taiwanHighlighted ? '0.72' : '1'}" stroke="#6E5A43" stroke-width="1.6" stroke-linejoin="round"/>
  <text x="${projectChina(121.0, 23.5)[0] + 20}" y="${projectChina(121.0, 23.5)[1] + 4}" font-size="10.5" font-weight="600" fill="#5A4B3C" font-family="'Noto Sans SC', sans-serif">台湾省</text>

  <!-- Diaoyu Islands -->
  <circle cx="${dyX}" cy="${dyY}" r="2.2" fill="#6E5A43"/>
  <text x="${dyX + 5}" y="${dyY + 3}" font-size="9.5" fill="#5A4B3C" font-family="'Noto Sans SC', sans-serif">钓鱼岛</text>

  <!-- Adjacent Seas Labels -->
  <text x="646" y="294" font-size="11" fill="#4D7EA2" font-family="'Noto Sans SC', sans-serif">渤海</text>
  <text x="668" y="346" font-size="11" fill="#4D7EA2" font-family="'Noto Sans SC', sans-serif">黄海</text>
  <text x="676" y="420" font-size="11" fill="#4D7EA2" font-family="'Noto Sans SC', sans-serif">东海</text>

  ${riversMarkup}
  ${qinlingMarkup}
  ${huMarkup}
  ${cityMarkup}
  ${pinMarkup}

  <!-- Mandatory South China Sea Nine-Dash Line Inset Box (南海诸岛附图) -->
  <g transform="translate(656, 444)">
    <rect x="0" y="0" width="114" height="144" rx="6" fill="#E6F2FA" stroke="#5B7890" stroke-width="1.5"/>
    <!-- Hainan & Taiwan reference in inset -->
    <path d="M24,14 L34,16 L31,26 L21,25 Z" fill="#F6EEDB" stroke="#7E6B53" stroke-width="1"/>
    <path d="M90,6 L96,10 L93,22 L88,18 Z" fill="#F6EEDB" stroke="#7E6B53" stroke-width="1"/>
    <!-- Nine-Dash Line (标准九段线) -->
    <path d="M25,36 L26,45 M28,55 L30,65 M33,76 L37,86 M42,97 L48,106 M55,114 L65,116 M74,111 L82,102 M87,90 L91,78 M94,64 L96,52 M97,39 L96,28" fill="none" stroke="#C93B3B" stroke-width="2" stroke-linecap="round"/>
    <!-- Island clusters (东沙/西沙/中沙/南沙群岛) -->
    <circle cx="64" cy="24" r="1.6" fill="#7E6B53"/>
    <circle cx="44" cy="46" r="1.8" fill="#7E6B53"/>
    <circle cx="62" cy="54" r="1.6" fill="#7E6B53"/>
    <circle cx="58" cy="84" r="2.0" fill="#7E6B53"/>
    <circle cx="65" cy="92" r="1.7" fill="#7E6B53"/>
    <text x="57" y="135" text-anchor="middle" font-size="11" font-weight="700" fill="#2B465C" font-family="'Noto Sans SC', sans-serif">南海诸岛</text>
  </g>

  <text x="26" y="622" font-size="10.5" fill="#687B8C" font-family="'Noto Sans SC', sans-serif">标准教学示意底图 · 完整包含台湾省、海南岛、钓鱼岛及南海诸岛九段线附图（锁比严禁裁切）</text>
</svg>`;
}
