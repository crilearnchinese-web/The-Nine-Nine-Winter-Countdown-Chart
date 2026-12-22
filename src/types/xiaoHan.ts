export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'SPRING_ARRIVED';

export type PigmentId = 'red' | 'pink' | 'yellow' | 'purple' | 'white';

export type GestureKind = 'NONE' | 'POINT' | 'PINCH' | 'VICTORY' | 'OPEN_PALM' | 'FIST';

export type InputSource = 'CAMERA' | 'POINTER';

export interface Pigment {
  id: PigmentId;
  name: string;
  weatherLabel: string;
  weatherShort: string;
  hex: string;
  darkHex: string;
  highlightHex: string;
  strokeHex: string;
  description: string;
}

export interface PetalState {
  id: number; // 0..80
  blossomIndex: number; // 0..8
  petalIndex: number; // 0..8
  angle: number;
  lengthScale: number;
  widthScale: number;
  coloredBy: PigmentId | null;
  paintedAt: number;
  bloomProgress: number; // 0..1 animation
  spreadOrigin: { x: number; y: number }; // normalized offset inside petal
}

export interface BlossomBlueprint {
  id: number;
  nineLabel: string;
  nx: number; // 0..1 inside Xuan paper
  ny: number; // 0..1 inside Xuan paper
  radiusScale: number;
  rotationOffset: number;
  branchAttach: { nx: number; ny: number };
}

export interface Particle {
  kind: 'snow' | 'ink' | 'springPetal' | 'goldMote';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
  pinching: boolean;
  color: string;
}

export interface SolarPhaseInfo {
  nineIndex: number;
  nineName: string;
  verse: string;
  paintedCount: number;
  currentDay: number;
}

export interface SolsticeTrivia {
  blossomIndex: number;
  nineLabel: string;
  title: string;
  fact: string;
}
