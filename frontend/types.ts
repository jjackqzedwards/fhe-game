export enum GameMode {
  ODD_EVEN = 'ODD_EVEN',
  BIG_SMALL = 'BIG_SMALL'
}

export enum BetOption {
  ODD = 'ODD',
  EVEN = 'EVEN',
  BIG = 'BIG',
  SMALL = 'SMALL'
}

export enum GameState {
  IDLE = 'IDLE',
  BETTING = 'BETTING',
  SPINNING = 'SPINNING',
  DECRYPTING = 'DECRYPTING', // Waiting for API
  STOPPING = 'STOPPING',     // Decelerating
  RESULT = 'RESULT'
}

export interface GameResult {
  number: number;
  message: string;
  isWin: boolean;
  betAmount?: number; // Ticket price (in ETH)
  winAmount?: number; // Winning amount (in ETH)
  claimed?: boolean; // Whether winnings have been claimed
}

export interface SpinConfiguration {
  duration: number; // ms
  targetNumber: number;
}
