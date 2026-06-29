import { Bet, BetType, BetResult, DiceRoll, GamePhase } from './types';

// ── Dice ──

export function rollDice(): DiceRoll {
  const die1 = Math.floor(Math.random() * 6) + 1;
  const die2 = Math.floor(Math.random() * 6) + 1;
  return { die1, die2, total: die1 + die2, isHard: die1 === die2 };
}

export function makeDice(die1: number, die2: number): DiceRoll {
  return { die1, die2, total: die1 + die2, isHard: die1 === die2 };
}

export function formatDice(roll: DiceRoll): string {
  const faces = ['', '\u2680', '\u2681', '\u2682', '\u2683', '\u2684', '\u2685'];
  return `${faces[roll.die1]} ${faces[roll.die2]}  (${roll.die1}+${roll.die2}=${roll.total})`;
}

// ── Payout tables ──

// True odds payouts (for odds bets behind pass/come)
const TRUE_ODDS: Record<number, [number, number]> = {
  4: [2, 1], 10: [2, 1],
  5: [3, 2], 9: [3, 2],
  6: [6, 5], 8: [6, 5],
};

// Lay odds (for don't pass/don't come odds) — inverted true odds
const LAY_ODDS: Record<number, [number, number]> = {
  4: [1, 2], 10: [1, 2],
  5: [2, 3], 9: [2, 3],
  6: [5, 6], 8: [5, 6],
};

// Place bet payouts
const PLACE_PAYS: Record<number, [number, number]> = {
  4: [9, 5], 10: [9, 5],
  5: [7, 5], 9: [7, 5],
  6: [7, 6], 8: [7, 6],
};

// Buy bet payouts (true odds minus 5% vig — we pay true odds then deduct vig on collect)
// Actually for simplicity we just pay true odds; buy bets pay true odds
const BUY_PAYS = TRUE_ODDS;

function payRatio(amount: number, pays: [number, number]): number {
  return Math.floor((amount * pays[0]) / pays[1]);
}

// ── Bet info ──

export const BET_NAMES: Record<BetType, string> = {
  'pass': 'Pass Line',
  'dont-pass': "Don't Pass",
  'come': 'Come',
  'dont-come': "Don't Come",
  'pass-odds': 'Pass Odds',
  'dont-pass-odds': "Don't Pass Odds",
  'come-odds': 'Come Odds',
  'dont-come-odds': "Don't Come Odds",
  'place-4': 'Place 4', 'place-5': 'Place 5', 'place-6': 'Place 6',
  'place-8': 'Place 8', 'place-9': 'Place 9', 'place-10': 'Place 10',
  'buy-4': 'Buy 4', 'buy-5': 'Buy 5', 'buy-6': 'Buy 6',
  'buy-8': 'Buy 8', 'buy-9': 'Buy 9', 'buy-10': 'Buy 10',
  'field': 'Field',
  'any-7': 'Any 7',
  'any-craps': 'Any Craps',
  'hard-4': 'Hard 4', 'hard-6': 'Hard 6', 'hard-8': 'Hard 8', 'hard-10': 'Hard 10',
  'yo': 'Yo (11)',
  'aces': 'Aces (2)',
  'ace-deuce': 'Ace-Deuce (3)',
  'boxcars': 'Boxcars (12)',
  'big-6': 'Big 6', 'big-8': 'Big 8',
  'horn': 'Horn',
};

export function betName(bet: Bet): string {
  let name = BET_NAMES[bet.type];
  if ((bet.type === 'come' || bet.type === 'dont-come' || bet.type === 'come-odds' || bet.type === 'dont-come-odds') && bet.point) {
    name += ` (${bet.point})`;
  }
  return name;
}

// What bets are valid on the come-out roll
export function validComeOutBets(): BetType[] {
  return [
    'pass', 'dont-pass', 'field',
    'any-7', 'any-craps', 'yo', 'aces', 'ace-deuce', 'boxcars', 'horn',
    'big-6', 'big-8',
  ];
}

// What bets are valid during the point phase
export function validPointBets(): BetType[] {
  return [
    'come', 'dont-come', 'field',
    'pass-odds', 'dont-pass-odds',
    'place-4', 'place-5', 'place-6', 'place-8', 'place-9', 'place-10',
    'buy-4', 'buy-5', 'buy-6', 'buy-8', 'buy-9', 'buy-10',
    'any-7', 'any-craps', 'yo', 'aces', 'ace-deuce', 'boxcars', 'horn',
    'hard-4', 'hard-6', 'hard-8', 'hard-10',
    'big-6', 'big-8',
  ];
}

// Is this a one-roll (proposition) bet?
export function isOneRoll(type: BetType): boolean {
  return ['field', 'any-7', 'any-craps', 'yo', 'aces', 'ace-deuce', 'boxcars', 'horn'].includes(type);
}

// Is a bet working on the come-out roll? By default these are OFF:
// Place, Buy, Hardways, Come Odds, Don't Come Odds
const OFF_ON_COME_OUT: Set<string> = new Set([
  'place-4', 'place-5', 'place-6', 'place-8', 'place-9', 'place-10',
  'buy-4', 'buy-5', 'buy-6', 'buy-8', 'buy-9', 'buy-10',
  'hard-4', 'hard-6', 'hard-8', 'hard-10',
  'come-odds', 'dont-come-odds',
]);

export function isOffOnComeOut(type: BetType): boolean {
  return OFF_ON_COME_OUT.has(type);
}

// ── Resolve bets ──

export function resolveBets(bets: Bet[], roll: DiceRoll, phase: GamePhase, point: number | null): BetResult[] {
  const results: BetResult[] = [];

  for (const bet of bets) {
    const r = resolveBet(bet, roll, phase, point);
    if (r) results.push(r);
  }

  return results;
}

function resolveBet(bet: Bet, roll: DiceRoll, phase: GamePhase, point: number | null): BetResult | null {
  // Bets that are OFF on the come-out don't resolve
  if (phase === 'come-out' && isOffOnComeOut(bet.type)) return null;

  const t = roll.total;

  switch (bet.type) {
    // ── Pass Line ──
    case 'pass': {
      if (phase === 'come-out') {
        if (t === 7 || t === 11) return win(bet, bet.amount, 'Natural! Pass wins');
        if (t === 2 || t === 3 || t === 12) return lose(bet, 'Craps! Pass loses');
        return null; // point established, bet stays
      } else {
        if (t === point) return win(bet, bet.amount, `Point ${point} hit! Pass wins`);
        if (t === 7) return lose(bet, 'Seven out! Pass loses');
        return null;
      }
    }

    // ── Don't Pass ──
    case 'dont-pass': {
      if (phase === 'come-out') {
        if (t === 2 || t === 3) return win(bet, bet.amount, "Craps! Don't Pass wins");
        if (t === 12) return push(bet, "12 — Don't Pass pushes (bar 12)");
        if (t === 7 || t === 11) return lose(bet, "Natural! Don't Pass loses");
        return null;
      } else {
        if (t === 7) return win(bet, bet.amount, "Seven out! Don't Pass wins");
        if (t === point) return lose(bet, `Point ${point} hit! Don't Pass loses`);
        return null;
      }
    }

    // ── Pass Odds ──
    case 'pass-odds': {
      if (phase !== 'point' || !point) return null;
      if (t === point) {
        const payout = payRatio(bet.amount, TRUE_ODDS[point]);
        return win(bet, payout, `Point hit! Odds pay ${TRUE_ODDS[point][0]}:${TRUE_ODDS[point][1]}`);
      }
      if (t === 7) return lose(bet, 'Seven out! Odds lose');
      return null;
    }

    // ── Don't Pass Odds ──
    case 'dont-pass-odds': {
      if (phase !== 'point' || !point) return null;
      if (t === 7) {
        const payout = payRatio(bet.amount, LAY_ODDS[point]);
        return win(bet, payout, `Seven out! Lay odds pay ${LAY_ODDS[point][0]}:${LAY_ODDS[point][1]}`);
      }
      if (t === point) return lose(bet, `Point hit! Don't Pass Odds lose`);
      return null;
    }

    // ── Come ──
    case 'come': {
      if (bet.point) {
        // Already on a number
        if (t === bet.point) return win(bet, bet.amount, `Come point ${bet.point} hit! Come wins`);
        if (t === 7) return lose(bet, 'Seven out! Come loses');
        return null;
      } else {
        // First roll for this come bet
        if (t === 7 || t === 11) return win(bet, bet.amount, 'Natural! Come wins');
        if (t === 2 || t === 3 || t === 12) return lose(bet, 'Craps! Come loses');
        // Travels to number — don't resolve, just mark
        return null;
      }
    }

    // ── Don't Come ──
    case 'dont-come': {
      if (bet.point) {
        if (t === 7) return win(bet, bet.amount, `Seven out! Don't Come wins`);
        if (t === bet.point) return lose(bet, `Don't Come point ${bet.point} hit! Don't Come loses`);
        return null;
      } else {
        if (t === 2 || t === 3) return win(bet, bet.amount, "Craps! Don't Come wins");
        if (t === 12) return push(bet, "12 — Don't Come pushes (bar 12)");
        if (t === 7 || t === 11) return lose(bet, "Natural! Don't Come loses");
        return null;
      }
    }

    // ── Come Odds ──
    case 'come-odds': {
      if (!bet.point) return null;
      if (t === bet.point) {
        const payout = payRatio(bet.amount, TRUE_ODDS[bet.point]);
        return win(bet, payout, `Come point hit! Odds pay ${TRUE_ODDS[bet.point][0]}:${TRUE_ODDS[bet.point][1]}`);
      }
      if (t === 7) return lose(bet, 'Seven out! Come Odds lose');
      return null;
    }

    // ── Don't Come Odds ──
    case 'dont-come-odds': {
      if (!bet.point) return null;
      if (t === 7) {
        const payout = payRatio(bet.amount, LAY_ODDS[bet.point]);
        return win(bet, payout, `Seven out! Don't Come Odds pay`);
      }
      if (t === bet.point) return lose(bet, "Point hit! Don't Come Odds lose");
      return null;
    }

    // ── Place bets ──
    case 'place-4': case 'place-5': case 'place-6':
    case 'place-8': case 'place-9': case 'place-10': {
      const num = parseInt(bet.type.split('-')[1]);
      if (t === num) {
        const payout = payRatio(bet.amount, PLACE_PAYS[num]);
        return win(bet, payout, `Place ${num} wins! Pays ${PLACE_PAYS[num][0]}:${PLACE_PAYS[num][1]}`);
      }
      if (t === 7) return lose(bet, `Seven out! Place ${num} loses`);
      return null;
    }

    // ── Buy bets (true odds, 5% vig on win) ──
    case 'buy-4': case 'buy-5': case 'buy-6':
    case 'buy-8': case 'buy-9': case 'buy-10': {
      const num = parseInt(bet.type.split('-')[1]);
      if (t === num) {
        const grossPayout = payRatio(bet.amount, BUY_PAYS[num]);
        const vig = Math.max(1, Math.floor(grossPayout * 0.05));
        const payout = grossPayout - vig;
        return win(bet, payout, `Buy ${num} wins! True odds minus 5% vig`);
      }
      if (t === 7) return lose(bet, `Seven out! Buy ${num} loses`);
      return null;
    }

    // ── Field ──
    case 'field': {
      if (t === 2) return win(bet, bet.amount * 2, 'Field 2 — pays 2:1');
      if (t === 12) return win(bet, bet.amount * 3, 'Field 12 — pays 3:1');
      if ([3, 4, 9, 10, 11].includes(t)) return win(bet, bet.amount, 'Field wins — pays 1:1');
      return lose(bet, 'Field loses');
    }

    // ── Any 7 ──
    case 'any-7': {
      if (t === 7) return win(bet, bet.amount * 4, 'Any 7 wins! Pays 4:1');
      return lose(bet, 'Any 7 loses');
    }

    // ── Any Craps ──
    case 'any-craps': {
      if (t === 2 || t === 3 || t === 12) return win(bet, bet.amount * 7, 'Any Craps wins! Pays 7:1');
      return lose(bet, 'Any Craps loses');
    }

    // ── Hardways ──
    case 'hard-4': case 'hard-6': case 'hard-8': case 'hard-10': {
      const num = parseInt(bet.type.split('-')[1]);
      if (t === num && roll.isHard) {
        const pay = (num === 4 || num === 10) ? 7 : 9;
        return win(bet, bet.amount * pay, `Hard ${num}! Pays ${pay}:1`);
      }
      if (t === 7 || (t === num && !roll.isHard)) {
        return lose(bet, t === 7 ? `Seven out! Hard ${num} loses` : `Easy ${num} — Hard ${num} loses`);
      }
      return null; // stays up
    }

    // ── Proposition one-rolls ──
    case 'yo': {
      if (t === 11) return win(bet, bet.amount * 15, 'Yo eleven! Pays 15:1');
      return lose(bet, 'Yo loses');
    }
    case 'aces': {
      if (t === 2) return win(bet, bet.amount * 30, 'Aces! Pays 30:1');
      return lose(bet, 'Aces loses');
    }
    case 'ace-deuce': {
      if (t === 3) return win(bet, bet.amount * 15, 'Ace-Deuce! Pays 15:1');
      return lose(bet, 'Ace-Deuce loses');
    }
    case 'boxcars': {
      if (t === 12) return win(bet, bet.amount * 30, 'Boxcars! Pays 30:1');
      return lose(bet, 'Boxcars loses');
    }

    // ── Big 6 / Big 8 ──
    case 'big-6': {
      if (t === 6) return win(bet, bet.amount, 'Big 6 wins! Pays 1:1');
      if (t === 7) return lose(bet, 'Seven out! Big 6 loses');
      return null;
    }
    case 'big-8': {
      if (t === 8) return win(bet, bet.amount, 'Big 8 wins! Pays 1:1');
      if (t === 7) return lose(bet, 'Seven out! Big 8 loses');
      return null;
    }

    // ── Horn (split across 2, 3, 11, 12) ──
    case 'horn': {
      const unit = Math.floor(bet.amount / 4);
      if (t === 2) return win(bet, unit * 30 - (bet.amount - unit), `Horn — Aces! Net win on $${bet.amount}`);
      if (t === 12) return win(bet, unit * 30 - (bet.amount - unit), `Horn — Boxcars! Net win on $${bet.amount}`);
      if (t === 3) return win(bet, unit * 15 - (bet.amount - unit), `Horn — Ace-deuce! Net win on $${bet.amount}`);
      if (t === 11) return win(bet, unit * 15 - (bet.amount - unit), `Horn — Yo! Net win on $${bet.amount}`);
      return lose(bet, 'Horn loses');
    }
  }
}

function win(bet: Bet, payout: number, description: string): BetResult {
  return { bet, outcome: 'win', payout, description };
}

function lose(bet: Bet, description: string): BetResult {
  return { bet, outcome: 'lose', payout: -bet.amount, description };
}

function push(bet: Bet, description: string): BetResult {
  return { bet, outcome: 'push', payout: 0, description };
}

// ── Come bet travel logic ──
// After a roll, unestablished come/don't-come bets that didn't win or lose
// need to travel to the rolled number as their point.
export function travelComeBets(bets: Bet[], roll: DiceRoll, results: BetResult[]): void {
  const resolvedBets = new Set(results.map(r => r.bet));
  const pointNumbers = [4, 5, 6, 8, 9, 10];

  for (const bet of bets) {
    if (resolvedBets.has(bet)) continue;
    if ((bet.type === 'come' || bet.type === 'dont-come') && !bet.point && pointNumbers.includes(roll.total)) {
      bet.point = roll.total;
    }
  }
}

// ── Calculate correct payout for dealer mode ──
export function calculateCorrectPayout(bet: Bet, roll: DiceRoll, phase: GamePhase, point: number | null): BetResult | null {
  return resolveBet(bet, roll, phase, point);
}

// ── Payout reference table for free mode ──
export function getPayoutTable(): string[] {
  return [
    'BET                    PAYS         HOUSE EDGE',
    '─────────────────────────────────────────────────',
    'Pass Line              1:1          1.41%',
    "Don't Pass             1:1          1.36%",
    'Come                   1:1          1.41%',
    "Don't Come             1:1          1.36%",
    'Pass/Come Odds 4/10    2:1          0%',
    'Pass/Come Odds 5/9     3:2          0%',
    'Pass/Come Odds 6/8     6:5          0%',
    "Don't Odds 4/10        1:2          0%",
    "Don't Odds 5/9         2:3          0%",
    "Don't Odds 6/8         5:6          0%",
    'Place 4/10             9:5          6.67%',
    'Place 5/9              7:5          4.00%',
    'Place 6/8              7:6          1.52%',
    'Buy 4/10               2:1 - 5%vig  4.76%',
    'Field (2 pays 2:1, 12 pays 3:1)     5.56%',
    'Any 7                  4:1          16.67%',
    'Any Craps              7:1          11.11%',
    'Hard 4/10              7:1          11.11%',
    'Hard 6/8               9:1          9.09%',
    'Yo (11)                15:1         11.11%',
    'Aces (2)               30:1         13.89%',
    'Ace-Deuce (3)          15:1         11.11%',
    'Boxcars (12)           30:1         13.89%',
    'Big 6/8                1:1          9.09%',
    'Horn (split 4 ways)    varies       12.5%',
  ];
}
