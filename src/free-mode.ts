import { Bet, BetType, GamePhase } from './types';
import {
  makeDice, formatDice, betName, resolveBets, travelComeBets,
  BET_NAMES, validComeOutBets, validPointBets, isOneRoll, getPayoutTable,
} from './engine';
import { print, printBlank, printSeparator, setStatus, getInput, getNumber } from './ui';

interface FreeState {
  phase: GamePhase;
  point: number | null;
  bets: Bet[];
  running: boolean;
}

export async function runFreeMode(): Promise<void> {
  const state: FreeState = {
    phase: 'come-out',
    point: null,
    bets: [],
    running: true,
  };

  printSeparator();
  print('  FREE MODE — Sandbox / Reference', 'header-line');
  print('  You choose the bets and dice. CPU shows correct payouts.', 'info');
  print('  Type "help" for commands, "quit" to exit.', 'dim');
  printSeparator();
  printBlank();

  while (state.running) {
    updateStatus(state);

    const cmd = await getInput(`[FREE ${state.phase === 'come-out' ? 'COME-OUT' : `PT:${state.point}`}] >`);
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
      case 'bet': case 'b':
        placeBet(state, parts.slice(1));
        break;
      case 'bets':
        showActiveBets(state);
        break;
      case 'roll': case 'r':
        await doRoll(state, parts.slice(1));
        break;
      case 'clear': case 'c':
        state.bets = [];
        print('All bets cleared.', 'warn');
        break;
      case 'reset':
        state.phase = 'come-out';
        state.point = null;
        state.bets = [];
        print('Game reset to come-out.', 'warn');
        break;
      case 'point': case 'p':
        setPoint(state, parts.slice(1));
        break;
      case 'table': case 't':
        showPayouts();
        break;
      default:
        print(`Unknown command: "${action}". Type "help" for commands.`, 'error');
    }
  }

  printBlank();
  printSeparator();
  print('  Exiting Free Mode.', 'dim');
  printSeparator();
}

function showHelp(state: FreeState) {
  printBlank();
  print('COMMANDS:', 'header-line');
  print('  bet <type> <amount>  — Place a bet', 'info');
  print('  roll <d1> <d2>       — Set dice and resolve (e.g., "roll 3 4")', 'info');
  print('  bets                 — Show active bets', 'info');
  print('  clear / c            — Remove all bets', 'info');
  print('  point <num>          — Manually set point (4-10, or "off")', 'info');
  print('  reset                — Reset to come-out, clear bets', 'info');
  print('  table / t            — Show payout table', 'info');
  print('  quit / q             — Exit free mode', 'info');
  printBlank();
  print('AVAILABLE BETS:', 'header-line');
  const available = state.phase === 'come-out' ? validComeOutBets() : validPointBets();
  for (const b of available) {
    print(`  ${b.padEnd(18)} ${BET_NAMES[b]}`, 'table');
  }
  printBlank();
}

function placeBet(state: FreeState, args: string[]) {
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

  if (isNaN(amount) || amount <= 0) {
    print('Bet amount must be a positive number.', 'error');
    return;
  }

  const bet: Bet = { type: betType, amount };

  // Handle come/don't come odds — need to specify point
  if (betType === 'come-odds' || betType === 'dont-come-odds') {
    const parentType = betType === 'come-odds' ? 'come' : 'dont-come';
    const parent = state.bets.find(b => b.type === parentType && b.point);
    if (!parent) {
      print(`Need a ${parentType} bet on a number first.`, 'error');
      return;
    }
    bet.point = parent.point;
  }

  state.bets.push(bet);
  print(`Placed ${BET_NAMES[betType]} for $${amount}`, 'success');
}

function setPoint(state: FreeState, args: string[]) {
  if (args.length === 0) {
    print('Usage: point <4-10|off>', 'warn');
    return;
  }
  if (args[0] === 'off') {
    state.phase = 'come-out';
    state.point = null;
    print('Point is OFF (come-out).', 'info');
    return;
  }
  const num = parseInt(args[0], 10);
  if (![4, 5, 6, 8, 9, 10].includes(num)) {
    print('Point must be 4, 5, 6, 8, 9, or 10 (or "off").', 'error');
    return;
  }
  state.point = num;
  state.phase = 'point';
  print(`Point set to ${num}.`, 'info');
}

async function doRoll(state: FreeState, args: string[]) {
  if (args.length < 2) {
    print('Usage: roll <die1> <die2>  (e.g., "roll 3 4")', 'warn');
    return;
  }

  const d1 = parseInt(args[0], 10);
  const d2 = parseInt(args[1], 10);

  if (isNaN(d1) || isNaN(d2) || d1 < 1 || d1 > 6 || d2 < 1 || d2 > 6) {
    print('Each die must be 1-6.', 'error');
    return;
  }

  if (state.bets.length === 0) {
    print('No bets on the table. Place some bets first.', 'warn');
    return;
  }

  const roll = makeDice(d1, d2);
  printBlank();
  print(`  Dice: ${formatDice(roll)}`, 'gold');
  printBlank();

  // Resolve all bets
  const results = resolveBets(state.bets, roll, state.phase, state.point);

  // Travel come bets
  travelComeBets(state.bets, roll, results);

  // Show each result
  if (results.length === 0 && state.bets.length > 0) {
    print('  No bets resolved on this roll. All bets remain active.', 'dim');
  }

  for (const r of results) {
    const tag = r.outcome === 'win' ? '✓ WIN' : r.outcome === 'lose' ? '✗ LOSE' : '— PUSH';
    const style = r.outcome === 'win' ? 'success' : r.outcome === 'lose' ? 'error' : 'warn';
    print(`  ${tag}  ${betName(r.bet)} ($${r.bet.amount})`, style);
    print(`       ${r.description}`, 'dim');
    if (r.outcome === 'win') {
      print(`       Payout: $${r.payout} profit + $${r.bet.amount} returned = $${r.bet.amount + r.payout} total`, 'success');
    } else if (r.outcome === 'push') {
      print(`       Payout: $${r.bet.amount} returned (no profit/loss)`, 'warn');
    } else {
      print(`       Player loses $${r.bet.amount}`, 'error');
    }
    printBlank();
  }

  // Show come bet travel
  for (const bet of state.bets) {
    if ((bet.type === 'come' || bet.type === 'dont-come') && bet.point === roll.total) {
      const resolvedBets = new Set(results.map(r => r.bet));
      if (!resolvedBets.has(bet)) {
        print(`  → ${BET_NAMES[bet.type]} travels to ${bet.point}`, 'info');
      }
    }
  }

  // Remove resolved bets
  const resolvedBets = new Set(results.map(r => r.bet));
  state.bets = state.bets.filter(b => !resolvedBets.has(b));

  // Update phase
  if (state.phase === 'come-out') {
    if ([4, 5, 6, 8, 9, 10].includes(roll.total)) {
      state.point = roll.total;
      state.phase = 'point';
      print(`  Point established: ${state.point}`, 'header-line');
    }
  } else {
    if (roll.total === state.point || roll.total === 7) {
      // Clear standing multi-roll bets on seven-out
      if (roll.total === 7) {
        for (const b of state.bets) {
          if (!isOneRoll(b.type)) {
            print(`  ✗ ${betName(b)} ($${b.amount}) — loses on seven-out`, 'error');
          }
        }
        state.bets = state.bets.filter(b => isOneRoll(b.type));
      }
      state.phase = 'come-out';
      state.point = null;
      print('  ── Back to come-out ──', 'accent');
    }
  }

  updateStatus(state);
  printBlank();
}

function showActiveBets(state: FreeState) {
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

function updateStatus(state: FreeState) {
  setStatus(
    'Free',
    state.phase === 'come-out' ? 'Come-Out' : 'Point',
    state.point !== null ? String(state.point) : 'OFF',
    'Sandbox'
  );
}
