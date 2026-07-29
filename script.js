/* =========================================================
   CATCH REM! — GAME LOGIC
   A beginner-friendly, heavily-commented vanilla JS game.
   Sections:
     1. Setup & element references
     2. Game state variables
     3. Input handling (keyboard + touch joystick)
     4. Wolf AI (movement + random direction changes)
     5. Game loop (requestAnimationFrame)
     6. Collision detection & "hug" event
     7. Timer & scoring
     8. Sound effects (Web Audio API)
     9. Start / Restart / Game Over flow
   ========================================================= */

/* ---------------------------------------------------------
   1. SETUP & ELEMENT REFERENCES
   --------------------------------------------------------- */
const gameArea = document.getElementById('gameArea');
const sheepEl = document.getElementById('sheep');
const wolfEl = document.getElementById('wolf');
const hugMessageEl = document.getElementById('hugMessage');

const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('highScore');
const timeLeftEl = document.getElementById('timeLeft');
const finalScoreEl = document.getElementById('finalScore');

const startOverlay = document.getElementById('startOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');

const joystickBase = document.getElementById('joystickBase');
const joystickStick = document.getElementById('joystickStick');

/* ---------------------------------------------------------
   2. GAME STATE VARIABLES
   --------------------------------------------------------- */
const GAME_DURATION = 30; // seconds

let score = 0;
let highScore = Number(localStorage.getItem('catchRemHighScore')) || 0;
let timeLeft = GAME_DURATION;
let gameRunning = false;

// Positions are stored as the TOP-LEFT corner (in pixels) inside #gameArea
let sheepPos = { x: 0, y: 0 };
let wolfPos = { x: 0, y: 0 };

// How fast each character moves, in pixels per frame (roughly, at 60fps)
const SHEEP_SPEED = 4.2;
let wolfSpeed = 2.4; // increases slightly every time Rem is caught
const WOLF_MAX_SPEED = 6.5;

// The wolf's current "wiggle" offset angle (radians) — makes movement playful
let wolfAngleOffset = 0;

// Size of characters, measured once game starts (keeps math accurate on any screen)
let charSize = 42;

// Timers (kept separate from the animation loop on purpose)
let countdownIntervalId = null;
let directionChangeIntervalId = null;

highScoreEl.textContent = highScore;

/* ---------------------------------------------------------
   3. INPUT HANDLING — Keyboard
   --------------------------------------------------------- */
// This object tracks which movement keys are currently held down
const keysPressed = {
  up: false,
  down: false,
  left: false,
  right: false
};

window.addEventListener('keydown', (e) => {
  setKeyState(e.key, true);
});

window.addEventListener('keyup', (e) => {
  setKeyState(e.key, false);
});

function setKeyState(key, isPressed) {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      keysPressed.up = isPressed;
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      keysPressed.down = isPressed;
      break;
    case 'ArrowLeft':
    case 'a':
    case 'A':
      keysPressed.left = isPressed;
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      keysPressed.right = isPressed;
      break;
  }
}

/* ---------------------------------------------------------
   3b. INPUT HANDLING — Virtual joystick (touch/mobile)
   --------------------------------------------------------- */
// joystickVector holds a value from -1 to 1 for both x and y,
// similar to a game controller analog stick.
const joystickVector = { x: 0, y: 0 };

let joystickTouchId = null; // remembers which finger is controlling the stick
const JOYSTICK_RADIUS = 55; // matches .joystick-base half-width in CSS

joystickBase.addEventListener('touchstart', handleJoystickStart, { passive: false });
joystickBase.addEventListener('touchmove', handleJoystickMove, { passive: false });
joystickBase.addEventListener('touchend', handleJoystickEnd);
joystickBase.addEventListener('touchcancel', handleJoystickEnd);

function handleJoystickStart(e) {
  e.preventDefault();
  const touch = e.changedTouches[0];
  joystickTouchId = touch.identifier;
  updateJoystickFromTouch(touch);
}

function handleJoystickMove(e) {
  e.preventDefault();
  for (const touch of e.changedTouches) {
    if (touch.identifier === joystickTouchId) {
      updateJoystickFromTouch(touch);
    }
  }
}

function handleJoystickEnd(e) {
  for (const touch of e.changedTouches) {
    if (touch.identifier === joystickTouchId) {
      joystickTouchId = null;
      joystickVector.x = 0;
      joystickVector.y = 0;
      // Snap the little stick back to the center
      joystickStick.style.transform = 'translate(-50%, -50%)';
    }
  }
}

function updateJoystickFromTouch(touch) {
  const rect = joystickBase.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  let dx = touch.clientX - centerX;
  let dy = touch.clientY - centerY;

  // Clamp the stick so it can't be dragged outside the base circle
  const distance = Math.hypot(dx, dy);
  if (distance > JOYSTICK_RADIUS) {
    dx = (dx / distance) * JOYSTICK_RADIUS;
    dy = (dy / distance) * JOYSTICK_RADIUS;
  }

  // Move the little visual stick knob
  joystickStick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

  // Store a normalized -1..1 value for the game loop to read
  joystickVector.x = dx / JOYSTICK_RADIUS;
  joystickVector.y = dy / JOYSTICK_RADIUS;
}

/* Combine keyboard + joystick into one movement vector */
function getSheepMoveVector() {
  let x = 0;
  let y = 0;

  if (keysPressed.left) x -= 1;
  if (keysPressed.right) x += 1;
  if (keysPressed.up) y -= 1;
  if (keysPressed.down) y += 1;

  // Add joystick input too, so both control schemes can be used together
  x += joystickVector.x;
  y += joystickVector.y;

  // Normalize so diagonal movement isn't faster than straight movement
  const length = Math.hypot(x, y);
  if (length > 1) {
    x /= length;
    y /= length;
  }

  return { x, y };
}

/* ---------------------------------------------------------
   4. WOLF AI
   --------------------------------------------------------- */
// Every couple of seconds, Rem picks a fresh random "wiggle" angle.
// This is added on top of the direction straight away from the sheep,
// which makes his running feel playful instead of perfectly optimal.
function scheduleWolfDirectionChanges() {
  changeWolfWiggle(); // pick one immediately
  directionChangeIntervalId = setInterval(() => {
    changeWolfWiggle();
  }, 1500 + Math.random() * 1500); // every 1.5 - 3 seconds
}

function changeWolfWiggle() {
  // A random offset between roughly -70 and +70 degrees (in radians)
  wolfAngleOffset = (Math.random() - 0.5) * (Math.PI * 0.8);
}

function updateWolfPosition() {
  const bounds = getBounds();

  // Vector pointing FROM the sheep TO the wolf = the "run away" direction
  let dx = wolfPos.x - sheepPos.x;
  let dy = wolfPos.y - sheepPos.y;

  // If they're exactly on top of each other, just send Rem in a random direction
  let fleeAngle;
  if (dx === 0 && dy === 0) {
    fleeAngle = Math.random() * Math.PI * 2;
  } else {
    fleeAngle = Math.atan2(dy, dx);
  }

  const finalAngle = fleeAngle + wolfAngleOffset;

  wolfPos.x += Math.cos(finalAngle) * wolfSpeed;
  wolfPos.y += Math.sin(finalAngle) * wolfSpeed;

  // Keep Rem inside the playable area
  wolfPos.x = clamp(wolfPos.x, bounds.minX, bounds.maxX);
  wolfPos.y = clamp(wolfPos.y, bounds.minY, bounds.maxY);
}

/* ---------------------------------------------------------
   5. GAME LOOP (requestAnimationFrame)
   --------------------------------------------------------- */
let animationFrameId = null;

function gameLoop() {
  if (!gameRunning) return;

  updateSheepPosition();
  updateWolfPosition();
  checkForHug();
  renderPositions();

  animationFrameId = requestAnimationFrame(gameLoop);
}

function updateSheepPosition() {
  const move = getSheepMoveVector();
  const bounds = getBounds();

  sheepPos.x += move.x * SHEEP_SPEED;
  sheepPos.y += move.y * SHEEP_SPEED;

  sheepPos.x = clamp(sheepPos.x, bounds.minX, bounds.maxX);
  sheepPos.y = clamp(sheepPos.y, bounds.minY, bounds.maxY);

  // Little bobbing animation only while actually moving
  const isMoving = move.x !== 0 || move.y !== 0;
  sheepEl.classList.toggle('running', isMoving);
}

function renderPositions() {
  sheepEl.style.transform = `translate(${sheepPos.x}px, ${sheepPos.y}px)`;
  wolfEl.style.transform = `translate(${wolfPos.x}px, ${wolfPos.y}px)`;
}

// Keeps characters from wandering outside the visible game area
// (the grass strip at the bottom is purely visual, so we allow
// characters to walk on top of it, but not below it)
function getBounds() {
  const areaWidth = gameArea.clientWidth;
  const areaHeight = gameArea.clientHeight;
  return {
    minX: 0,
    minY: 0,
    maxX: areaWidth - charSize,
    maxY: areaHeight - charSize
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/* ---------------------------------------------------------
   6. COLLISION DETECTION & THE "HUG" EVENT
   --------------------------------------------------------- */
const HUG_DISTANCE = 34; // how close (in px, center-to-center) counts as a catch
let hugMessageTimeoutId = null;

function checkForHug() {
  const sheepCenterX = sheepPos.x + charSize / 2;
  const sheepCenterY = sheepPos.y + charSize / 2;
  const wolfCenterX = wolfPos.x + charSize / 2;
  const wolfCenterY = wolfPos.y + charSize / 2;

  const distance = Math.hypot(sheepCenterX - wolfCenterX, sheepCenterY - wolfCenterY);

  if (distance < HUG_DISTANCE) {
    handleHugSuccess();
  }
}

function handleHugSuccess() {
  score += 1;
  scoreEl.textContent = score;

  playHugSound();
  showHugMessage();

  // Rem gets a little faster and braver each time he's caught
  wolfSpeed = Math.min(wolfSpeed + 0.3, WOLF_MAX_SPEED);

  // Send Rem somewhere new, well away from the sheep so it feels fair
  respawnWolf();
}

function showHugMessage() {
  hugMessageEl.classList.remove('hidden');
  clearTimeout(hugMessageTimeoutId);
  hugMessageTimeoutId = setTimeout(() => {
    hugMessageEl.classList.add('hidden');
  }, 900);
}

function respawnWolf() {
  const bounds = getBounds();
  let newX, newY;
  let attempts = 0;

  // Try a few times to place Rem far from the sheep, so he doesn't
  // immediately get caught again right after respawning
  do {
    newX = Math.random() * bounds.maxX;
    newY = Math.random() * bounds.maxY;
    attempts++;
  } while (
    Math.hypot(newX - sheepPos.x, newY - sheepPos.y) < 120 &&
    attempts < 20
  );

  wolfPos.x = newX;
  wolfPos.y = newY;
}

/* ---------------------------------------------------------
   7. TIMER & SCORING
   --------------------------------------------------------- */
function startCountdown() {
  timeLeft = GAME_DURATION;
  timeLeftEl.textContent = timeLeft;

  countdownIntervalId = setInterval(() => {
    timeLeft -= 1;
    timeLeftEl.textContent = timeLeft;

    if (timeLeft <= 0) {
      endGame();
    }
  }, 1000);
}

/* ---------------------------------------------------------
   8. SOUND EFFECTS (Web Audio API only — no audio files)
   --------------------------------------------------------- */
// One shared AudioContext, created lazily on first use
// (some browsers block audio until a user gesture happens, e.g. clicking Start)
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

// A short, cute "boop-boop" chime played on a successful hug
function playHugSound() {
  const ctx = getAudioContext();
  const now = ctx.currentTime;

  // Two quick notes that rise in pitch, like a happy little "ta-da!"
  playNote(ctx, now, 523.25, 0.12); // C5
  playNote(ctx, now + 0.1, 659.25, 0.18); // E5
  playNote(ctx, now + 0.22, 783.99, 0.22); // G5
}

function playNote(ctx, startTime, frequency, duration) {
  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;

  // Quick fade in/out envelope so notes sound soft, not like a harsh beep
  gainNode.gain.setValueAtTime(0, startTime);
  gainNode.gain.linearRampToValueAtTime(0.25, startTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);

  oscillator.start(startTime);
  oscillator.stop(startTime + duration);
}

// A gentle little sound for the start of the game
function playStartSound() {
  const ctx = getAudioContext();
  const now = ctx.currentTime;
  playNote(ctx, now, 392.0, 0.15); // G4
  playNote(ctx, now + 0.1, 523.25, 0.2); // C5
}

/* ---------------------------------------------------------
   9. START / RESTART / GAME OVER FLOW
   --------------------------------------------------------- */
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// Also allow resizing without breaking positions too badly
window.addEventListener('resize', () => {
  charSize = sheepEl.offsetWidth || charSize;
});

function startGame() {
  // Reset state
  score = 0;
  wolfSpeed = 2.4;
  scoreEl.textContent = score;

  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  hugMessageEl.classList.add('hidden');

  // Measure the character size now that elements are visible
  charSize = sheepEl.offsetWidth || 42;

  // Place sheep in the bottom-left-ish area, and Rem across the field
  const bounds = getBounds();
  sheepPos = { x: bounds.maxX * 0.15, y: bounds.maxY * 0.6 };
  wolfPos = { x: bounds.maxX * 0.8, y: bounds.maxY * 0.25 };
  renderPositions();

  // Reset any held-down keys/joystick from a previous round
  keysPressed.up = keysPressed.down = keysPressed.left = keysPressed.right = false;
  joystickVector.x = 0;
  joystickVector.y = 0;

  playStartSound();

  gameRunning = true;
  startCountdown();
  scheduleWolfDirectionChanges();

  cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(gameLoop);
}

function endGame() {
  gameRunning = false;

  clearInterval(countdownIntervalId);
  clearInterval(directionChangeIntervalId);
  cancelAnimationFrame(animationFrameId);

  // Update high score if this round beat it
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('catchRemHighScore', String(highScore));
    highScoreEl.textContent = highScore;
  }

  finalScoreEl.textContent = score;
  gameOverOverlay.classList.remove('hidden');
}

/* ---------------------------------------------------------
   Initial setup on page load
   --------------------------------------------------------- */
window.addEventListener('load', () => {
  charSize = sheepEl.offsetWidth || 42;
  // Place characters at a sensible starting spot even before the game starts,
  // so the screen doesn't look empty behind the "Start" overlay.
  const bounds = getBounds();
  sheepPos = { x: bounds.maxX * 0.15, y: bounds.maxY * 0.6 };
  wolfPos = { x: bounds.maxX * 0.8, y: bounds.maxY * 0.25 };
  renderPositions();
});
