import { Bet, BetType, GamePhase } from './types';
import {
  rollDice, betName, calculateCorrectPayout, BET_NAMES,
  validComeOutBets, validPointBets, isOneRoll,
} from './engine';
import { print, printBlank, printSeparator, setStatus, getInput, animateDiceRoll, delay } from './ui';

interface DealerState {
  phase: GamePhase;
  point: number | null;
  score: number;
  total: number;
  round: number;
  running: boolean;
}

// CPU bet generation — picks reasonable bets a real player might make
function generateCpuBets(phase: GamePhase, point: number | null, standing: Bet[]): Bet[] {
  const bets: Bet[] = [];
  const has = (t: BetType) => standing.some(b => b.type === t);
  const hasComePt = standing.some(b => b.type === 'come' && b.point);
  const hasDontComePt = standing.some(b => b.type === 'dont-come' && b.point);

  if (phase === 'come-out') {
    // Core line bet
    bets.push({ type: Math.random() < 0.7 ? 'pass' : 'dont-pass', amount: pickAmount() });
    // Sometimes a prop
    if (Math.random() < 0.3) {
      bets.push({
        type: pickFrom(['field', 'any-craps', 'yo', 'aces', 'ace-deuce', 'boxcars', 'horn']),
        amount: pickAmount(5, 10),
      });
    }
  } else {
    // Point phase: build a pool of possible new bets
    const choices: Array<() => Bet | null> = [
      () => ({ type: 'come' as BetType, amount: pickAmount() }),
      () => ({ type: 'dont-come' as BetType, amount: pickAmount() }),
      () => ({ type: 'field' as BetType, amount: pickAmount(5, 15) }),
      () => {
        const nums = [4, 5, 6, 8, 9, 10].filter(n => n !== point);
        const n = nums[Math.floor(Math.random() * nums.length)];
        return { type: `place-${n}` as BetType, amount: pickPlaceAmount(n) };
      },
      () => {
        const nums = [4, 5, 6, 8, 9, 10].filter(n => n !== point);
        const n = nums[Math.floor(Math.random() * nums.length)];
        return { type: `buy-${n}` as BetType, amount: pickAmount(20, 25) };
      },
      () => {
        const n = pickFrom([4, 6, 8, 10]);
        return { type: `hard-${n}` as BetType, amount: pickAmount(5, 10) };
      },
      () => ({
        type: pickFrom(['any-7', 'yo', 'any-craps', 'aces', 'ace-deuce', 'boxcars', 'horn']) as BetType,
        amount: pickAmount(5, 10),
      }),
    ];

    // Pick 1-3 new bets
    const count = 1 + Math.floor(Math.random() * 3);
    const usedTypes = new Set<string>();
    for (let i = 0; i < count; i++) {
      const gen = choices[Math.floor(Math.random() * choices.length)];
      const bet = gen();
      if (bet && !usedTypes.has(bet.type)) {
        bets.push(bet);
        usedTypes.add(bet.type);
      }
    }

    // Odds behind pass line
    if (has('pass') && !has('pass-odds') && Math.random() < 0.35) {
      bets.push({ type: 'pass-odds', amount: pickAmount(10, 25) });
    }

    // Odds behind don't pass
    if (has('dont-pass') && !has('dont-pass-odds') && Math.random() < 0.3) {
      bets.push({ type: 'dont-pass-odds', amount: pickAmount(10, 30) });
    }

    // Odds behind come bets that have traveled
    if (hasComePt && Math.random() < 0.3) {
      const parent = pickFrom(standing.filter(b => b.type === 'come' && b.point));
      if (!standing.some(b => b.type === 'come-odds' && b.point === parent.point)) {
        bets.push({ type: 'come-odds', amount: pickAmount(10, 25), point: parent.point });
      }
    }

    // Odds behind don't come bets that have traveled
    if (hasDontComePt && Math.random() < 0.25) {
      const parent = pickFrom(standing.filter(b => b.type === 'dont-come' && b.point));
      if (!standing.some(b => b.type === 'dont-come-odds' && b.point === parent.point)) {
        bets.push({ type: 'dont-come-odds', amount: pickAmount(10, 30), point: parent.point });
      }
    }
  }

  return bets;
}

function pickAmount(min = 5, max = 25): number {
  return Math.round((min + Math.random() * (max - min)) / 5) * 5;
}

function pickPlaceAmount(n: number): number {
  // Place 6/8 should be in multiples of 6, place 5/9 in multiples of 5, place 4/10 in multiples of 5
  if (n === 6 || n === 8) return pickFrom([6, 12, 18, 24]);
  return pickFrom([5, 10, 15, 20, 25]);
}

function pickFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function runDealerMode(): Promise<void> {
  const state: DealerState = {
    phase: 'come-out',
    point: null,
    score: 0,
    total: 0,
    round: 0,
    running: true,
  };

  printSeparator();
  print('  DEALER MODE', 'header-line');
  print('  The CPU places bets. You pay/collect after each roll.', 'info');
  printBlank();
  print('  After a roll, enter all actions on one line:', 'dim');
  print('    2c 4e 6p30 3t8 → collect #2, even #4, pay $30 #6, travel #3→8', 'dim');
  print('    c=collect  e=even  p<$>=pay  r=return  t<#>=travel', 'dim');
  print('  Press Enter if no action needed.', 'dim');
  print('  Type "skip" to reveal all answers, "quit" to exit.', 'dim');
  printSeparator();
  printBlank();

  await getInput('Press Enter to start dealing >');

  // Keep persistent multi-roll bets across rounds
  let standingBets: Bet[] = [];

  while (state.running) {
    state.round++;
    updateStatus(state);

    // Generate CPU bets
    const newBets = generateCpuBets(state.phase, state.point, standingBets);
    const allBets = [...standingBets, ...newBets];

    // Show the scene with paced reveals
    const D = 500;

    print(`── Roll ${state.round} ──`, 'accent');
    await delay(D);
    print(`Phase: ${state.phase === 'come-out' ? 'COME-OUT' : `POINT: ${state.point}`}`, 'info');
    await delay(D);
    printBlank();

    if (allBets.length === 0) {
      print('No bets on the table. Moving on...', 'dim');
      continue;
    }

    print('Bets on the table:', 'header-line');
    const standingCount = standingBets.length;
    for (let i = 0; i < allBets.length; i++) {
      if (i >= standingCount) await delay(D);
      const b = allBets[i];
      print(`  [${i + 1}] ${betName(b).padEnd(24)} $${b.amount}`, 'table');
    }
    printBlank();

    // Animated dice roll
    const roll = rollDice();
    await animateDiceRoll(roll);
    printBlank();

    // Build the answer key: which bets resolve and what the correct payout is
    const answerKey = new Map<number, { result: NonNullable<ReturnType<typeof calculateCorrectPayout>>}>();
    for (let i = 0; i < allBets.length; i++) {
      const result = calculateCorrectPayout(allBets[i], roll, state.phase, state.point);
      if (result) {
        answerKey.set(i, { result });
      }
    }

    // Collect user actions: map of bet index → payout they entered
    const userActions = new Map<number, number>();
    const userTravels = new Map<number, number>(); // bet index → travel target
    let skipped = false;

    // Prompt — all actions on one line: "2c 4e 6p30 1r 3t8"
    const answer = await getInput('Actions (Enter=none) >');
    const trimmed = answer.trim().toLowerCase();

    if (trimmed === 'quit' || trimmed === 'q') {
      state.running = false;
    } else if (trimmed === 'skip' || trimmed === 's') {
      skipped = true;
    } else if (trimmed !== '') {
      // Match tokens like "2c", "4e", "6p30", "1r", "11c", "3t8"
      const tokenPattern = /(\d+)(c|e|r|p-?\d+|t\d+)/g;
      let match: RegExpExecArray | null;
      let matched = false;
      while ((match = tokenPattern.exec(trimmed)) !== null) {
        matched = true;
        const betNum = parseInt(match[1], 10);
        const action = match[2];

        if (betNum < 1 || betNum > allBets.length) {
          print(`  Invalid bet #${betNum}. Use 1-${allBets.length}.`, 'error');
          continue;
        }
        const betIdx = betNum - 1;

        if (action.startsWith('t')) {
          const target = parseInt(action.slice(1), 10);
          if (![4, 5, 6, 8, 9, 10].includes(target)) {
            print(`  Invalid travel target "${target}" — must be 4,5,6,8,9,10`, 'error');
            continue;
          }
          userTravels.set(betIdx, target);
          const bet = allBets[betIdx];
          print(`  Travel ${betName(bet)} → ${target}`, 'dim');
          continue;
        }

        let payout: number;
        if (action === 'c') {
          payout = -allBets[betIdx].amount;
        } else if (action === 'e') {
          payout = allBets[betIdx].amount;
        } else if (action === 'r') {
          payout = 0;
        } else {
          // p<amount>
          payout = parseInt(action.slice(1), 10);
          if (isNaN(payout)) {
            print(`  Invalid pay amount in "${match[0]}"`, 'error');
            continue;
          }
        }

        if (userActions.has(betIdx)) {
          print(`  Bet #${betNum} updated.`, 'warn');
        }
        userActions.set(betIdx, payout);
        const bet = allBets[betIdx];
        const verb = payout > 0 ? 'Pay' : payout < 0 ? 'Collect' : 'Push';
        print(`  ${verb} ${betName(bet)} $${Math.abs(payout)}`, 'dim');
      }
      if (!matched) {
        print('  No valid actions parsed. Format: 2c 4e 6p30 1r 3t8', 'error');
      }
    }

    if (!state.running) break;

    // Build travel answer key: which bets should travel and to what number
    const resolvedIndices = new Set(answerKey.keys());
    const travelKey = new Map<number, number>(); // bet index → target number
    for (let i = 0; i < allBets.length; i++) {
      if (resolvedIndices.has(i)) continue;
      const bet = allBets[i];
      if ((bet.type === 'come' || bet.type === 'dont-come') && !bet.point && [4,5,6,8,9,10].includes(roll.total)) {
        travelKey.set(i, roll.total);
      }
    }

    // Grade results
    if (skipped) {
      if (answerKey.size === 0 && travelKey.size === 0) {
        print('  No action was needed this roll.', 'warn');
      } else {
        for (const [i, { result }] of answerKey) {
          const bet = allBets[i];
          print(`  [${i + 1}] ${betName(bet)} ($${bet.amount}): ${formatResult(result.outcome, result.payout, bet.amount)}`, 'warn');
          print(`       ${result.description}`, 'dim');
        }
        for (const [i, target] of travelKey) {
          print(`  [${i + 1}] ${betName(allBets[i])} → travels to ${target}`, 'warn');
        }
      }
    } else {
      let rollCorrect = 0;
      let rollTotal = 0;

      // Check bets that needed payout action
      for (const [i, { result }] of answerKey) {
        rollTotal++;
        state.total++;
        const bet = allBets[i];

        if (!userActions.has(i)) {
          print(`  ✗ Missed [${i + 1}] ${betName(bet)} ($${bet.amount})`, 'error');
          print(`    ${formatResult(result.outcome, result.payout, bet.amount)}`, 'warn');
          print(`    ${result.description}`, 'dim');
        } else {
          const given = userActions.get(i)!;
          if (given === result.payout) {
            rollCorrect++;
            state.score++;
            print(`  ✓ [${i + 1}] ${betName(bet)} — Correct! ${result.description}`, 'success');
          } else {
            print(`  ✗ [${i + 1}] ${betName(bet)} — Wrong! You said $${given}, correct is $${result.payout}`, 'error');
            print(`    ${result.description}`, 'dim');
          }
        }
      }

      // Check bets the user acted on that didn't need action
      for (const [i] of userActions) {
        if (!answerKey.has(i)) {
          rollTotal++;
          state.total++;
          const bet = allBets[i];
          print(`  ✗ [${i + 1}] ${betName(bet)} — No action needed, bet stays!`, 'error');
        }
      }

      // Grade travels
      for (const [i, target] of travelKey) {
        rollTotal++;
        state.total++;
        const bet = allBets[i];
        if (userTravels.has(i) && userTravels.get(i) === target) {
          rollCorrect++;
          state.score++;
          print(`  ✓ [${i + 1}] ${betName(bet)} → ${target} — Correct!`, 'success');
        } else if (userTravels.has(i)) {
          print(`  ✗ [${i + 1}] ${betName(bet)} — Wrong! Should travel to ${target}, not ${userTravels.get(i)}`, 'error');
        } else {
          print(`  ✗ Missed [${i + 1}] ${betName(bet)} — should travel to ${target}`, 'error');
        }
      }

      // Check user travels on bets that shouldn't travel
      for (const [i, target] of userTravels) {
        if (!travelKey.has(i)) {
          rollTotal++;
          state.total++;
          const bet = allBets[i];
          print(`  ✗ [${i + 1}] ${betName(bet)} — should not travel!`, 'error');
        }
      }

      if (rollTotal === 0) {
        print('  ✓ Correct — no action needed this roll.', 'success');
        state.score++;
        state.total++;
      }

      if (rollTotal > 0) {
        print(`  Roll score: ${rollCorrect}/${rollTotal}`, rollCorrect === rollTotal ? 'success' : 'warn');
      }
    }

    printBlank();

    // Apply travels
    for (const [i, target] of travelKey) {
      allBets[i].point = target;
    }

    // Update phase
    if (state.phase === 'come-out') {
      if ([4, 5, 6, 8, 9, 10].includes(roll.total)) {
        state.point = roll.total;
        state.phase = 'point';
        print(`Point established: ${state.point}`, 'header-line');
      }
    } else {
      if (roll.total === state.point || roll.total === 7) {
        // On seven-out, standing place/hardway/big bets also lose
        if (roll.total === 7) {
          for (let i = 0; i < allBets.length; i++) {
            if (resolvedIndices.has(i)) continue;
            const b = allBets[i];
            if (['place-4','place-5','place-6','place-8','place-9','place-10',
                 'buy-4','buy-5','buy-6','buy-8','buy-9','buy-10',
                 'hard-4','hard-6','hard-8','hard-10',
                 'big-6','big-8'].includes(b.type)) {
              resolvedIndices.add(i);
            }
          }
        }
        state.phase = 'come-out';
        state.point = null;
        standingBets = [];
        print(roll.total === 7 ? '── Seven out! New shooter. ──' : '── Point hit! New come-out. ──', 'accent');
      }
    }

    // Keep unresolved multi-roll bets as standing bets
    standingBets = allBets.filter((_, i) => !resolvedIndices.has(i) && !isOneRoll(allBets[i].type));

    updateStatus(state);
    printBlank();

    // Wait for user before starting next roll
    const next = await getInput('Press Enter for next roll >');
    if (next.trim().toLowerCase() === 'quit' || next.trim().toLowerCase() === 'q') {
      state.running = false;
    }
  }

  // Final score
  printBlank();
  printSeparator();
  print('  DEALER MODE — FINAL RESULTS', 'header-line');
  print(`  Rolls: ${state.round}`, 'info');
  print(`  Score: ${state.score} / ${state.total} correct`, state.score === state.total ? 'success' : 'warn');
  if (state.total > 0) {
    const pct = Math.round((state.score / state.total) * 100);
    print(`  Accuracy: ${pct}%`, pct >= 80 ? 'success' : pct >= 50 ? 'warn' : 'error');
  }
  printSeparator();
}

function formatResult(outcome: string, payout: number, amount: number): string {
  if (outcome === 'win') return `WIN — player gets $${amount} back + $${payout} profit = $${amount + payout}`;
  if (outcome === 'push') return `PUSH — player gets $${amount} back`;
  return `LOSE — player loses $${amount} (payout: $${payout})`;
}

function updateStatus(state: DealerState) {
  setStatus(
    'Dealer',
    state.phase === 'come-out' ? 'Come-Out' : 'Point',
    state.point !== null ? String(state.point) : 'OFF',
    `Score: ${state.score}/${state.total}`
  );
}
