export type BetType =
  | 'pass' | 'dont-pass'
  | 'come' | 'dont-come'
  | 'pass-odds' | 'dont-pass-odds'
  | 'come-odds' | 'dont-come-odds'
  | 'place-4' | 'place-5' | 'place-6' | 'place-8' | 'place-9' | 'place-10'
  | 'buy-4' | 'buy-5' | 'buy-6' | 'buy-8' | 'buy-9' | 'buy-10'
  | 'field'
  | 'any-7' | 'any-craps'
  | 'hard-4' | 'hard-6' | 'hard-8' | 'hard-10'
  | 'yo' | 'aces' | 'ace-deuce' | 'boxcars'
  | 'big-6' | 'big-8'
  | 'horn';

export interface Bet {
  type: BetType;
  amount: number;
  point?: number; // for come/don't-come bets that have traveled to a number
}

export interface DiceRoll {
  die1: number;
  die2: number;
  total: number;
  isHard: boolean;
}

export type GamePhase = 'come-out' | 'point';

export interface GameState {
  phase: GamePhase;
  point: number | null;
  bets: Bet[];
  bankroll: number;
}

export type BetOutcome = 'win' | 'lose' | 'push' | 'active';

export interface BetResult {
  bet: Bet;
  outcome: BetOutcome;
  payout: number; // net payout (positive = player wins, 0 = push, negative = loss which is -amount)
  description: string;
}

export type GameMode = 'menu' | 'player' | 'dealer' | 'free';

export type LineStyle = '' | 'dim' | 'info' | 'success' | 'error' | 'warn' | 'gold' | 'header-line' | 'accent' | 'bold' | 'table';
