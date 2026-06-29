import { print, printBlank, printSeparator, setStatus, getInput, clear } from './ui';
import { runPlayerMode } from './player-mode';
import { runDealerMode } from './dealer-mode';
import { runFreeMode } from './free-mode';

async function showMenu() {
  clear();
  setStatus('Menu', '--', '--', '--');

  print('');
  print('    ╔═══════════════════════════════════════════╗', 'accent');
  print('    ║                                           ║', 'accent');
  print('    ║         CRAPS  SIMULATOR                  ║', 'accent');
  print('    ║                                           ║', 'accent');
  print('    ║   A text-based casino training tool       ║', 'accent');
  print('    ║                                           ║', 'accent');
  print('    ╚═══════════════════════════════════════════╝', 'accent');
  printBlank();
  printBlank();
  print('  Choose a mode:', 'header-line');
  printBlank();
  print('  [1]  PLAYER MODE', 'info');
  print('       Place bets, roll dice, win or lose from your bankroll.', 'dim');
  printBlank();
  print('  [2]  DEALER MODE', 'info');
  print('       CPU places bets. You calculate the correct payouts.', 'dim');
  printBlank();
  print('  [3]  FREE MODE', 'info');
  print('       Pick any bets and dice results. CPU shows correct payouts.', 'dim');
  printBlank();
  printSeparator();
}

async function main() {
  while (true) {
    await showMenu();

    const choice = await getInput('Select mode (1/2/3) >');

    switch (choice) {
      case '1':
        clear();
        await runPlayerMode();
        break;
      case '2':
        clear();
        await runDealerMode();
        break;
      case '3':
        clear();
        await runFreeMode();
        break;
      default:
        print('Please enter 1, 2, or 3.', 'error');
        continue;
    }

    printBlank();
    await getInput('Press Enter to return to menu >');
    printBlank();
  }
}

main();
