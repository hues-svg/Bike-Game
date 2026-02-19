/*
  2D Side-Scrolling Motocross Prototype
  Wymagania: czysty HTML/CSS/JS + Canvas API
*/

// =========================
// USTAWIENIA I KONFIGURACJA
// =========================
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let width = window.innerWidth;
let height = window.innerHeight;
canvas.width = width;
canvas.height = height;

const config = {
  // Fizyka globalna
  gravity: 0.45,
  baseSpeed: 4.4,

  // Skok (tap + hold)
  jumpImpulse: 10.5,
  extraHoldForce: 0.42,
  maxHoldFrames: 18,

  // Amortyzator (spring-damper)
  springStrength: 0.1,
  damping: 0.92,

  // Teren
  groundBaseYRatio: 0.68,
  terrainStroke: "#3f3b30",
  terrainFill: "#5e8c3c",

  // Gwiazdki
  starSpacingMin: 400,
  starSpacingMax: 600,
  starCollectRadius: 36,
};

// =========================
// STAN GRY
// =========================
const state = {
  cameraX: 0,
  score: 0,
  time: 0,
  fps: 0,
  frameCount: 0,
  fpsTimer: 0,
  lastTimestamp: 0,
};

const input = {
  spaceDown: false,
  holdFrames: 0,
};

const bike = {
  x: 180,
  y: height * 0.4,
  velocityY: 0,
  grounded: false,
  angle: 0,

  // Geometria
  rearWheelOffsetX: 0,
  frontWheelOffsetX: 70,
  wheelRadius: 22,
  frameHeight: 26,
};

const stars = [];
const particles = [];

let lastGeneratedStarX = 0;

// =========================
// NARZĘDZIA
// =========================
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

// =========================
// FUNKCJA TERENU
// terrainHeight(x) -> wysokość terenu dla świata
// =========================
function terrainHeight(x) {
  const base = height * config.groundBaseYRatio;

  // Falowany teren: kilka sinusów + pseudo-noise
  const wave1 = Math.sin(x * 0.0042) * 75;
  const wave2 = Math.sin(x * 0.012 + 1.1) * 30;
  const wave3 = Math.sin(x * 0.0014 + 2.6) * 95;

  // Perlin-like (deterministyczny mix sinusów)
  const noise =
    Math.sin(x * 0.021) * 8 +
    Math.sin(x * 0.037 + 3.7) * 6 +
    Math.sin(x * 0.057 + 1.4) * 4;

  return base + wave1 + wave2 + wave3 + noise;
}

// =========================
// GENEROWANIE GWIAZDEK
// =========================
function generateStars() {
  const targetX = state.cameraX + width + 1000;

  while (lastGeneratedStarX < targetX) {
    const spacing = rand(config.starSpacingMin, config.starSpacingMax);
    lastGeneratedStarX += spacing;

    const terrainY = terrainHeight(lastGeneratedStarX);
    const starY = terrainY - rand(80, 170);

    stars.push({
      x: lastGeneratedStarX,
      y: starY,
      radius: 11,
      alive: true,
      spin: rand(0, Math.PI * 2),
    });
  }
}

// =========================
// KAMERA
// =========================
function updateCamera() {
  // Kamera śledzi motocykl w osi X
  state.cameraX = bike.x - width * 0.28;
  if (state.cameraX < 0) state.cameraX = 0;
}

// =========================
// INPUT
// =========================
function handleInput() {
  if (input.spaceDown && bike.grounded) {
    // Start skoku
    bike.velocityY = -config.jumpImpulse;
    bike.grounded = false;
    input.holdFrames = 1;
  }

  // Przytrzymanie spacji dodaje siłę przez kilka klatek
  if (input.spaceDown && !bike.grounded && input.holdFrames > 0) {
    if (input.holdFrames < config.maxHoldFrames) {
      bike.velocityY -= config.extraHoldForce;
      input.holdFrames += 1;
    }
  }
}

// =========================
// FIZYKA
// =========================
function updatePhysics() {
  // Ruch w prawo
  bike.x += config.baseSpeed;

  // Grawitacja
  bike.velocityY += config.gravity;
  bike.y += bike.velocityY;

  // Punkt kontaktu tylnego koła
  const rearWheelX = bike.x + bike.rearWheelOffsetX;
  const expectedWheelY = terrainHeight(rearWheelX);
  const actualWheelY = bike.y;

  // Kolizja tylnego koła z terenem
  if (actualWheelY > expectedWheelY) {
    bike.y = expectedWheelY;

    // Spring-damper: compression = expected - actual
    const compression = expectedWheelY - actualWheelY;
    bike.velocityY += compression * config.springStrength;
    bike.velocityY *= config.damping;

    if (Math.abs(bike.velocityY) < 0.35) {
      bike.velocityY = 0;
      bike.grounded = true;
      input.holdFrames = 0;
    }
  } else {
    bike.grounded = false;
  }

  // Nachylenie motocykla zgodnie z terenem
  const sampleA = terrainHeight(rearWheelX);
  const sampleB = terrainHeight(rearWheelX + 50);
  bike.angle = Math.atan2(sampleB - sampleA, 50);

  // Kolizja z gwiazdkami
  for (const star of stars) {
    if (!star.alive) continue;

    const dx = star.x - bike.x;
    const dy = star.y - (bike.y - bike.frameHeight - bike.wheelRadius);
    const dist = Math.hypot(dx, dy);

    if (dist < config.starCollectRadius) {
      star.alive = false;
      state.score += 1;

      // Krótki efekt wizualny
      for (let i = 0; i < 12; i++) {
        particles.push({
          x: star.x,
          y: star.y,
          vx: rand(-2.8, 2.8),
          vy: rand(-2.8, 2.8),
          life: rand(18, 34),
          maxLife: 34,
          size: rand(2, 4),
        });
      }
    }
  }

  // Aktualizacja cząsteczek
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.06;
    p.life -= 1;

    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  // Sprzątanie starych gwiazdek poza kamerą
  for (let i = stars.length - 1; i >= 0; i--) {
    if (stars[i].x < state.cameraX - 500 || !stars[i].alive) {
      // usuwamy zebrane i bardzo stare
      if (!stars[i].alive || stars[i].x < state.cameraX - 500) {
        stars.splice(i, 1);
      }
    }
  }
}

// =========================
// RYSOWANIE TŁA (PARALLAX)
// =========================
function renderParallax() {
  // Niebo (gradient)
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#7ec8ff");
  sky.addColorStop(1, "#d8f1ff");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Dalekie góry (wolniejszy scroll)
  const farScroll = state.cameraX * 0.2;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 40; sx += 20) {
    const wx = sx + farScroll;
    const y = height * 0.52 + Math.sin(wx * 0.0015) * 40 + Math.sin(wx * 0.0031) * 18;
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = "#7fa0bf";
  ctx.fill();

  // Bliższe wzgórza (średni scroll)
  const midScroll = state.cameraX * 0.45;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let sx = 0; sx <= width + 20; sx += 14) {
    const wx = sx + midScroll;
    const y = height * 0.64 + Math.sin(wx * 0.0026 + 1.2) * 42 + Math.sin(wx * 0.0063) * 14;
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = "#6f946f";
  ctx.fill();
}

// =========================
// RYSOWANIE TERENU
// =========================
function renderTerrain() {
  const startX = state.cameraX - 40;
  const endX = state.cameraX + width + 40;

  ctx.beginPath();
  ctx.moveTo(-40, height);

  for (let wx = startX; wx <= endX; wx += 8) {
    const sx = wx - state.cameraX;
    const sy = terrainHeight(wx);
    ctx.lineTo(sx, sy);
  }

  ctx.lineTo(width + 40, height);
  ctx.closePath();
  ctx.fillStyle = config.terrainFill;
  ctx.fill();

  ctx.strokeStyle = config.terrainStroke;
  ctx.lineWidth = 3;
  ctx.stroke();
}

// =========================
// RYSOWANIE GWIAZDEK
// =========================
function drawStarShape(x, y, r, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(angle - Math.PI / 2) * radius;
    const py = Math.sin(angle - Math.PI / 2) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#ffd84d";
  ctx.fill();
  ctx.strokeStyle = "#e5aa1a";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function renderStars() {
  for (const star of stars) {
    if (!star.alive) continue;
    star.spin += 0.05;

    const sx = star.x - state.cameraX;
    const sy = star.y;
    drawStarShape(sx, sy, star.radius, star.spin);
  }
}

function renderParticles() {
  for (const p of particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffe57f";
    ctx.beginPath();
    ctx.arc(p.x - state.cameraX, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// =========================
// RYSOWANIE MOTOCYKLA
// =========================
function renderBike() {
  const rearX = bike.x - state.cameraX;
  const rearY = bike.y;
  const frontX = rearX + bike.frontWheelOffsetX;
  const frontWorldY = terrainHeight(bike.x + bike.frontWheelOffsetX);
  const frontY = Math.min(frontWorldY, bike.y + 28);

  const bodyX = rearX + 36;
  const bodyY = rearY - bike.wheelRadius - bike.frameHeight;

  ctx.save();
  ctx.translate(rearX, rearY);
  ctx.rotate(bike.angle);
  ctx.translate(-rearX, -rearY);

  // Koła
  ctx.fillStyle = "#1f1f1f";
  ctx.strokeStyle = "#444";
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.arc(rearX, rearY, bike.wheelRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(frontX, frontY, bike.wheelRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ramka motocykla
  ctx.strokeStyle = "#d43f3f";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(rearX, rearY - bike.wheelRadius);
  ctx.lineTo(bodyX, bodyY);
  ctx.lineTo(frontX, frontY - bike.wheelRadius);
  ctx.stroke();

  // Dodatkowa belka ramy
  ctx.strokeStyle = "#922";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bodyX, bodyY);
  ctx.lineTo(rearX + 15, rearY - bike.wheelRadius - 8);
  ctx.lineTo(frontX - 15, frontY - bike.wheelRadius - 8);
  ctx.stroke();

  // Amortyzator (wizualnie)
  const shockTopX = bodyX + 8;
  const shockTopY = bodyY + 4;
  const shockBottomX = rearX + 8;
  const shockBottomY = rearY - bike.wheelRadius + 3;

  ctx.strokeStyle = "#cfd8dc";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(shockTopX, shockTopY);
  ctx.lineTo(shockBottomX, shockBottomY);
  ctx.stroke();

  // Kierownica
  ctx.strokeStyle = "#202020";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(frontX - 5, frontY - bike.wheelRadius - 12);
  ctx.lineTo(frontX + 8, frontY - bike.wheelRadius - 22);
  ctx.stroke();

  // Kierowca (prosty)
  ctx.fillStyle = "#263238";
  ctx.beginPath();
  ctx.arc(bodyX - 2, bodyY - 18, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// =========================
// UI
// =========================
function renderUI() {
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(14, 14, 220, 76);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 20px Arial";
  ctx.fillText(`Score: ${state.score}`, 26, 42);

  ctx.font = "14px Arial";
  ctx.fillText(`FPS: ${state.fps}`, 26, 62);
  ctx.fillText("Space = Jump", 26, 82);
}

// =========================
// GŁÓWNE RENDEROWANIE
// =========================
function render() {
  renderParallax();
  renderTerrain();
  renderStars();
  renderParticles();
  renderBike();
  renderUI();
}

// =========================
// PĘTLA GRY
// =========================
function gameLoop(timestamp) {
  if (!state.lastTimestamp) state.lastTimestamp = timestamp;
  const deltaMs = timestamp - state.lastTimestamp;
  state.lastTimestamp = timestamp;

  state.time += deltaMs;
  state.frameCount += 1;
  state.fpsTimer += deltaMs;
  if (state.fpsTimer >= 500) {
    state.fps = Math.round((state.frameCount * 1000) / state.fpsTimer);
    state.frameCount = 0;
    state.fpsTimer = 0;
  }

  handleInput();
  updatePhysics();
  generateStars();
  updateCamera();
  render();

  requestAnimationFrame(gameLoop);
}

// =========================
// EVENTY
// =========================
window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (!input.spaceDown) {
      input.spaceDown = true;
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    input.spaceDown = false;
    input.holdFrames = 0;
  }
});

window.addEventListener("resize", () => {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
});

// Inicjalizacja pozycji na terenie
bike.y = terrainHeight(bike.x);

// Start
generateStars();
requestAnimationFrame(gameLoop);

/*
Jak dostroić fizykę:
- gravity: zwiększ, aby motocykl szybciej opadał; zmniejsz, aby skoki były bardziej "pływające".
- springStrength: większa wartość = twardszy, bardziej "odbijający" amortyzator.
- damping: bliżej 1.0 = dłuższe drgania; niższe wartości = szybsze tłumienie i stabilizacja.
*/
