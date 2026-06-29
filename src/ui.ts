import { LineStyle, DiceRoll } from './types';
import { formatDice } from './engine';

const gameArea = document.getElementById('game-area')!;
const inputEl = document.getElementById('input') as HTMLInputElement;
const promptEl = document.getElementById('prompt')!;
const statusMode = document.getElementById('status-mode')!;
const statusPhase = document.getElementById('status-phase')!;
const statusPoint = document.getElementById('status-point')!;
const statusBankroll = document.getElementById('status-bankroll')!;

export function print(text: string, style: LineStyle = '') {
  const div = document.createElement('div');
  div.className = 'line' + (style ? ` ${style}` : '');
  div.textContent = text;
  gameArea.appendChild(div);
  gameArea.scrollTop = gameArea.scrollHeight;
}

export function printBlank() {
  print('');
}

export function printSeparator() {
  print('════════════════════════════════════════════════════════', 'dim');
}

export function clear() {
  gameArea.innerHTML = '';
}

export function setPrompt(text: string) {
  promptEl.textContent = text;
}

export function setStatus(mode: string, phase: string, point: string, bankroll: string) {
  statusMode.textContent = `Mode: ${mode}`;
  statusPhase.textContent = `Phase: ${phase}`;
  statusPoint.textContent = `Point: ${point}`;
  statusBankroll.textContent = `Bank: ${bankroll}`;
}

export function getInput(prompt?: string): Promise<string> {
  if (prompt) setPrompt(prompt);
  return new Promise(resolve => {
    inputEl.value = '';
    inputEl.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const val = inputEl.value.trim();
        inputEl.removeEventListener('keydown', handler);
        print(`> ${val}`, 'dim');
        inputEl.value = '';
        resolve(val);
      }
    };
    inputEl.addEventListener('keydown', handler);
  });
}

export async function getNumber(prompt: string, min?: number, max?: number): Promise<number> {
  while (true) {
    const raw = await getInput(prompt);
    const n = parseInt(raw, 10);
    if (isNaN(n)) {
      print('Please enter a valid number.', 'error');
      continue;
    }
    if (min !== undefined && n < min) {
      print(`Minimum is ${min}.`, 'error');
      continue;
    }
    if (max !== undefined && n > max) {
      print(`Maximum is ${max}.`, 'error');
      continue;
    }
    return n;
  }
}

export async function confirm(prompt: string): Promise<boolean> {
  const answer = await getInput(`${prompt} (y/n) >`);
  return answer.toLowerCase().startsWith('y');
}

export function printInPlace(text: string, style: LineStyle = ''): (newText: string) => void {
  const div = document.createElement('div');
  div.className = 'line' + (style ? ` ${style}` : '');
  div.textContent = text;
  gameArea.appendChild(div);
  gameArea.scrollTop = gameArea.scrollHeight;
  return (newText: string) => {
    div.textContent = newText;
    gameArea.scrollTop = gameArea.scrollHeight;
  };
}

export async function animateDiceRoll(roll: DiceRoll): Promise<void> {
  const dieFaces = ['\u2680', '\u2681', '\u2682', '\u2683', '\u2684', '\u2685'];
  const randFace = () => dieFaces[Math.floor(Math.random() * 6)];
  const label = 'Dice roll: ';
  const settle = label.length; // 11
  const maxPad = 50;
  const totalFrames = 48;
  const totalMs = 3000;
  const frameMs = totalMs / totalFrames;

  function dicePos(t: number): number {
    if (t < 0.50) {
      const p = t / 0.50;
      return maxPad * (1 - p * p);
    } else if (t < 0.68) {
      const p = (t - 0.50) / 0.18;
      return 18 * (1 - (1 - p) * (1 - p));
    } else if (t < 0.82) {
      const p = (t - 0.68) / 0.14;
      return 18 - 10 * p * p;
    } else {
      const p = (t - 0.82) / 0.18;
      return 8 + 3 * (1 - (1 - p) * (1 - p));
    }
  }

  const update = printInPlace(' '.repeat(maxPad) + `${randFace()} ${randFace()}`, 'gold');
  for (let f = 0; f < totalFrames; f++) {
    const t = f / (totalFrames - 1);
    const pad = Math.round(dicePos(t));
    const settled = t > 0.92;
    const f1 = settled ? dieFaces[roll.die1 - 1] : randFace();
    const f2 = settled ? dieFaces[roll.die2 - 1] : randFace();
    update(' '.repeat(pad) + `${f1} ${f2}`);
    await delay(frameMs);
  }
  update(`${label}${formatDice(roll)}`);
  await delay(500);
}

export function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
