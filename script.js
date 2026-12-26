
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

const GAME_DURATION = 30;
const SHEEP_SPEED = 4.2;
const WOLF_MAX_SPEED = 6.5;
const HUG_DISTANCE = 34;
const JOYSTICK_RADIUS = 55;

let score = 0;
let highScore = Number(localStorage.getItem('catchRemHighScore')) || 0;
let timeLeft = GAME_DURATION;
let gameRunning = false;

let sheepPos = { x: 0, y: 0 };
let wolfPos = { x: 0, y: 0 };

let wolfSpeed = 2.4;
let wolfAngleOffset = 0;
let charSize = 42;

let countdownIntervalId = null;
let directionChangeIntervalId = null;
let animationFrameId = null;
let hugMessageTimeoutId = null;

highScoreEl.textContent = highScore;

// Keyboard controls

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

// Mobile controls

const joystickVector = { x: 0, y: 0 };
let joystickTouchId = null;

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

  const distance = Math.hypot(dx, dy);

  if (distance > JOYSTICK_RADIUS) {
    dx = (dx / distance) * JOYSTICK_RADIUS;
    dy = (dy / distance) * JOYSTICK_RADIUS;
  }

  joystickStick.style.transform =
    `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

  joystickVector.x = dx / JOYSTICK_RADIUS;
  joystickVector.y = dy / JOYSTICK_RADIUS;
}

function getSheepMoveVector() {
  let x = 0;
  let y = 0;

  if (keysPressed.left) x -= 1;
  if (keysPressed.right) x += 1;
  if (keysPressed.up) y -= 1;
  if (keysPressed.down) y += 1;

  x += joystickVector.x;
  y += joystickVector.y;

  const length = Math.hypot(x, y);

  if (length > 1) {
    x /= length;
    y /= length;
  }

  return { x, y };
}

// Rem's movement

function scheduleWolfDirectionChanges() {
  changeWolfWiggle();

  directionChangeIntervalId = setInterval(() => {
    changeWolfWiggle();
  }, 1500 + Math.random() * 1500);
}

function changeWolfWiggle() {
  wolfAngleOffset = (Math.random() - 0.5) * Math.PI * 0.8;
}

function updateWolfPosition() {
  const bounds = getBounds();

  const dx = wolfPos.x - sheepPos.x;
  const dy = wolfPos.y - sheepPos.y;

  let fleeAngle;

  if (dx === 0 && dy === 0) {
    fleeAngle = Math.random() * Math.PI * 2;
  } else {
    fleeAngle = Math.atan2(dy, dx);
  }

  const finalAngle = fleeAngle + wolfAngleOffset;

  wolfPos.x += Math.cos(finalAngle) * wolfSpeed;
  wolfPos.y += Math.sin(finalAngle) * wolfSpeed;

  wolfPos.x = clamp(wolfPos.x, bounds.minX, bounds.maxX);
  wolfPos.y = clamp(wolfPos.y, bounds.minY, bounds.maxY);
}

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

  const isMoving = move.x !== 0 || move.y !== 0;
  sheepEl.classList.toggle('running', isMoving);
}

function renderPositions() {
  sheepEl.style.transform =
    `translate(${sheepPos.x}px, ${sheepPos.y}px)`;

  wolfEl.style.transform =
    `translate(${wolfPos.x}px, ${wolfPos.y}px)`;
}

function getBounds() {
  return {
    minX: 0,
    minY: 0,
    maxX: gameArea.clientWidth - charSize,
    maxY: gameArea.clientHeight - charSize
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

// Hugs

function checkForHug() {
  const distance = Math.hypot(
    sheepPos.x - wolfPos.x,
    sheepPos.y - wolfPos.y
  );

  if (distance < HUG_DISTANCE) {
    handleHugSuccess();
  }
}

function handleHugSuccess() {
  score += 1;
  scoreEl.textContent = score;

  playHugSound();
  showHugMessage();

  wolfSpeed = Math.min(wolfSpeed + 0.3, WOLF_MAX_SPEED);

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

// Sound effects

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  return audioCtx;
}

function playHugSound() {
  const ctx = getAudioContext();
  const now = ctx.currentTime;

  playNote(ctx, now, 523.25, 0.12);
  playNote(ctx, now + 0.1, 659.25, 0.18);
  playNote(ctx, now + 0.22, 783.99, 0.22);
}

function playNote(ctx, startTime, frequency, duration) {
  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;

  gainNode.gain.setValueAtTime(0, startTime);
  gainNode.gain.linearRampToValueAtTime(0.25, startTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);

  oscillator.start(startTime);
  oscillator.stop(startTime + duration);
}

function playStartSound() {
  const ctx = getAudioContext();
  const now = ctx.currentTime;

  playNote(ctx, now, 392.0, 0.15);
  playNote(ctx, now + 0.1, 523.25, 0.2);
}

// Start and restart

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

window.addEventListener('resize', () => {
  charSize = sheepEl.offsetWidth || charSize;
});

function startGame() {
  score = 0;
  wolfSpeed = 2.4;
  scoreEl.textContent = score;

  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  hugMessageEl.classList.add('hidden');

  charSize = sheepEl.offsetWidth || 42;

  const bounds = getBounds();

  sheepPos = {
    x: bounds.maxX * 0.15,
    y: bounds.maxY * 0.6
  };

  wolfPos = {
    x: bounds.maxX * 0.8,
    y: bounds.maxY * 0.25
  };

  renderPositions();

  keysPressed.up = false;
  keysPressed.down = false;
  keysPressed.left = false;
  keysPressed.right = false;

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

  if (score > highScore) {
    highScore = score;
    localStorage.setItem('catchRemHighScore', String(highScore));
    highScoreEl.textContent = highScore;
  }

  finalScoreEl.textContent = score;
  gameOverOverlay.classList.remove('hidden');
}

window.addEventListener('load', () => {
  charSize = sheepEl.offsetWidth || 42;

  const bounds = getBounds();

  sheepPos = {
    x: bounds.maxX * 0.15,
    y: bounds.maxY * 0.6
  };

  wolfPos = {
    x: bounds.maxX * 0.8,
    y: bounds.maxY * 0.25
  };

  renderPositions();
});
