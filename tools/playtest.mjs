// Headless playtest for Ember & Frost (Node stdlib only).
// Launches the Playwright-cached Chromium with CDP, drives the real game
// with real key events, asserts the fight works, and takes the 4
// screenshots from the deterministic ?shot= presets.
// Usage: node tools/playtest.mjs [--shots-only] [--no-shots]

import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const CHROME = join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const PORT = 9333;
const BASE = 'http://127.0.0.1:8080';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

let nextId = 1;
const pending = new Map();
let ws;
const consoleErrors = [];
const pageErrors = [];
const requests = [];

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}

async function key(code, keyName, type) {
  await send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: 0 });
}

async function tap(code, keyName) {
  await key(code, keyName, 'keyDown');
  await sleep(40);
  await key(code, keyName, 'keyUp');
}

async function hold(code, keyName, ms) {
  await key(code, keyName, 'keyDown');
  await sleep(ms);
  await key(code, keyName, 'keyUp');
}

async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(700);
}

async function screenshotJpeg(path, quality = 82) {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality });
  writeFileSync(path, Buffer.from(r.data, 'base64'));
}

async function main() {
  const args = process.argv.slice(2);
  const shotsOnly = args.includes('--shots-only');
  const noShots = args.includes('--no-shots');

  if (!existsSync(CHROME)) throw new Error('Chromium not found at ' + CHROME);

  // Start the game server.
  const server = spawn(process.execPath, ['serve.ts', '--port', '8080'], {
    cwd: here, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverOut = '';
  server.stdout.on('data', (d) => { serverOut += d; });
  server.stderr.on('data', (d) => { serverOut += d; });
  await sleep(1200);

  // Start headless Chromium with CDP.
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--mute-audio',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,720',
    '--user-data-dir=/tmp/ef-playtest-profile', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr += d; });

  try {
    // Find the page target.
    let target = null;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
        const list = await res.json();
        target = list.find((t) => t.type === 'page');
      } catch { /* not up yet */ }
    }
    if (!target) throw new Error('no CDP page target; chrome stderr: ' + chromeErr.slice(-500));
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 500));
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      }
      if (msg.method === 'Network.requestWillBeSent') {
        requests.push(msg.params.request.url);
      }
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
    });

    // ---- live playthrough ----
    if (!shotsOnly) {
      await navigate(BASE + '/?seed=1');
      await sleep(600);
      check('page loads, title scene', (await evalJs('window.__game.scene')) === 'title');
      check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
      check('no page exceptions on load', pageErrors.length === 0, pageErrors.join(' | '));

      // Title -> select.
      await tap('Enter', 'Enter');
      await sleep(300);
      check('Enter opens fighter select', (await evalJs('window.__game.scene')) === 'select');

      // P1 locks Ember with F, P2 locks Frost with comma, Enter starts.
      await tap('KeyF', 'f');
      await sleep(150);
      await tap('Comma', ',');
      await sleep(150);
      check('P1 locked ember', (await evalJs('window.__game.select[0].locked && window.__game.select[0].cursor')) === 'ember');
      check('P2 locked frost', (await evalJs('window.__game.select[1].locked && window.__game.select[1].cursor')) === 'frost');
      await tap('Enter', 'Enter');
      await sleep(300);
      check('fight scene starts', (await evalJs('window.__game.scene')) === 'fight');
      await sleep(1100); // intro
      check('intro ends, fighting phase', (await evalJs('window.__game.phase')) === 'fight');

      // P2 separate controls: ArrowLeft moves P2 only.
      const before = await evalJs('({p1: window.__game.p1.x, p2: window.__game.p2.x})');
      await hold('ArrowLeft', 'ArrowLeft', 500);
      const after = await evalJs('({p1: window.__game.p1.x, p2: window.__game.p2.x})');
      check('P2 moves left on ArrowLeft', after.p2 < before.p2 - 50, `p2 ${before.p2} -> ${after.p2}`);
      check('P1 does not move on ArrowLeft', Math.abs(after.p1 - before.p1) < 1, `p1 ${before.p1} -> ${after.p1}`);

      // P1 walks right toward P2 (separate control set).
      await hold('KeyD', 'd', 1100);
      const gap = await evalJs('Math.abs(window.__game.p1.x - window.__game.p2.x)');
      check('P1 closes distance on D', gap < 150, `gap ${gap}`);

      // Jab lands: P2 HP drops.
      const hpBefore = await evalJs('window.__game.p2.hp');
      for (let i = 0; i < 6; i++) {
        await tap('KeyF', 'f');
        await sleep(450);
      }
      const hpAfter = await evalJs('window.__game.p2.hp');
      check('jab reduces P2 HP', hpAfter < hpBefore, `${hpBefore} -> ${hpAfter}`);

      // Bolt fires and flies: send P2 away first so the bolt is visible.
      await hold('ArrowRight', 'ArrowRight', 600);
      const energyBefore = await evalJs('window.__game.p1.energy');
      await tap('KeyH', 'h');
      await sleep(280);
      const bolts = await evalJs('window.__game.fx.bolts.length');
      const energyAfter = await evalJs('window.__game.p1.energy');
      check('bolt spawns on H', bolts >= 1 || energyAfter <= energyBefore - 25, `bolts ${bolts}, energy ${energyBefore} -> ${energyAfter}`);
      await sleep(600);

      // Block reads: P2 holds block while P1 jabs, P2 takes only chip damage.
      await hold('KeyD', 'd', 900);
      await key('ArrowDown', 'ArrowDown', 'keyDown');
      const blockHpBefore = await evalJs('window.__game.p2.hp');
      await tap('KeyF', 'f');
      await sleep(300);
      const blockState = await evalJs('window.__game.p2.state');
      const blockHpAfter = await evalJs('window.__game.p2.hp');
      await key('ArrowDown', 'ArrowDown', 'keyUp');
      check('block absorbs jab (chip only)', blockHpBefore - blockHpAfter <= 1, `${blockHpBefore} -> ${blockHpAfter}, state ${blockState}`);

      // Pause and resume.
      await tap('KeyP', 'p');
      await sleep(200);
      check('P pauses the fight', (await evalJs('window.__game.phase')) === 'paused');
      const pausedHp = await evalJs('window.__game.p2.hp');
      await sleep(400);
      check('paused fight is frozen', (await evalJs('window.__game.p2.hp')) === pausedHp);
      await tap('KeyP', 'p');
      await sleep(200);
      check('P resumes the fight', (await evalJs('window.__game.phase')) === 'fight');

      // Force a K.O.: drop P2 to 5 HP, stand P1 next to P2, jab until the round ends.
      await evalJs('window.__game.p2.hp = 5; window.__game.p1.x = window.__game.p2.x - 60; window.__game.p1.facing = 1; window.__game.p2.facing = -1;');
      for (let i = 0; i < 8; i++) {
        await tap('KeyF', 'f');
        await sleep(420);
        if ((await evalJs('window.__game.phase')) === 'ko') break;
      }
      check('K.O. ends the round', (await evalJs('window.__game.phase')) === 'ko');
      check('K.O. banner text set', (await evalJs('window.__game.koText')).includes('TAKES ROUND'));
      check('winner gains the round', (await evalJs('window.__game.p1.roundsWon')) === 1);
      // Round 2 starts after the K.O. pause.
      await sleep(2400);
      check('round 2 begins', (await evalJs('window.__game.round')) === 2 && (await evalJs('window.__game.phase')) !== 'ko');

      // Win round 2 the same way to reach match end, then rematch.
      await evalJs('window.__game.p2.hp = 5; window.__game.phase = "fight"; window.__game.phaseT = 0; window.__game.p1.x = window.__game.p2.x - 60; window.__game.p1.facing = 1; window.__game.p2.facing = -1;');
      await sleep(100);
      for (let i = 0; i < 8; i++) {
        await tap('KeyF', 'f');
        await sleep(420);
        if ((await evalJs('window.__game.phase')) === 'ko') break;
      }
      await sleep(2500);
      check('match end scene after 2 rounds', (await evalJs('window.__game.scene')) === 'end');
      await tap('KeyR', 'r');
      await sleep(400);
      check('R rematches from match end', (await evalJs('window.__game.scene')) === 'fight' && (await evalJs('window.__game.round')) === 1);
      check('no console errors during play', consoleErrors.length === 0, consoleErrors.join(' | '));
      check('no page exceptions during play', pageErrors.length === 0, pageErrors.join(' | '));
      const external = requests.filter((u) => !u.startsWith('http://127.0.0.1:8080') && !u.startsWith('data:'));
      check('no network requests outside localhost', external.length === 0, external.join(', '));
    }

    // ---- deterministic screenshots ----
    if (!noShots) {
      mkdirSync(join(here, 'screenshots'), { recursive: true });
      const shots = [
        ['1-start.jpg', '?shot=start&seed=1'],
        ['2-select.jpg', '?shot=select&seed=1'],
        ['3-fight.jpg', '?shot=fight&seed=1'],
        ['4-ko.jpg', '?shot=ko&seed=1'],
      ];
      for (const [name, query] of shots) {
        await navigate(BASE + '/' + query);
        await sleep(400);
        const ready = await evalJs('window.__shotReady === true');
        await screenshotJpeg(join(here, 'screenshots', name));
        check(`screenshot ${name} renders`, ready === true);
      }
    }
  } finally {
    ws?.close();
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('playtest crashed:', err);
  process.exitCode = 1;
});
