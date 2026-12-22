import {
  BlossomBlueprint,
  PetalState,
  Pigment,
  PigmentId,
  SolarPhaseInfo,
  SolsticeTrivia,
} from '../types/xiaoHan';

import scrollBackdropUrl from '../assets/images/xuan_scroll_backdrop_1797575657118.jpg';

export const SCROLL_BACKDROP_SRC = scrollBackdropUrl;

export const PIGMENTS: Pigment[] = [
  {
    id: 'red',
    name: 'Crimson Red',
    weatherLabel: 'Red',
    weatherShort: 'Red',
    hex: '#DF3B3F',
    darkHex: '#A61E24',
    highlightHex: '#F98386',
    strokeHex: '#87181D',
    description: 'Bright crimson plum red',
  },
  {
    id: 'pink',
    name: 'Blossom Pink',
    weatherLabel: 'Pink',
    weatherShort: 'Pink',
    hex: '#EE7CA5',
    darkHex: '#C24A75',
    highlightHex: '#FDC2D7',
    strokeHex: '#943054',
    description: 'Fresh plum-blossom pink',
  },
  {
    id: 'yellow',
    name: 'Sunny Yellow',
    weatherLabel: 'Yellow',
    weatherShort: 'Yellow',
    hex: '#EFC034',
    darkHex: '#BF8E10',
    highlightHex: '#FCE68A',
    strokeHex: '#8E6608',
    description: 'Warm golden wintersweet yellow',
  },
  {
    id: 'purple',
    name: 'Orchid Purple',
    weatherLabel: 'Purple',
    weatherShort: 'Purple',
    hex: '#9A6AD1',
    darkHex: '#693E9C',
    highlightHex: '#CCB0EF',
    strokeHex: '#4E2B78',
    description: 'Luminous orchid lavender purple',
  },
  {
    id: 'white',
    name: 'Pure White',
    weatherLabel: 'White',
    weatherShort: 'White',
    hex: '#FCFAF5',
    darkHex: '#E0D9CC',
    highlightHex: '#FFFFFF',
    strokeHex: '#A39988',
    description: 'Crisp snow-plum pure white',
  },
];

export const LEGACY_PIGMENT_MAP: Record<string, PigmentId> = {
  red: 'red',
  pink: 'pink',
  yellow: 'yellow',
  purple: 'purple',
  white: 'white',
  cinnabar: 'red',
  indigo: 'purple',
  ochre: 'yellow',
  cyan: 'pink',
  frost: 'white',
};

export const PIGMENT_MAP: Record<PigmentId, Pigment> = PIGMENTS.reduce(
  (acc, pigment) => {
    acc[pigment.id] = pigment;
    return acc;
  },
  {} as Record<PigmentId, Pigment>
);

export const NINE_NAMES = [
  '1st Nine',
  '2nd Nine',
  '3rd Nine',
  '4th Nine',
  '5th Nine',
  '6th Nine',
  '7th Nine',
  '8th Nine',
  '9th Nine',
];

export const NINE_VERSES: string[] = [
  '1st & 2nd Nine – keep your hands tucked warm',
  '1st & 2nd Nine – the winter chill settles in',
  '3rd & 4th Nine – walk across the solid ice',
  '3rd & 4th Nine – deepest frost of the season',
  '5th & 6th Nine – spot young willows along the river',
  '5th & 6th Nine – early sap stirs beneath the bark',
  '7th Nine – river ice begins to thaw',
  '8th Nine – swallows return from the south',
  '9th Nine plus one more – oxen plow the spring fields',
];

export const WINTER_SOLSTICE_TRIVIA: SolsticeTrivia[] = [
  {
    blossomIndex: 0,
    nineLabel: '1st Nine',
    title: 'Counting 81 Days to Spring',
    fact: 'Beginning on the Winter Solstice (Dongzhi), families in China\'s Ming and Qing dynasties hung a scroll of plum blossoms – nine flowers with nine uncolored petals each. Filling in one petal a day, they counted down 81 days until winter gave way to spring.',
  },
  {
    blossomIndex: 1,
    nineLabel: '2nd Nine',
    title: 'Longest Night, Returning Light',
    fact: 'The Winter Solstice marks the shortest day and longest night of the year in the Northern Hemisphere – celebrated in ancient China as the moment yang energy (warmth and light) begins to return.',
  },
  {
    blossomIndex: 2,
    nineLabel: '3rd Nine',
    title: 'A Painted Weather Diary',
    fact: 'Folk verses taught a shading code for each petal – top for cloudy, bottom for sunny, left for windy, right for rainy, and center for snowy days – turning the Nine-Nine scroll into a lyrical winter weather log.',
  },
  {
    blossomIndex: 3,
    nineLabel: '4th Nine',
    title: 'One of the Three Friends of Winter',
    fact: 'Plum blossoms bloom bravely amidst frost and snow. Together with pine and bamboo, they form the "Three Friends of Winter," symbolizing resilience and quiet hope.',
  },
  {
    blossomIndex: 4,
    nineLabel: '5th Nine',
    title: 'Dumplings North, Tangyuan South',
    fact: 'On Winter Solstice evening, families in northern China gather over warm dumplings (jiaozi), while southern households share sweet glutinous rice balls (tangyuan) symbolizing reunion.',
  },
  {
    blossomIndex: 5,
    nineLabel: '6th Nine',
    title: 'The Nine-Nine Folk Song',
    fact: 'Starting on the Winter Solstice itself, each "Nine" spans nine days. Farmers sang the Nine-Nine Song from memory to track when rivers would thaw in the 7th Nine and swallows would return in the 8th Nine.',
  },
  {
    blossomIndex: 6,
    nineLabel: '7th Nine',
    title: 'The 81-Stroke Calligraphy Scroll',
    fact: 'Alongside plum diagrams, scholars practiced a 9-character verse where every traditional character contained exactly 9 strokes – filling in one brush stroke each morning for 81 days.',
  },
  {
    blossomIndex: 7,
    nineLabel: '8th Nine',
    title: '"Dongzhi is as Grand as New Year"',
    fact: 'In imperial and folk tradition alike, the Winter Solstice rivaled Chinese New Year in importance, celebrated with ancestral offerings, steaming mutton stew, and wishes for peaceful days ahead.',
  },
  {
    blossomIndex: 8,
    nineLabel: '9th Nine',
    title: 'Petals Complete, Spring Awakens',
    fact: 'When all 81 petals are finally colored in at the end of the 9th Nine, winter cold yields to warm soil and spring plowing – bringing the painted winter plum branch into full bloom.',
  },
];

/**
 * 9 blossoms arranged organically along an S-curved aged plum branch inside the Xuan paper scroll.
 * Coordinates (nx, ny) are normalized 0..1 within the blank Xuan paper rectangle.
 */
export const BLOSSOM_BLUEPRINTS: BlossomBlueprint[] = [
  {
    id: 0,
    nineLabel: '1st Nine',
    nx: 0.19,
    ny: 0.44,
    radiusScale: 0.088,
    rotationOffset: -0.22,
    branchAttach: { nx: 0.21, ny: 0.54 },
  },
  {
    id: 1,
    nineLabel: '2nd Nine',
    nx: 0.28,
    ny: 0.72,
    radiusScale: 0.084,
    rotationOffset: 0.14,
    branchAttach: { nx: 0.25, ny: 0.63 },
  },
  {
    id: 2,
    nineLabel: '3rd Nine',
    nx: 0.36,
    ny: 0.33,
    radiusScale: 0.092,
    rotationOffset: 0.42,
    branchAttach: { nx: 0.35, ny: 0.45 },
  },
  {
    id: 3,
    nineLabel: '4th Nine',
    nx: 0.44,
    ny: 0.64,
    radiusScale: 0.086,
    rotationOffset: -0.35,
    branchAttach: { nx: 0.42, ny: 0.54 },
  },
  {
    id: 4,
    nineLabel: '5th Nine',
    nx: 0.52,
    ny: 0.41,
    radiusScale: 0.094,
    rotationOffset: 0.08,
    branchAttach: { nx: 0.51, ny: 0.52 },
  },
  {
    id: 5,
    nineLabel: '6th Nine',
    nx: 0.60,
    ny: 0.71,
    radiusScale: 0.085,
    rotationOffset: 0.51,
    branchAttach: { nx: 0.58, ny: 0.60 },
  },
  {
    id: 6,
    nineLabel: '7th Nine',
    nx: 0.66,
    ny: 0.30,
    radiusScale: 0.09,
    rotationOffset: -0.18,
    branchAttach: { nx: 0.65, ny: 0.42 },
  },
  {
    id: 7,
    nineLabel: '8th Nine',
    nx: 0.76,
    ny: 0.56,
    radiusScale: 0.088,
    rotationOffset: 0.29,
    branchAttach: { nx: 0.72, ny: 0.49 },
  },
  {
    id: 8,
    nineLabel: '9th Nine',
    nx: 0.82,
    ny: 0.31,
    radiusScale: 0.092,
    rotationOffset: -0.44,
    branchAttach: { nx: 0.78, ny: 0.39 },
  },
];

/**
 * Vertical hanging-scroll (立轴) coordinates for mobile portrait viewports
 * so every blossom and petal stays spacious and easily tappable with fingers.
 */
export const PORTRAIT_BLOSSOM_BLUEPRINTS: BlossomBlueprint[] = [
  {
    id: 0,
    nineLabel: '1st Nine',
    nx: 0.65,
    ny: 0.135,
    radiusScale: 0.145,
    rotationOffset: -0.22,
    branchAttach: { nx: 0.56, ny: 0.195 },
  },
  {
    id: 1,
    nineLabel: '2nd Nine',
    nx: 0.35,
    ny: 0.255,
    radiusScale: 0.14,
    rotationOffset: 0.14,
    branchAttach: { nx: 0.45, ny: 0.30 },
  },
  {
    id: 2,
    nineLabel: '3rd Nine',
    nx: 0.72,
    ny: 0.325,
    radiusScale: 0.145,
    rotationOffset: 0.42,
    branchAttach: { nx: 0.59, ny: 0.365 },
  },
  {
    id: 3,
    nineLabel: '4th Nine',
    nx: 0.29,
    ny: 0.435,
    radiusScale: 0.142,
    rotationOffset: -0.35,
    branchAttach: { nx: 0.43, ny: 0.455 },
  },
  {
    id: 4,
    nineLabel: '5th Nine',
    nx: 0.71,
    ny: 0.515,
    radiusScale: 0.148,
    rotationOffset: 0.08,
    branchAttach: { nx: 0.57, ny: 0.54 },
  },
  {
    id: 5,
    nineLabel: '6th Nine',
    nx: 0.29,
    ny: 0.615,
    radiusScale: 0.14,
    rotationOffset: 0.51,
    branchAttach: { nx: 0.42, ny: 0.635 },
  },
  {
    id: 6,
    nineLabel: '7th Nine',
    nx: 0.71,
    ny: 0.70,
    radiusScale: 0.144,
    rotationOffset: -0.18,
    branchAttach: { nx: 0.58, ny: 0.72 },
  },
  {
    id: 7,
    nineLabel: '8th Nine',
    nx: 0.32,
    ny: 0.795,
    radiusScale: 0.142,
    rotationOffset: 0.29,
    branchAttach: { nx: 0.44, ny: 0.785 },
  },
  {
    id: 8,
    nineLabel: '9th Nine',
    nx: 0.66,
    ny: 0.855,
    radiusScale: 0.14,
    rotationOffset: -0.44,
    branchAttach: { nx: 0.55, ny: 0.82 },
  },
];

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createInitialPetals(): PetalState[] {
  const petals: PetalState[] = [];
  for (let b = 0; b < BLOSSOM_BLUEPRINTS.length; b++) {
    const bp = BLOSSOM_BLUEPRINTS[b];
    for (let p = 0; p < 9; p++) {
      const id = b * 9 + p;
      const baseAngle = bp.rotationOffset + (p * Math.PI * 2) / 9;
      const angleJitter = (seededUnit(id + 11) - 0.5) * 0.06;
      const lengthScale = 0.94 + seededUnit(id + 37) * 0.13;
      const widthScale = 0.93 + seededUnit(id + 73) * 0.14;
      petals.push({
        id,
        blossomIndex: b,
        petalIndex: p,
        angle: baseAngle + angleJitter,
        lengthScale,
        widthScale,
        coloredBy: null,
        paintedAt: 0,
        bloomProgress: 0,
        spreadOrigin: { x: 0, y: 0 },
      });
    }
  }
  return petals;
}

export function getSolarPhaseInfo(paintedCount: number): SolarPhaseInfo {
  const clamped = Math.max(0, Math.min(81, paintedCount));
  const currentDay = Math.min(81, clamped === 0 ? 1 : clamped);
  const nineIndex = Math.min(8, Math.floor((currentDay - 1) / 9));
  return {
    nineIndex,
    nineName: NINE_NAMES[nineIndex],
    verse: NINE_VERSES[nineIndex],
    paintedCount: clamped,
    currentDay,
  };
}
