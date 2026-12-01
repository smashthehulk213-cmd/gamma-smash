export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  distance: number;
  speedKmh: number;
  thanosPursuing: boolean;
  stumbleActive: boolean;
  gammaCharge: number; // 0..100
  gammaSurgeActive: boolean;
  gammaSurgeRemaining: number; // seconds
  energyBoostActive: boolean;
  boostBannerText: string | null;
  obstaclesSmashed: number;
  coresCollected: number;
  isNewBest: boolean;
  webglError: string | null;
}

export type LaneIndex = -1 | 0 | 1;
