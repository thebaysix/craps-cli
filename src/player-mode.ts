import { Bet, BetType, GamePhase } from './types';
import {
  rollDice, betName, resolveBets, travelComeBets,
  validComeOutBets, validPointBets, isOneRoll, BET_NAMES, getPayoutTable,
} from './engine';
import { print, printBlank, printSeparator, setStatus, getInput, setPrompt, animateDiceRoll, delay } from './ui';

const STARTING_BANKROLL = 1000;

interface PlayerState {
  phase: GamePhase;
  point: number | null;
  bets: Bet[];
  bankroll: number;
  running: boolean;
}

export async function runPlayerMode(): Promise<void> {
  const state: PlayerState = {
    phase: 'come-out',
    point: null,
    bets: [],
    bankroll: STARTING_BANKROLL,
    running: true,
  };

  printSeparator();
  print('  PLAYER MODE', 'header-line');
  print(`  Starting bankroll: $${state.bankroll}`, 'info');
  print('  Type "help" for commands, "quit" to exit', 'dim');
  printSeparator();
  printBlank();

  while (state.running && (state.bankroll > 0 || state.bets.length > 0)) {
    updateStatus(state);
    printPhaseHeader(state);

    const cmd = await getInput(`[${state.phase === 'come-out' ? 'COME-OUT' : `POINT:${state.point}`}] >`);
    const parts = cmd.toLowerCase().split(/\s+/);
    const action = parts[0];

    if (action === 'quit' || action === 'q') {
      state.running = false;
      break;
    }

    switch (action) {
      case 'help': case 'h':
        showHelp(state);
        break;
      case 'roll': case 'r':
        await doRoll(state);
        break;
      case 'bet': case 'b':
        placeBet(state, parts.slice(1));
        break;
      case 'bets':
        showActiveBets(state);
        break;
      case 'table': case 't':
        showPayouts();
        break;
      case 'bank':
        print(`Bankroll: $${state.bankroll}`, 'gold');
        break;
      default:
        print(`Unknown command: "${action}". Type "help" for commands.`, 'error');
    }
  }

  printBlank();
  printSeparator();
  if (state.bankroll <= 0) {
    print('  BUSTED! You ran out of money.', 'error');
  } else {
    print(`  Final bankroll: $${state.bankroll}`, state.bankroll >= STARTING_BANKROLL ? 'success' : 'warn');
    const diff = state.bankroll - STARTING_BANKROLL;
    print(`  Net: ${diff >= 0 ? '+' : ''}$${diff}`, diff >= 0 ? 'success' : 'error');
  }
  printSeparator();
}

function printPhaseHeader(state: PlayerState) {
  if (state.phase === 'come-out') {
    print('── Come-Out Roll ──', 'accent');
  }
}

function updateStatus(state: PlayerState) {
  setStatus(
    'Player',
    state.phase === 'come-out' ? 'Come-Out' : 'Point',
    state.point !== null ? String(state.point) : 'OFF',
    `$${state.bankroll}`
  );
}

function showHelp(state: PlayerState) {
  printBlank();
  print('COMMANDS:', 'header-line');
  print('  bet <type> <amount>  — Place a bet', 'info');
  print('  roll / r             — Roll the dice', 'info');
  print('  bets                 — Show active bets', 'info');
  print('  table / t            — Show payout table', 'info');
  print('  bank                 — Show bankroll', 'info');
  print('  quit / q             — Exit player mode', 'info');
  printBlank();
  print('AVAILABLE BETS:', 'header-line');
  const available = state.phase === 'come-out' ? validComeOutBets() : validPointBets();
  for (const b of available) {
    print(`  ${b.padEnd(18)} ${BET_NAMES[b]}`, 'table');
  }
  printBlank();
}

function placeBet(state: PlayerState, args: string[]) {
  if (args.length < 2) {
    print('Usage: bet <type> <amount>  (e.g., "bet pass 25")', 'warn');
    return;
  }

  const betType = args[0] as BetType;
  const amount = parseInt(args[1], 10);

  if (!BET_NAMES[betType]) {
    print(`Unknown bet type: "${betType}". Type "help" to see available bets.`, 'error');
    return;
  }

  const available = state.phase === 'come-out' ? validComeOutBets() : validPointBets();
  if (!available.includes(betType)) {
    print(`Can't place ${BET_NAMES[betType]} during ${state.phase === 'come-out' ? 'come-out' : 'point'} phase.`, 'error');
    return;
  }

  if (isNaN(amount) || amount <= 0) {
    print('Bet amount must be a positive number.', 'error');
    return;
  }

  if (amount > state.bankroll) {
    print(`Not enough funds. Bankroll: $${state.bankroll}`, 'error');
    return;
  }

  // Odds bets require a flat bet
  if (betType === 'pass-odds') {
    if (!state.bets.find(b => b.type === 'pass') || state.phase !== 'point') {
      print('Must have a Pass Line bet and be in point phase to place odds.', 'error');
      return;
    }
  }
  if (betType === 'dont-pass-odds') {
    if (!state.bets.find(b => b.type === 'dont-pass') || state.phase !== 'point') {
      print("Must have a Don't Pass bet and be in point phase to lay odds.", 'error');
      return;
    }
  }

  // Prevent duplicate standing bets (allow multiples of one-roll bets)
  if (!isOneRoll(betType)) {
    const existing = state.bets.find(b => b.type === betType && !b.point);
    if (existing && !['come', 'dont-come'].includes(betType)) {
      print(`Already have a ${BET_NAMES[betType]} bet active.`, 'warn');
      return;
    }
  }

  state.bankroll -= amount;
  const bet: Bet = { type: betType, amount };

  // Come/Don't Come odds need a point
  if (betType === 'come-odds' || betType === 'dont-come-odds') {
    const parentType = betType === 'come-odds' ? 'come' : 'dont-come';
    const parent = state.bets.find(b => b.type === parentType && b.point);
    if (!parent) {
      print(`Need a ${parentType} bet on a number first.`, 'error');
      state.bankroll += amount;
      return;
    }
    bet.point = parent.point;
  }

  state.bets.push(bet);
  print(`Placed ${BET_NAMES[betType]} for $${amount}. Bankroll: $${state.bankroll}`, 'success');
}

async function doRoll(state: PlayerState) {
  if (state.bets.length === 0) {
    print('No bets on the table! Place a bet first.', 'warn');
    return;
  }

  const roll = rollDice();
  printBlank();
  await animateDiceRoll(roll);

  // Resolve bets
  const results = resolveBets(state.bets, roll, state.phase, state.point);

  // Travel come/don't come bets
  travelComeBets(state.bets, roll, results);

  // Report results
  let netChange = 0;
  for (const r of results) {
    if (r.outcome === 'win') {
      print(`  ✓ ${betName(r.bet)} $${r.bet.amount} → WIN +$${r.payout}`, 'success');
      netChange += r.payout;
    } else if (r.outcome === 'lose') {
      print(`  ✗ ${betName(r.bet)} $${r.bet.amount} → LOSE`, 'error');
      netChange += r.payout; // negative
    } else if (r.outcome === 'push') {
      print(`  — ${betName(r.bet)} $${r.bet.amount} → PUSH`, 'warn');
    }
  }

  // Apply payouts: winners get bet back + payout, pushes get bet back
  for (const r of results) {
    if (r.outcome === 'win') {
      state.bankroll += r.bet.amount + r.payout;
    } else if (r.outcome === 'push') {
      state.bankroll += r.bet.amount;
    }
    // losses: already deducted when placed
  }

  // Remove resolved bets
  const resolvedBets = new Set(results.map(r => r.bet));
  state.bets = state.bets.filter(b => !resolvedBets.has(b));

  // Report come bets that traveled
  for (const bet of state.bets) {
    if ((bet.type === 'come' || bet.type === 'dont-come') && bet.point === roll.total) {
      print(`  → ${BET_NAMES[bet.type]} travels to ${bet.point}`, 'info');
    }
  }

  // Update game phase
  if (state.phase === 'come-out') {
    if ([4, 5, 6, 8, 9, 10].includes(roll.total)) {
      state.point = roll.total;
      state.phase = 'point';
      print(`  Point is ${state.point}`, 'header-line');
    }
  } else {
    if (roll.total === state.point || roll.total === 7) {
      state.phase = 'come-out';
      state.point = null;
      if (roll.total === 7) {
        // Seven out — remove all standing bets (except don't bets which already resolved)
        const sevenOutLosses = state.bets.filter(b =>
          ['place-4','place-5','place-6','place-8','place-9','place-10',
           'buy-4','buy-5','buy-6','buy-8','buy-9','buy-10',
           'hard-4','hard-6','hard-8','hard-10',
           'big-6','big-8'].includes(b.type)
        );
        for (const b of sevenOutLosses) {
          print(`  ✗ ${betName(b)} $${b.amount} → LOSE (seven out)`, 'error');
        }
        state.bets = state.bets.filter(b => !sevenOutLosses.includes(b));
        print('  ── New shooter! ──', 'accent');
      } else {
        print('  ── Point hit! New come-out. ──', 'accent');
      }
    }
  }

  if (netChange !== 0) {
    const sign = netChange > 0 ? '+' : '';
    print(`  Net this roll: ${sign}$${netChange}  |  Bankroll: $${state.bankroll}`, netChange > 0 ? 'success' : 'warn');
  }

  updateStatus(state);
  printBlank();
}

function showActiveBets(state: PlayerState) {
  if (state.bets.length === 0) {
    print('No active bets.', 'dim');
    return;
  }
  print('ACTIVE BETS:', 'header-line');
  for (const b of state.bets) {
    print(`  ${betName(b).padEnd(24)} $${b.amount}`, 'table');
  }
  printBlank();
}

function showPayouts() {
  printBlank();
  for (const line of getPayoutTable()) {
    print(`  ${line}`, 'table');
  }
  printBlank();
}
