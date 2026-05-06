export interface Point {
  x: number;
  y: number;
}

export interface SnowParticle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  opacity: number;
}

export enum DetectionStatus {
  LOADING = 'LOADING',
  active = 'ACTIVE',
  ERROR = 'ERROR',
}