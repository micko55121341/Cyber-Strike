/**
 * CyberStrike - 2D Arcade Top-Down Shooter Engine (With Mobile Touch Support & 100 Levels)
 * Built with HTML5 Canvas & Web Audio API
 */

// Canvas & Context Setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const elScore = document.getElementById('hud-score');
const elWave = document.getElementById('hud-wave');
const elLevel = document.getElementById('hud-level');
const elHighScore = document.getElementById('hud-highscore');
const elHealthBar = document.getElementById('hud-health-bar');
const elHealthPct = document.getElementById('hud-health-pct');
const elWeaponName = document.getElementById('hud-weapon-name');
const elWeaponIcon = document.getElementById('hud-weapon-icon');
const elStartScreen = document.getElementById('start-screen');
const elGameOverScreen = document.getElementById('gameover-screen');
const elFinalScore = document.getElementById('final-score');
const elFinalWave = document.getElementById('final-wave');

// Level Selector Modal Elements
const elLevelsModal = document.getElementById('levels-modal');
const elLevelsGrid = document.getElementById('levels-grid');
const elLevelProgressSummary = document.getElementById('level-progress-summary');
const elUnlockToggle = document.getElementById('btn-unlock-toggle');

// Boss HUD Elements
const elBossHud = document.getElementById('boss-hud');
const elBossName = document.getElementById('boss-name');
const elBossHealthBar = document.getElementById('boss-health-bar');
const elBossHealthPct = document.getElementById('boss-health-pct');

// Mobile Touch Elements
const joystickBase = document.getElementById('touch-joystick-base');
const joystickStick = document.getElementById('touch-joystick-stick');
const btnTouchFire = document.getElementById('btn-touch-fire');

// Level System State
let currentLevel = 1;
let maxUnlockedLevel = parseInt(localStorage.getItem('cyberstrike_max_level') || '1');
let unlockAllLevels = false;
let levelStars = JSON.parse(localStorage.getItem('cyberstrike_level_stars') || '{}');
let activeSectorRange = { start: 1, end: 20 };

// Skills Config & State
const SKILL_CONFIG = {
  emp: { cd: 12000, name: 'EMP BLAST', icon: '⚡' },
  dash: { cd: 15000, name: 'SHIELD DASH', icon: '🛡️' },
  orbital: { cd: 22000, name: 'ORBITAL RAY', icon: '🛰️' }
};

let skillCooldowns = { emp: 0, dash: 0, orbital: 0 };
let empShockwaves = [];
let orbitalRays = [];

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

// Active Skill Execution
window.triggerSkill = function(skillType) {
  if (!isPlaying || !player || player.health <= 0) return;
  const now = Date.now();
  if (now < skillCooldowns[skillType]) {
    playSound('hit');
    return;
  }

  if (skillType === 'emp') {
    skillCooldowns.emp = now + SKILL_CONFIG.emp.cd;
    empShockwaves.push({ x: player.x, y: player.y, radius: 10, maxRadius: 380, alpha: 1.0 });
    enemyBullets = []; // Vaporizes all bullets!
    enemies.forEach(e => {
      e.stunnedTimer = 160;
      e.health -= 150;
    });
    screenShake = 22;
    playSound('warning');
    createExplosion(player.x, player.y, '#00f0ff', 35);
  } else if (skillType === 'dash') {
    skillCooldowns.dash = now + SKILL_CONFIG.dash.cd;
    player.dashTimer = 90; // 1.5s Invulnerable Speed Dash
    playSound('powerup');
    screenShake = 12;
    createExplosion(player.x, player.y, '#10b981', 20);
  } else if (skillType === 'orbital') {
    skillCooldowns.orbital = now + SKILL_CONFIG.orbital.cd;
    const targetX = mouse.x || player.x;
    orbitalRays.push({ x: targetX, y: 0, width: 80, height: canvas.height, timer: 75, maxTimer: 75 });
    screenShake = 28;
    playSound('laser');
    createExplosion(targetX, canvas.height / 2, '#a855f7', 40);
  }

  updateSkillsUI();
};

function updateSkillsUI() {
  const now = Date.now();
  ['emp', 'dash', 'orbital'].forEach(st => {
    const cdEl = document.getElementById(`skill-${st}-cd`);
    const btnEl = document.getElementById(`skill-${st}`);
    const touchBtn = document.getElementById(`btn-touch-${st}`);
    const remaining = Math.max(0, skillCooldowns[st] - now);

    if (cdEl) {
      if (remaining > 0) {
        const pct = (remaining / SKILL_CONFIG[st].cd) * 100;
        cdEl.style.height = `${pct}%`;
        cdEl.textContent = `${(remaining / 1000).toFixed(1)}s`;
      } else {
        cdEl.style.height = '0%';
        cdEl.textContent = '';
      }
    }

    if (btnEl) btnEl.disabled = remaining > 0;
    if (touchBtn) touchBtn.style.opacity = remaining > 0 ? '0.4' : '1.0';
  });
}

// Level Selector UI Modal Logic
window.openLevelsModal = function() {
  if (elLevelsModal) elLevelsModal.classList.remove('hidden');
  renderLevelsGrid();
};

window.closeLevelsModal = function() {
  if (elLevelsModal) elLevelsModal.classList.add('hidden');
};

window.switchSectorTab = function(start, end, btnElem) {
  activeSectorRange = { start, end };
  const tabs = document.querySelectorAll('.sector-tab');
  tabs.forEach(t => t.classList.remove('active'));
  if (btnElem) btnElem.classList.add('active');
  renderLevelsGrid();
};

window.toggleUnlockAllLevels = function() {
  unlockAllLevels = !unlockAllLevels;
  if (elUnlockToggle) {
    elUnlockToggle.textContent = unlockAllLevels ? '🔒 LOCK RESTRICTED LEVELS' : '🔓 UNLOCK ALL 100 LEVELS';
  }
  renderLevelsGrid();
};

function renderLevelsGrid() {
  if (!elLevelsGrid) return;
  elLevelsGrid.innerHTML = '';

  if (elLevelProgressSummary) {
    elLevelProgressSummary.textContent = `Unlocked: Level ${maxUnlockedLevel} / 100`;
  }

  for (let lvl = activeSectorRange.start; lvl <= activeSectorRange.end; lvl++) {
    const isUnlocked = unlockAllLevels || lvl <= maxUnlockedLevel;
    const isCurrent = lvl === currentLevel;
    const starsCount = levelStars[lvl] || 0;

    let diffText = 'EASY';
    let diffClass = 'diff-easy';
    if (lvl > 20 && lvl <= 40) { diffText = 'MEDIUM'; diffClass = 'diff-medium'; }
    else if (lvl > 40 && lvl <= 60) { diffText = 'HARD'; diffClass = 'diff-hard'; }
    else if (lvl > 60 && lvl <= 80) { diffText = 'EXTREME'; diffClass = 'diff-extreme'; }
    else if (lvl > 80) { diffText = 'OMEGA'; diffClass = 'diff-omega'; }

    const starStr = isUnlocked ? ('★'.repeat(starsCount) + '☆'.repeat(3 - starsCount)) : '🔒 LOCKED';

    const node = document.createElement('div');
    node.className = `level-node ${isUnlocked ? 'unlocked' : 'locked'} ${isCurrent ? 'current' : ''}`;
    node.innerHTML = `
      <div class="level-num">LVL ${lvl}</div>
      <div class="level-difficulty-badge ${diffClass}">${diffText}</div>
      <div class="level-stars">${starStr}</div>
      <button class="level-btn-play">${isUnlocked ? (isCurrent ? '▶ ACTIVE' : 'DEPLOY') : 'LOCKED'}</button>
    `;

    if (isUnlocked) {
      node.onclick = () => selectLevelAndPlay(lvl);
    }

    elLevelsGrid.appendChild(node);
  }
}

window.selectLevelAndPlay = function(lvl) {
  currentLevel = lvl;
  if (elLevel) elLevel.textContent = `LEVEL ${currentLevel}`;
  closeLevelsModal();
  startGame();
};

// Direct Boss Spawn Handler
window.spawnBossNow = function() {
  if (!isPlaying) {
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
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) {
    return;
  }
  keys[e.code] = true;
  if (e.code === 'KeyR' && isPlaying) {
    startGame();
  }
  if (e.code === 'KeyB') {
    window.spawnBossNow();
  }
  if (e.code === 'KeyQ') {
    window.triggerSkill('emp');
  }
  if (e.code === 'KeyE') {
    window.triggerSkill('dash');
  }
  if (e.code === 'Space' || e.code === 'KeyF') {
    window.triggerSkill('orbital');
  }
  if (e.code === 'Escape') {
    if (typeof closeAccountModal === 'function') closeAccountModal();
    closeLevelsModal();
  }
});
window.addEventListener('keyup', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) {
    return;
  }
  keys[e.code] = false;
});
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
    this.baseSpeed = 5.5;
    this.speed = 5.5;
    this.vx = 0;
    this.vy = 0;
    this.maxHealth = 100;
    this.health = 100;
    this.lastShot = 0;
    this.fireRate = 120; // ms per shot
    this.weaponType = 'laser';
    this.dashTimer = 0; // Shield Dash active frames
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

    // Shield Dash Speed Boost
    if (this.dashTimer > 0) {
      this.dashTimer--;
      this.speed = 11.5;
      createExplosion(this.x, this.y, '#10b981', 2);
    } else {
      this.speed = this.baseSpeed;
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
      const angles = [this.angle - 0.22, this.angle, this.angle + 0.22];
      angles.forEach(a => {
        bullets.push(new Bullet(this.x + Math.cos(a) * 20, this.y + Math.sin(a) * 20, a, 13, '#ff007f', 20));
      });
    } else if (this.weaponType === 'railgun') {
      bullets.push(new Bullet(this.x + cos * 20, this.y + sin * 20, this.angle, 22, '#ffaa00', 65, true));
    }
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Shield Dash Aura Effect
    if (this.dashTimer > 0) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 12, 0, Math.PI * 2);
      ctx.stroke();
    }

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
    ctx.fillStyle = this.dashTimer > 0 ? '#10b981' : '#00f0ff';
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

// Enemy Class with 7 Enemy Types
class Enemy {
  constructor(x, y, type, levelMult = 1.0) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.levelMult = levelMult;
    this.stunnedTimer = 0;

    if (type === 'scout') {
      this.radius = 14;
      this.speed = 3.4 * (1 + (levelMult - 1) * 0.05);
      this.maxHealth = 25 * levelMult;
      this.color = '#ff0055';
      this.scoreValue = 100;
    } else if (type === 'cruiser') {
      this.radius = 22;
      this.speed = 2.0;
      this.maxHealth = 70 * levelMult;
      this.color = '#a855f7';
      this.scoreValue = 250;
    } else if (type === 'tank') {
      this.radius = 32;
      this.speed = 1.2;
      this.maxHealth = 220 * levelMult;
      this.color = '#ffaa00';
      this.scoreValue = 600;
    } else if (type === 'seeker') {
      this.radius = 12;
      this.speed = 4.2;
      this.maxHealth = 40 * levelMult;
      this.color = '#00f0ff';
      this.scoreValue = 300;
    } else if (type === 'sniper') {
      this.radius = 18;
      this.speed = 1.5;
      this.maxHealth = 90 * levelMult;
      this.color = '#10b981';
      this.scoreValue = 450;
      this.aimTimer = 0;
    } else if (type === 'stealth') {
      this.radius = 16;
      this.speed = 2.8;
      this.maxHealth = 110 * levelMult;
      this.color = '#ec4899';
      this.scoreValue = 500;
      this.cloakTimer = 0;
      this.opacity = 1.0;
    } else if (type === 'titan') {
      this.radius = 42;
      this.speed = 0.9;
      this.maxHealth = 480 * levelMult;
      this.color = '#ef4444';
      this.scoreValue = 1200;
    }

    this.health = this.maxHealth;
    this.lastShot = Date.now() + Math.random() * 1000;
  }

  update() {
    if (this.stunnedTimer > 0) {
      this.stunnedTimer--;
      return; // Stunned by EMP!
    }

    const angle = Math.atan2(player.y - this.y, player.x - this.x);

    if (this.type === 'stealth') {
      this.cloakTimer++;
      this.opacity = (this.cloakTimer % 180 < 120) ? 0.2 : 1.0;
    }

    // Movement
    this.x += Math.cos(angle) * this.speed;
    this.y += Math.sin(angle) * this.speed;

    const now = Date.now();

    // Shooting behaviors
    if (this.type === 'cruiser' && now - this.lastShot >= 2200) {
      enemyBullets.push(new Bullet(this.x, this.y, angle, 6.5, '#a855f7', 12));
      this.lastShot = now;
    } else if (this.type === 'tank' && now - this.lastShot >= 1600) {
      [-0.2, 0, 0.2].forEach(off => {
        enemyBullets.push(new Bullet(this.x, this.y, angle + off, 6, '#ffaa00', 14));
      });
      this.lastShot = now;
    } else if (this.type === 'sniper') {
      this.aimTimer++;
      if (this.aimTimer >= 90) {
        enemyBullets.push(new Bullet(this.x, this.y, angle, 16, '#10b981', 30, true));
        playSound('laser');
        this.aimTimer = 0;
      }
    } else if (this.type === 'titan' && now - this.lastShot >= 2000) {
      for (let i = 0; i < 8; i++) {
        const ringA = (Math.PI / 4) * i + (now / 500);
        enemyBullets.push(new Bullet(this.x, this.y, ringA, 5.5, '#ef4444', 10));
      }
      this.lastShot = now;
    }
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.globalAlpha = this.opacity !== undefined ? this.opacity : 1.0;

    if (this.stunnedTimer > 0) {
      ctx.strokeStyle = '#00f0ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 20;
    } else {
      ctx.strokeStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 10;
    }

    ctx.fillStyle = '#0f0514';
    ctx.lineWidth = 2.5;

    const angle = Math.atan2(player.y - this.y, player.x - this.x);
    ctx.rotate(angle);

    ctx.beginPath();
    if (this.type === 'scout') {
      ctx.moveTo(15, 0); ctx.lineTo(-10, -10); ctx.lineTo(-10, 10);
    } else if (this.type === 'cruiser') {
      ctx.moveTo(20, 0); ctx.lineTo(-12, -16); ctx.lineTo(-4, 0); ctx.lineTo(-12, 16);
    } else if (this.type === 'seeker') {
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
    } else if (this.type === 'sniper') {
      ctx.rect(-12, -8, 24, 16);
    } else if (this.type === 'titan') {
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Draw sniper aiming sight line
    if (this.type === 'sniper' && this.aimTimer > 30) {
      ctx.strokeStyle = `rgba(255, 0, 85, ${this.aimTimer / 90})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(800, 0);
      ctx.stroke();
    }

    ctx.restore();
  }
}

// Boss Class with Escalating Tiers
class Boss {
  constructor(x, y, waveNumber) {
    this.x = x;
    this.y = y;
    this.radius = 58;
    this.maxHealth = 1200 + (waveNumber * 400) + (currentLevel * 120);
    this.health = this.maxHealth;

    if (currentLevel > 80) this.name = 'CYBER OMEGA-PRIME';
    else if (currentLevel > 60) this.name = 'APEX ANNIHILATOR';
    else if (currentLevel > 40) this.name = 'VOID MEGASHIELD';
    else if (currentLevel > 20) this.name = 'CYBER DREADNOUGHT';
    else this.name = 'Dominance';

    this.lastShot = 0;
    this.lastSpecial = 0;
    this.lastMinion = 0;
    this.phase = 1;
    this.angle = 0;
    this.rotationSpeed = 0.025;
    this.scoreValue = 4000 + (currentLevel * 200);
    this.hitTimer = 0;
    this.moveTimer = 0;
  }

  update() {
    this.angle += this.rotationSpeed;
    this.moveTimer += 0.025;

    // Smooth floating movement
    this.x = canvas.width / 2 + Math.sin(this.moveTimer) * (canvas.width * 0.32);
    this.y = Math.min(150, this.y + 1.5);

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
    const shootInterval = this.phase === 2 ? 800 : 1400;
    if (now - this.lastShot >= shootInterval) {
      const angleToPlayer = Math.atan2(player.y - this.y, player.x - this.x);
      const spreads = this.phase === 2 ? [-0.3, -0.15, 0, 0.15, 0.3] : [-0.2, 0, 0.2];
      spreads.forEach(off => {
        enemyBullets.push(new Bullet(this.x + Math.cos(angleToPlayer) * 35, this.y + Math.sin(angleToPlayer) * 35, angleToPlayer + off, 6.8, '#ff0055', 14));
      });
      this.lastShot = now;
    }

    // 2. Radial Bullet Ring
    const ringInterval = this.phase === 2 ? 2000 : 3400;
    if (now - this.lastSpecial >= ringInterval) {
      const count = this.phase === 2 ? 20 : 12;
      for (let i = 0; i < count; i++) {
        const ringAngle = (Math.PI * 2 / count) * i + this.angle;
        enemyBullets.push(new Bullet(this.x, this.y, ringAngle, 5.4, '#a855f7', 10));
      }
      this.lastSpecial = now;
    }

    // 3. Minion Spawning
    if (this.phase === 2 && now - this.lastMinion >= 5500) {
      const levelMult = 1 + (currentLevel - 1) * 0.08;
      enemies.push(new Enemy(this.x - 70, this.y, 'scout', levelMult));
      enemies.push(new Enemy(this.x + 70, this.y, 'scout', levelMult));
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

  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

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
    x = Math.random() < 0.5 ? -40 : canvas.width + 40;
    y = Math.random() * canvas.height;
  } else {
    x = Math.random() * canvas.width;
    y = Math.random() < 0.5 ? -40 : canvas.height + 40;
  }

  const levelMult = 1 + (currentLevel - 1) * 0.08;
  const types = ['scout'];

  if (currentLevel >= 2) types.push('scout', 'cruiser');
  if (currentLevel >= 3) types.push('tank', 'seeker');
  if (currentLevel >= 6) types.push('sniper');
  if (currentLevel >= 10) types.push('stealth');
  if (currentLevel >= 15) types.push('titan');

  const type = types[Math.floor(Math.random() * types.length)];
  enemies.push(new Enemy(x, y, type, levelMult));
}

// Level Progression Function
function completeLevel() {
  playSound('powerup');
  createExplosion(canvas.width / 2, canvas.height / 2, '#00f0ff', 60);

  let stars = 1;
  if (player.health >= 80) stars = 3;
  else if (player.health >= 40) stars = 2;

  levelStars[currentLevel] = Math.max(levelStars[currentLevel] || 0, stars);
  localStorage.setItem('cyberstrike_level_stars', JSON.stringify(levelStars));

  maxUnlockedLevel = Math.max(maxUnlockedLevel, currentLevel + 1);
  localStorage.setItem('cyberstrike_max_level', maxUnlockedLevel);

  currentLevel++;
  if (currentLevel > 100) currentLevel = 100;
  if (elLevel) elLevel.textContent = `LEVEL ${currentLevel}`;

  wave = 1;
  waveEnemiesToSpawn = 12 + (currentLevel * 2);
  if (elWave) elWave.textContent = `WAVE 1`;

  updateSkillsUI();
}

// Draw Skills Visual Effects (EMP Rings & Orbital Beams)
function drawSkillsFX() {
  // EMP Shockwaves
  empShockwaves.forEach((sw, swi) => {
    sw.radius += 18;
    sw.alpha -= 0.03;

    ctx.save();
    ctx.strokeStyle = `rgba(0, 240, 255, ${Math.max(0, sw.alpha)})`;
    ctx.lineWidth = 6;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (sw.radius >= sw.maxRadius || sw.alpha <= 0) {
      empShockwaves.splice(swi, 1);
    }
  });

  // Orbital Laser Death Rays
  orbitalRays.forEach((or, ori) => {
    or.timer--;

    ctx.save();
    ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 30;
    ctx.fillRect(or.x - or.width / 2, 0, or.width, canvas.height);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(or.x - 12, 0, 24, canvas.height);

    // Continuous Beam Damage
    enemyBullets = enemyBullets.filter(eb => Math.abs(eb.x - or.x) > or.width / 2);

    enemies.forEach(e => {
      if (Math.abs(e.x - or.x) <= or.width / 2 + e.radius) {
        e.health -= 12;
        createExplosion(e.x, e.y, '#a855f7', 2);
      }
    });

    if (boss && Math.abs(boss.x - or.x) <= or.width / 2 + boss.radius) {
      boss.health -= 15;
      boss.hitTimer = 3;
      updateBossUI();
    }

    ctx.restore();

    if (or.timer <= 0) {
      orbitalRays.splice(ori, 1);
    }
  });
}

// Main Game Loop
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

  drawSkillsFX();
  updateSkillsUI();

  if (waveEnemiesToSpawn > 0) {
    waveSpawnTimer++;
    if (waveSpawnTimer % Math.max(15, 45 - Math.floor(currentLevel * 0.3)) === 0) {
      spawnWaveEnemy();
      waveEnemiesToSpawn--;
    }
  } else if (enemies.length === 0 && !boss) {
    if (wave % 3 === 0) {
      boss = new Boss(canvas.width / 2, -70, wave);
      bossAnnouncementTimer = 200;
      updateBossUI();
      playSound('warning');
    } else {
      wave++;
      if (wave > 3) {
        completeLevel();
      } else {
        waveEnemiesToSpawn = 8 + (wave * 4) + Math.floor(currentLevel * 0.5);
        if (elWave) elWave.textContent = `WAVE ${wave}`;
        playSound('powerup');
      }
    }
  }

  // Boss Arena Visual Effects & Boss Logic
  if (boss) {
    drawBossArena();
    boss.update();
    boss.draw();

    // Player vs Boss Collision
    const distToPlayer = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (distToPlayer < boss.radius + player.radius && player.dashTimer <= 0) {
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
          if (elScore) elScore.textContent = score.toLocaleString();

          powerups.push(new Powerup(boss.x - 35, boss.y, 'spread'));
          powerups.push(new Powerup(boss.x + 35, boss.y, 'railgun'));
          powerups.push(new Powerup(boss.x, boss.y + 25, 'shield'));

          player.health = Math.min(player.maxHealth, player.health + 50);
          updateHealthUI();

          boss = null;
          updateBossUI();

          completeLevel();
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
          if (elScore) elScore.textContent = score.toLocaleString();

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
      if (player.dashTimer <= 0) { // Invulnerable during shield dash
        player.health -= eb.damage;
        screenShake = 12;
        playSound('hit');
        createExplosion(player.x, player.y, '#ff0055', 10);
        updateHealthUI();

        if (player.health <= 0) gameOver();
      }
      enemyBullets.splice(ebi, 1);
    }
  });

  enemies.forEach((e) => {
    e.update();
    e.draw();

    const dist = Math.hypot(e.x - player.x, e.y - player.y);
    if (dist < e.radius + player.radius) {
      if (player.dashTimer > 0) {
        // Ram enemies while dashing deals massive damage to enemies!
        e.health -= 120;
        createExplosion(e.x, e.y, '#10b981', 12);
      } else {
        player.health -= 15;
        screenShake = 18;
        playSound('hit');
        createExplosion(player.x, player.y, '#ff0055', 15);
        updateHealthUI();

        if (player.health <= 0) gameOver();
      }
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
  const pct = Math.max(0, player ? player.health : 100);
  if (elHealthBar) elHealthBar.style.width = `${pct}%`;
  if (elHealthPct) elHealthPct.textContent = `${Math.round(pct)}%`;
}

function startGame() {
  initAudio();
  initStars();

  isPlaying = true;
  score = 0;
  wave = 1;
  waveEnemiesToSpawn = 10 + Math.floor(currentLevel * 1.5);
  boss = null;
  bossAnnouncementTimer = 0;
  empShockwaves = [];
  orbitalRays = [];

  if (elScore) elScore.textContent = '0';
  if (elWave) elWave.textContent = 'WAVE 1';
  if (elLevel) elLevel.textContent = `LEVEL ${currentLevel}`;
  if (elHighScore) elHighScore.textContent = Number(highScore).toLocaleString();

  player = new Player(canvas.width / 2, canvas.height / 2);
  bullets = [];
  enemyBullets = [];
  enemies = [];
  particles = [];
  powerups = [];

  updateHealthUI();
  updateBossUI();
  updateSkillsUI();

  if (elStartScreen) elStartScreen.classList.add('hidden');
  if (elGameOverScreen) elGameOverScreen.classList.add('hidden');

  gameLoop();
}

function gameOver() {
  isPlaying = false;
  playSound('explosion');

  if (score > highScore) {
    highScore = score;
    localStorage.setItem('cyberstrike_highscore', highScore);
  }

  // Update active account record if logged in
  if (window.accountSystem) {
    window.accountSystem.recordMatch(score, wave, currentLevel);
    if (typeof updatePilotHUD === 'function') updatePilotHUD();
  }

  if (elFinalScore) elFinalScore.textContent = score.toLocaleString();
  if (elFinalWave) elFinalWave.textContent = `Wave Reached: ${wave} (Level ${currentLevel})`;

  if (elBossHud) elBossHud.classList.add('hidden');
  if (elGameOverScreen) elGameOverScreen.classList.remove('hidden');
}

// Make functions globally available for HTML onclick attributes
window.startGame = startGame;
window.gameOver = gameOver;
