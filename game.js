/**
 * CyberStrike - 2D Arcade Top-Down Shooter Engine (With Mobile Touch Support)
 * Built with HTML5 Canvas & Web Audio API
 */

// Canvas & Context Setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const elScore = document.getElementById('hud-score');
const elWave = document.getElementById('hud-wave');
const elHighScore = document.getElementById('hud-highscore');
const elHealthBar = document.getElementById('hud-health-bar');
const elHealthPct = document.getElementById('hud-health-pct');
const elWeaponName = document.getElementById('hud-weapon-name');
const elWeaponIcon = document.getElementById('hud-weapon-icon');
const elStartScreen = document.getElementById('start-screen');
const elGameOverScreen = document.getElementById('gameover-screen');
const elFinalScore = document.getElementById('final-score');
const elFinalWave = document.getElementById('final-wave');

// Boss HUD Elements
const elBossHud = document.getElementById('boss-hud');
const elBossName = document.getElementById('boss-name');
const elBossHealthBar = document.getElementById('boss-health-bar');
const elBossHealthPct = document.getElementById('boss-health-pct');

// Mobile Touch Elements
const joystickBase = document.getElementById('touch-joystick-base');
const joystickStick = document.getElementById('touch-joystick-stick');
const btnTouchFire = document.getElementById('btn-touch-fire');

// Game State
let isPlaying = false;
let score = 0;
let highScore = localStorage.getItem('cyberstrike_highscore') || 0;
let wave = 1;
let waveEnemiesToSpawn = 10;
let waveSpawnTimer = 0;
let screenShake = 0;

// Boss State
let boss = null;
let bossAnnouncementTimer = 0;
let arenaGridPulse = 0;

// Inputs
const keys = {};
const mouse = { x: 0, y: 0, isDown: false };
const touchMoveVector = { x: 0, y: 0 };
let isTouchFiring = false;

// Web Audio API Procedural Sound Synthesizer
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
}

function playSound(type) {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'laser') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.12);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'explosion') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'powerup') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.2);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'hit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.08);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'warning') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(440, now + 0.15);
      osc.frequency.setValueAtTime(220, now + 0.3);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'boss_explode') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(20, now + 0.8);
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.8);
    }
  } catch (e) {}
}

// Window Resize Handler
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Direct Boss Spawn Handler
window.spawnBossNow = function() {
  if (!isGameRunning) {
    startGame();
  }
  enemies = [];
  waveEnemiesToSpawn = 0;
  boss = new Boss(canvas.width / 2, -70, wave);
  bossAnnouncementTimer = 200;
  updateBossUI();
  playSound('warning');
};

// Event Listeners (Keyboard & Mouse)
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyR' && isGameRunning) {
    startGame();
  }
  if (e.code === 'KeyB') {
    window.spawnBossNow();
  }
});
window.addEventListener('keyup', e => keys[e.code] = false);
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
window.addEventListener('mousedown', () => mouse.isDown = true);
window.addEventListener('mouseup', () => mouse.isDown = false);

// Mobile Touch Control Handlers
if (joystickBase) {
  let joystickTouchId = null;

  function handleJoystickTouch(e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (joystickTouchId === null || touch.identifier === joystickTouchId) {
        joystickTouchId = touch.identifier;
        const rect = joystickBase.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const dx = touch.clientX - centerX;
        const dy = touch.clientY - centerY;
        const dist = Math.hypot(dx, dy);
        const maxDist = rect.width / 2 - 10;

        const angle = Math.atan2(dy, dx);
        const clampedDist = Math.min(dist, maxDist);

        const stickX = Math.cos(angle) * clampedDist;
        const stickY = Math.sin(angle) * clampedDist;

        if (joystickStick) {
          joystickStick.style.transform = `translate(${stickX}px, ${stickY}px)`;
        }

        touchMoveVector.x = (Math.cos(angle) * clampedDist) / maxDist;
        touchMoveVector.y = (Math.sin(angle) * clampedDist) / maxDist;
      }
    }
  }

  function resetJoystick(e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joystickTouchId) {
        joystickTouchId = null;
        touchMoveVector.x = 0;
        touchMoveVector.y = 0;
        if (joystickStick) {
          joystickStick.style.transform = 'translate(0px, 0px)';
        }
      }
    }
  }

  joystickBase.addEventListener('touchstart', handleJoystickTouch, { passive: false });
  joystickBase.addEventListener('touchmove', handleJoystickTouch, { passive: false });
  joystickBase.addEventListener('touchend', resetJoystick, { passive: false });
  joystickBase.addEventListener('touchcancel', resetJoystick, { passive: false });
}

if (btnTouchFire) {
  btnTouchFire.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isTouchFiring = true;
  }, { passive: false });

  btnTouchFire.addEventListener('touchend', (e) => {
    e.preventDefault();
    isTouchFiring = false;
  }, { passive: false });
}

// Game Entities
let player = null;
let bullets = [];
let enemyBullets = [];
let enemies = [];
let particles = [];
let powerups = [];
let stars = [];

// Initialize Stars Background
function initStars() {
  stars = [];
  for (let i = 0; i < 150; i++) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2 + 0.5,
      alpha: Math.random() * 0.8 + 0.2
    });
  }
}

// Player Class
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 18;
    this.angle = 0;
    this.speed = 5.5;
    this.vx = 0;
    this.vy = 0;
    this.maxHealth = 100;
    this.health = 100;
    this.lastShot = 0;
    this.fireRate = 120; // ms per shot
    this.weaponType = 'laser';
  }

  update() {
    let dx = 0;
    let dy = 0;

    // Keyboard Input
    if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

    // Touch Joystick Input
    if (touchMoveVector.x !== 0 || touchMoveVector.y !== 0) {
      dx = touchMoveVector.x;
      dy = touchMoveVector.y;
    } else if (dx !== 0 && dy !== 0) {
      dx *= 0.7071;
      dy *= 0.7071;
    }

    this.vx = dx * this.speed;
    this.vy = dy * this.speed;

    this.x += this.vx;
    this.y += this.vy;

    // Boundaries
    this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
    this.y = Math.max(this.radius, Math.min(canvas.height - this.radius, this.y));

    // Aim angle logic (Mouse or Nearest Enemy on Mobile)
    if (touchMoveVector.x !== 0 || touchMoveVector.y !== 0) {
      // Auto-aim towards nearest enemy on mobile, or facing movement direction
      let nearestEnemy = null;
      let minDist = 9999;
      enemies.forEach(e => {
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < minDist) {
          minDist = d;
          nearestEnemy = e;
        }
      });

      if (nearestEnemy) {
        this.angle = Math.atan2(nearestEnemy.y - this.y, nearestEnemy.x - this.x);
      } else {
        this.angle = Math.atan2(touchMoveVector.y, touchMoveVector.x);
      }
    } else {
      this.angle = Math.atan2(mouse.y - this.y, mouse.x - this.x);
    }

    // Shooting Trigger
    const isFiring = mouse.isDown || isTouchFiring;
    if (isFiring && Date.now() - this.lastShot >= this.fireRate) {
      this.shoot();
      this.lastShot = Date.now();
    }

    // Engine Particles
    if (dx !== 0 || dy !== 0) {
      createEngineParticle(this.x - Math.cos(this.angle) * 15, this.y - Math.sin(this.angle) * 15);
    }
  }

  shoot() {
    playSound('laser');
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);

    if (this.weaponType === 'laser') {
      bullets.push(new Bullet(this.x + cos * 20, this.y + sin * 20, this.angle, 14, '#00f0ff', 25));
    } else if (this.weaponType === 'spread') {
      const angles = [this.angle - 0.2, this.angle, this.angle + 0.2];
      angles.forEach(a => {
        bullets.push(new Bullet(this.x + Math.cos(a) * 20, this.y + Math.sin(a) * 20, a, 13, '#ff007f', 20));
      });
    } else if (this.weaponType === 'railgun') {
      bullets.push(new Bullet(this.x + cos * 20, this.y + sin * 20, this.angle, 22, '#ffaa00', 60, true));
    }
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Draw Ship Hull
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#0a101f';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12;

    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-14, -14);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Core Glow
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// Bullet Class
class Bullet {
  constructor(x, y, angle, speed, color, damage, isPiercing = false) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = speed;
    this.color = color;
    this.damage = damage;
    this.isPiercing = isPiercing;
    this.radius = 4;
    this.life = 0;
    this.maxLife = 90;
  }

  update() {
    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;
    this.life++;
  }

  draw() {
    ctx.save();
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Enemy Class
class Enemy {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.radius = type === 'scout' ? 14 : (type === 'cruiser' ? 22 : 32);
    this.speed = type === 'scout' ? 3.2 : (type === 'cruiser' ? 2.0 : 1.2);
    this.maxHealth = type === 'scout' ? 25 : (type === 'cruiser' ? 70 : 220);
    this.health = this.maxHealth;
    this.color = type === 'scout' ? '#ff0055' : (type === 'cruiser' ? '#a855f7' : '#ffaa00');
    this.scoreValue = type === 'scout' ? 100 : (type === 'cruiser' ? 250 : 600);
    this.lastShot = 0;
  }

  update() {
    const angle = Math.atan2(player.y - this.y, player.x - this.x);
    this.x += Math.cos(angle) * this.speed;
    this.y += Math.sin(angle) * this.speed;

    if (this.type === 'cruiser' || this.type === 'tank') {
      const shootInterval = this.type === 'cruiser' ? 2200 : 1600;
      if (Date.now() - this.lastShot >= shootInterval) {
        enemyBullets.push(new Bullet(this.x, this.y, angle, 6, '#ff0055', 12));
        this.lastShot = Date.now();
      }
    }
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = this.color;
    ctx.fillStyle = '#0f0514';
    ctx.lineWidth = 2;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 10;

    const angle = Math.atan2(player.y - this.y, player.x - this.x);
    ctx.rotate(angle);

    ctx.beginPath();
    if (this.type === 'scout') {
      ctx.moveTo(15, 0);
      ctx.lineTo(-10, -10);
      ctx.lineTo(-10, 10);
    } else if (this.type === 'cruiser') {
      ctx.moveTo(20, 0);
      ctx.lineTo(-12, -16);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-12, 16);
    } else {
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

// Boss Class
class Boss {
  constructor(x, y, waveNumber) {
    this.x = x;
    this.y = y;
    this.radius = 56;
    this.maxHealth = 1000 + (waveNumber * 500);
    this.health = this.maxHealth;
    this.name = waveNumber >= 9 ? 'CYBER OMEGA-PRIME' : (waveNumber >= 6 ? 'VOID MEGASHIELD' : 'CYBER DREADNOUGHT');
    this.lastShot = 0;
    this.lastSpecial = 0;
    this.lastMinion = 0;
    this.phase = 1;
    this.angle = 0;
    this.rotationSpeed = 0.025;
    this.scoreValue = 3500 + (waveNumber * 1000);
    this.hitTimer = 0;
    this.moveTimer = 0;
  }

  update() {
    this.angle += this.rotationSpeed;
    this.moveTimer += 0.025;

    // Smooth floating movement across top half of screen
    this.x = canvas.width / 2 + Math.sin(this.moveTimer) * (canvas.width * 0.32);
    this.y = Math.min(150, this.y + 1.5); // Move into arena from top

    // Phase 2 check
    if (this.health <= this.maxHealth * 0.5 && this.phase === 1) {
      this.phase = 2;
      this.rotationSpeed = 0.05;
      screenShake = 22;
      playSound('warning');
      createExplosion(this.x, this.y, '#ff0055', 35);
    }

    if (this.hitTimer > 0) this.hitTimer--;

    const now = Date.now();

    // 1. Primary Targeted Fire
    const shootInterval = this.phase === 2 ? 900 : 1500;
    if (now - this.lastShot >= shootInterval) {
      const angleToPlayer = Math.atan2(player.y - this.y, player.x - this.x);
      const spreads = this.phase === 2 ? [-0.3, -0.15, 0, 0.15, 0.3] : [-0.2, 0, 0.2];
      spreads.forEach(off => {
        enemyBullets.push(new Bullet(this.x + Math.cos(angleToPlayer) * 35, this.y + Math.sin(angleToPlayer) * 35, angleToPlayer + off, 6.5, '#ff0055', 14));
      });
      this.lastShot = now;
    }

    // 2. Radial Bullet Ring
    const ringInterval = this.phase === 2 ? 2200 : 3600;
    if (now - this.lastSpecial >= ringInterval) {
      const count = this.phase === 2 ? 18 : 12;
      for (let i = 0; i < count; i++) {
        const ringAngle = (Math.PI * 2 / count) * i + this.angle;
        enemyBullets.push(new Bullet(this.x, this.y, ringAngle, 5.2, '#a855f7', 10));
      }
      this.lastSpecial = now;
    }

    // 3. Minion Spawning
    if (this.phase === 2 && now - this.lastMinion >= 6000) {
      enemies.push(new Enemy(this.x - 70, this.y, 'scout'));
      enemies.push(new Enemy(this.x + 70, this.y, 'scout'));
      playSound('warning');
      this.lastMinion = now;
    }
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);

    const borderColor = this.phase === 2 ? '#ff0055' : '#ffaa00';
    const hullColor = this.hitTimer > 0 ? '#ffffff' : (this.phase === 2 ? '#2b0615' : '#120b1c');

    ctx.shadowColor = borderColor;
    ctx.shadowBlur = this.phase === 2 ? 30 : 18;

    // Outer Rotating Shield Wings
    ctx.save();
    ctx.rotate(-this.angle * 1.6);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.fillStyle = hullColor;

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const rx = Math.cos(a) * (this.radius + 14);
      const ry = Math.sin(a) * (this.radius + 14);
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Central Core Hull
    ctx.save();
    ctx.rotate(this.angle);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.arc(0, 0, this.radius - 8, 0, Math.PI * 2);
    ctx.fillStyle = '#061022';
    ctx.fill();
    ctx.stroke();

    // Inner Glowing Core
    ctx.fillStyle = this.phase === 2 ? '#ff0055' : '#ffaa00';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();

    // Turrets
    for (let i = 0; i < 4; i++) {
      const ca = (Math.PI / 2) * i;
      ctx.fillStyle = borderColor;
      ctx.fillRect(Math.cos(ca) * 36 - 5, Math.sin(ca) * 36 - 5, 10, 10);
    }

    ctx.restore();
    ctx.restore();
  }
}

function updateBossUI() {
  if (!boss) {
    if (elBossHud) elBossHud.classList.add('hidden');
    return;
  }

  if (elBossHud) elBossHud.classList.remove('hidden');
  if (elBossName) elBossName.textContent = `⚠️ ${boss.name}`;

  const pct = Math.max(0, (boss.health / boss.maxHealth) * 100);
  if (elBossHealthBar) elBossHealthBar.style.width = `${pct}%`;
  if (elBossHealthPct) elBossHealthPct.textContent = `${Math.round(pct)}%`;
}

function drawBossArena() {
  if (!boss) return;

  arenaGridPulse += 0.04;
  const pulseAlpha = Math.sin(arenaGridPulse) * 0.25 + 0.35;

  ctx.save();
  ctx.strokeStyle = `rgba(255, 0, 85, ${pulseAlpha})`;
  ctx.lineWidth = 4;

  // Red Arena Lock Borders
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Corner Brackets
  const len = 40;
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ff0055';

  // Top Left
  ctx.beginPath();
  ctx.moveTo(10, 10 + len); ctx.lineTo(10, 10); ctx.lineTo(10 + len, 10);
  ctx.stroke();

  // Top Right
  ctx.beginPath();
  ctx.moveTo(canvas.width - 10 - len, 10); ctx.lineTo(canvas.width - 10, 10); ctx.lineTo(canvas.width - 10, 10 + len);
  ctx.stroke();

  // Bottom Left
  ctx.beginPath();
  ctx.moveTo(10, canvas.height - 10 - len); ctx.lineTo(10, canvas.height - 10); ctx.lineTo(10 + len, canvas.height - 10);
  ctx.stroke();

  // Bottom Right
  ctx.beginPath();
  ctx.moveTo(canvas.width - 10 - len, canvas.height - 10); ctx.lineTo(canvas.width - 10, canvas.height - 10); ctx.lineTo(canvas.width - 10, canvas.height - 10 - len);
  ctx.stroke();

  // Boss Area Warning Text Overlay
  if (bossAnnouncementTimer > 0) {
    bossAnnouncementTimer--;
    ctx.fillStyle = `rgba(255, 0, 85, ${Math.min(1, bossAnnouncementTimer / 30)})`;
    ctx.font = '900 2.2rem "Orbitron", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff0055';
    ctx.shadowBlur = 20;
    ctx.fillText('⚠️ BOSS ENCOUNTER DETECTED ⚠️', canvas.width / 2, canvas.height / 2 - 30);

    ctx.font = '700 1.2rem "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`ARENA LOCK PROTOCOL: ${boss.name}`, canvas.width / 2, canvas.height / 2 + 15);
  }

  ctx.restore();
}

// Particle FX
function createExplosion(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 5 + 1;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: Math.random() * 3 + 1,
      color: color,
      alpha: 1.0,
      decay: Math.random() * 0.03 + 0.015
    });
  }
}

function createEngineParticle(x, y) {
  particles.push({
    x, y,
    vx: (Math.random() - 0.5) * 1.5,
    vy: (Math.random() - 0.5) * 1.5,
    radius: Math.random() * 2 + 1,
    color: '#00f0ff',
    alpha: 0.8,
    decay: 0.05
  });
}

// Powerup Class
class Powerup {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.radius = 12;
    this.color = type === 'shield' ? '#10b981' : (type === 'spread' ? '#ff007f' : '#ffaa00');
  }

  draw() {
    ctx.save();
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function spawnWaveEnemy() {
  let x, y;
  if (Math.random() < 0.5) {
    x = Math.random() < 0.5 ? -30 : canvas.width + 30;
    y = Math.random() * canvas.height;
  } else {
    x = Math.random() * canvas.width;
    y = Math.random() < 0.5 ? -30 : canvas.height + 30;
  }

  const types = ['scout', 'scout', 'cruiser'];
  if (wave >= 3) types.push('tank');
  const type = types[Math.floor(Math.random() * types.length)];

  enemies.push(new Enemy(x, y, type));
}

// Game Loop
function gameLoop() {
  if (!isPlaying) return;

  ctx.fillStyle = 'rgba(4, 6, 12, 0.35)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (screenShake > 0) {
    ctx.save();
    const rx = (Math.random() - 0.5) * screenShake;
    const ry = (Math.random() - 0.5) * screenShake;
    ctx.translate(rx, ry);
    screenShake *= 0.85;
    if (screenShake < 0.5) screenShake = 0;
  }

  stars.forEach(s => {
    ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  });

  player.update();
  player.draw();

  if (waveEnemiesToSpawn > 0) {
    waveSpawnTimer++;
    if (waveSpawnTimer % 45 === 0) {
      spawnWaveEnemy();
      waveEnemiesToSpawn--;
    }
  } else if (enemies.length === 0 && !boss) {
    if (wave % 2 === 1) {
      // Trigger Boss Encounter!
      boss = new Boss(canvas.width / 2, -70, wave);
      bossAnnouncementTimer = 200;
      updateBossUI();
      playSound('warning');
    } else {
      wave++;
      waveEnemiesToSpawn = 8 + (wave * 4);
      elWave.textContent = `WAVE ${wave}`;
      playSound('powerup');
    }
  }

  // Boss Arena Visual Effects & Boss Logic
  if (boss) {
    drawBossArena();
    boss.update();
    boss.draw();

    // Check Player Collision with Boss Hull
    const distToPlayer = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (distToPlayer < boss.radius + player.radius) {
      player.health -= 1.2;
      screenShake = 14;
      playSound('hit');
      createExplosion(player.x, player.y, '#ff0055', 3);
      updateHealthUI();

      if (player.health <= 0) gameOver();
    }
  }

  bullets.forEach((b, bi) => {
    b.update();
    b.draw();

    // Player Bullets vs Boss Collision
    if (boss) {
      const distToBoss = Math.hypot(b.x - boss.x, b.y - boss.y);
      if (distToBoss < b.radius + boss.radius) {
        boss.health -= b.damage;
        boss.hitTimer = 4;
        createExplosion(b.x, b.y, b.color, 6);
        if (!b.isPiercing) bullets.splice(bi, 1);

        updateBossUI();

        if (boss.health <= 0) {
          playSound('boss_explode');
          createExplosion(boss.x, boss.y, '#ff0055', 65);
          createExplosion(boss.x, boss.y, '#ffaa00', 45);
          createExplosion(boss.x, boss.y, '#00f0ff', 35);
          screenShake = 35;
          score += boss.scoreValue;
          elScore.textContent = score.toLocaleString();

          // Spawn Reward Powerups
          powerups.push(new Powerup(boss.x - 35, boss.y, 'spread'));
          powerups.push(new Powerup(boss.x + 35, boss.y, 'railgun'));
          powerups.push(new Powerup(boss.x, boss.y + 25, 'shield'));

          player.health = Math.min(player.maxHealth, player.health + 50);
          updateHealthUI();

          boss = null;
          updateBossUI();

          wave++;
          waveEnemiesToSpawn = 8 + (wave * 4);
          elWave.textContent = `WAVE ${wave}`;
          playSound('powerup');
        }
      }
    }

    enemies.forEach((e, ei) => {
      const dist = Math.hypot(b.x - e.x, b.y - e.y);
      if (dist < b.radius + e.radius) {
        e.health -= b.damage;
        createExplosion(b.x, b.y, b.color, 5);
        if (!b.isPiercing) bullets.splice(bi, 1);

        if (e.health <= 0) {
          playSound('explosion');
          createExplosion(e.x, e.y, e.color, 24);
          score += e.scoreValue;
          elScore.textContent = score.toLocaleString();

          if (Math.random() < 0.15) {
            const types = ['shield', 'spread', 'railgun'];
            powerups.push(new Powerup(e.x, e.y, types[Math.floor(Math.random() * types.length)]));
          }

          enemies.splice(ei, 1);
        }
      }
    });

    if (b.life >= b.maxLife || b.x < 0 || b.x > canvas.width || b.y < 0 || b.y > canvas.height) {
      bullets.splice(bi, 1);
    }
  });

  enemyBullets.forEach((eb, ebi) => {
    eb.update();
    eb.draw();

    const dist = Math.hypot(eb.x - player.x, eb.y - player.y);
    if (dist < eb.radius + player.radius) {
      player.health -= eb.damage;
      screenShake = 12;
      playSound('hit');
      createExplosion(player.x, player.y, '#ff0055', 10);
      updateHealthUI();
      enemyBullets.splice(ebi, 1);

      if (player.health <= 0) gameOver();
    }
  });

  enemies.forEach((e) => {
    e.update();
    e.draw();

    const dist = Math.hypot(e.x - player.x, e.y - player.y);
    if (dist < e.radius + player.radius) {
      player.health -= 15;
      screenShake = 18;
      playSound('hit');
      createExplosion(player.x, player.y, '#ff0055', 15);
      updateHealthUI();

      if (player.health <= 0) gameOver();
    }
  });

  powerups.forEach((pu, pui) => {
    pu.draw();
    const dist = Math.hypot(pu.x - player.x, pu.y - player.y);
    if (dist < pu.radius + player.radius) {
      playSound('powerup');
      if (pu.type === 'shield') {
        player.health = Math.min(player.maxHealth, player.health + 35);
        updateHealthUI();
      } else {
        player.weaponType = pu.type;
        if (elWeaponName) elWeaponName.textContent = pu.type === 'spread' ? 'SPREAD CANNON' : 'RAILGUN BEAM';
        if (elWeaponIcon) elWeaponIcon.textContent = pu.type === 'spread' ? '💥' : '⚡';
      }
      powerups.splice(pui, 1);
    }
  });

  particles.forEach((p, pi) => {
    p.x += p.vx;
    p.y += p.vy;
    p.alpha -= p.decay;

    if (p.alpha <= 0) {
      particles.splice(pi, 1);
    } else {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1.0;
    }
  });

  if (screenShake > 0) ctx.restore();

  requestAnimationFrame(gameLoop);
}

function updateHealthUI() {
  const pct = Math.max(0, player.health);
  if (elHealthBar) elHealthBar.style.width = `${pct}%`;
  if (elHealthPct) elHealthPct.textContent = `${Math.round(pct)}%`;
}

function startGame() {
  initAudio();
  initStars();

  isPlaying = true;
  score = 0;
  wave = 1;
  waveEnemiesToSpawn = 10;
  boss = null;
  bossAnnouncementTimer = 0;
  
  if (elScore) elScore.textContent = '0';
  if (elWave) elWave.textContent = 'WAVE 1';
  if (elHighScore) elHighScore.textContent = highScore.toLocaleString();

  player = new Player(canvas.width / 2, canvas.height / 2);
  bullets = [];
  enemyBullets = [];
  enemies = [];
  particles = [];
  powerups = [];

  updateHealthUI();
  updateBossUI();

  elStartScreen.classList.add('hidden');
  elGameOverScreen.classList.add('hidden');

  gameLoop();
}

function gameOver() {
  isPlaying = false;
  playSound('explosion');

  if (score > highScore) {
    highScore = score;
    localStorage.setItem('cyberstrike_highscore', highScore);
  }

  if (elFinalScore) elFinalScore.textContent = score.toLocaleString();
  if (elFinalWave) elFinalWave.textContent = `Wave Reached: ${wave}`;

  if (elBossHud) elBossHud.classList.add('hidden');
  elGameOverScreen.classList.remove('hidden');
}
