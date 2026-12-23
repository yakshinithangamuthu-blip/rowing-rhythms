const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const hudTime = document.getElementById("hud-time");
const hudScore = document.getElementById("hud-score");
const hudDistance = document.getElementById("hud-distance");
const hudCombo = document.getElementById("hud-combo");
const hudAccuracy = document.getElementById("hud-accuracy");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

// Layout proportions
const SKY_HEIGHT = 130;
const BANK_HEIGHT = 26;
const WATER_TOP = SKY_HEIGHT + BANK_HEIGHT;
const WATER_HEIGHT = GAME_HEIGHT - WATER_TOP;
const LANE_COUNT = 4;
const LANE_HEIGHT = WATER_HEIGHT / LANE_COUNT;

// Environment scroll state (will be driven by boat speed in later phases)
const envState = {
  scrollX: 0,
  baseSpeed: 120, // pixels per second preview scroll
  time: 0,
};

// Boats & rowing animation state
// strokePhase: 0..1 (0.0-0.15 Catch, 0.15-0.45 Drive, 0.45-0.55 Finish, 0.55-1.0 Recovery)
const boats = [
  { lane: 0, x: 240, strokePhase: 0.1, strokeSpeed: 0.75, color: "#e74c3c", isPlayer: false, wakes: [] },
  { lane: 1, x: 260, strokePhase: 0.0, strokeSpeed: 0.85, color: "#f1c40f", isPlayer: true, wakes: [] },
  { lane: 2, x: 230, strokePhase: 0.45, strokeSpeed: 0.78, color: "#2ecc71", isPlayer: false, wakes: [] },
  { lane: 3, x: 215, strokePhase: 0.7, strokeSpeed: 0.72, color: "#9b59b6", isPlayer: false, wakes: [] },
];

const clouds = [
  { x: 110, y: 36, scale: 1.0, speed: 12 },
  { x: 420, y: 54, scale: 0.75, speed: 8 },
  { x: 740, y: 28, scale: 1.15, speed: 15 },
];

// Level 1: Morning Regatta (beginner-friendly 75 BPM)
const LEVEL_1 = {
  name: "Level 1: Morning Regatta",
  bpm: 75,
  targetDistance: 200, // meters to complete Level 1
  obstacles: [
    { worldX: 550, offsetY: -18, radius: 11, hit: false },
    { worldX: 1100, offsetY: 16, radius: 11, hit: false },
    { worldX: 1700, offsetY: -14, radius: 11, hit: false },
    { worldX: 2350, offsetY: 18, radius: 11, hit: false },
  ],
};

// Two-step rowing rhythm state
const BPM = LEVEL_1.bpm;
const BEAT_INTERVAL = 60 / BPM; // seconds per beat
const HIT_WINDOW_PERFECT = 0.09;
const HIT_WINDOW_GOOD = 0.18;

const RACE_DURATION = 60; // seconds per race

const rhythmState = {
  nextBeatTime: 1.0,
  nextBeatType: "CATCH", // alternates "CATCH" -> "FINISH"
  beats: [], // { time, type, judged }
  timeRemaining: RACE_DURATION,
  raceFinished: false,
  levelPassed: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  hits: 0,
  totalJudged: 0,
  distance: 0,
  playerSpeed: 120,
  feedbackText: "",
  feedbackColor: "#f0f6fc",
  feedbackTimer: 0,
  isHoldingOar: false,
  power10Timer: 0,
  paused: false,
  playerOffsetY: 0,
  steerDir: 0, // -1 up, 1 down, 0 neutral
};

const ROW_KEYS = new Set(["Space", "ArrowUp", "KeyW", "KeyJ"]);

let lastTime = 0;

/**
 * Configure canvas resolution for crisp rendering on high-DPI displays.
 */
function configureCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = GAME_WIDTH * dpr;
  canvas.height = GAME_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/**
 * Update environment animations.
 * @param {number} deltaTime - Time elapsed since last frame in seconds.
 */
function update(deltaTime) {
  if (rhythmState.paused || rhythmState.raceFinished) return;

  // Countdown race timer
  rhythmState.timeRemaining = Math.max(0, rhythmState.timeRemaining - deltaTime);
  const mins = Math.floor(rhythmState.timeRemaining / 60);
  const secs = Math.ceil(rhythmState.timeRemaining % 60) % 60;
  hudTime.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  hudTime.style.color = rhythmState.timeRemaining <= 10 ? "#e74c3c" : "#f0f6fc";

  if (rhythmState.timeRemaining <= 0) {
    rhythmState.raceFinished = true;
    rhythmState.levelPassed = false;
    return;
  }

  if (rhythmState.distance >= LEVEL_1.targetDistance) {
    rhythmState.distance = LEVEL_1.targetDistance;
    rhythmState.raceFinished = true;
    rhythmState.levelPassed = true;
    return;
  }

  // Update environment & rhythm clock
  envState.time += deltaTime;
  const speedMultiplier = rhythmState.power10Timer > 0 ? 1.45 : 1.0;
  if (rhythmState.power10Timer > 0) {
    rhythmState.power10Timer = Math.max(0, rhythmState.power10Timer - deltaTime);
  }

  envState.scrollX += rhythmState.playerSpeed * speedMultiplier * deltaTime;
  rhythmState.distance += ((rhythmState.playerSpeed * speedMultiplier) / 30) * deltaTime;
  rhythmState.playerSpeed = Math.max(80, rhythmState.playerSpeed - 12 * deltaTime);

  // Subtle lateral steering within player's lane to dodge static obstacles
  rhythmState.playerOffsetY = Math.max(
    -26,
    Math.min(26, rhythmState.playerOffsetY + rhythmState.steerDir * 90 * deltaTime)
  );

  // Check static obstacle collisions in player's lane (Lane 2)
  const playerBoat = boats.find((b) => b.isPlayer);
  if (playerBoat) {
    for (const obs of LEVEL_1.obstacles) {
      if (obs.hit) continue;
      const screenX = playerBoat.x + (obs.worldX - envState.scrollX);
      if (Math.abs(screenX - playerBoat.x) < 32 && Math.abs(obs.offsetY - rhythmState.playerOffsetY) < obs.radius + 7) {
        obs.hit = true;
        rhythmState.combo = 0;
        rhythmState.playerSpeed = Math.max(65, rhythmState.playerSpeed - 25);
        showFeedback("OBSTACLE!", "#e74c3c");
      }
    }
  }

  if (rhythmState.feedbackTimer > 0) {
    rhythmState.feedbackTimer -= deltaTime;
  }

  // Spawn upcoming CATCH / FINISH beats
  while (rhythmState.nextBeatTime < envState.time + 2.5) {
    rhythmState.beats.push({
      time: rhythmState.nextBeatTime,
      type: rhythmState.nextBeatType,
      judged: false,
    });
    rhythmState.nextBeatTime += BEAT_INTERVAL;
    rhythmState.nextBeatType = rhythmState.nextBeatType === "CATCH" ? "FINISH" : "CATCH";
  }

  // Check for missed beats
  for (const beat of rhythmState.beats) {
    if (!beat.judged && envState.time - beat.time > HIT_WINDOW_GOOD) {
      beat.judged = true;
      rhythmState.totalJudged++;
      rhythmState.combo = 0;
      rhythmState.playerSpeed = Math.max(70, rhythmState.playerSpeed - 15);
      showFeedback("MISS", "#e74c3c");
    }
  }
  rhythmState.beats = rhythmState.beats.filter((b) => envState.time - b.time < 0.6);

  // Update relative rival boat positions based on player speed vs rival pace
  const effectivePlayerSpeed = rhythmState.playerSpeed * speedMultiplier;
  for (const boat of boats) {
    if (!boat.isPlayer) {
      const rivalSpeed = 125 + boat.strokeSpeed * 20;
      boat.x += (rivalSpeed - effectivePlayerSpeed) * 0.25 * deltaTime;
      boat.x = Math.max(40, Math.min(GAME_WIDTH - 60, boat.x));
    }
  }

  // Update HUD
  hudScore.textContent = `${rhythmState.score.toLocaleString()}`;
  hudDistance.textContent = `${Math.floor(rhythmState.distance)}m`;
  hudCombo.textContent = `${rhythmState.combo}`;
  const acc = rhythmState.totalJudged > 0 ? Math.round((rhythmState.hits / rhythmState.totalJudged) * 100) : 100;
  hudAccuracy.textContent = `${acc}%`;

  for (const cloud of clouds) {
    cloud.x -= cloud.speed * deltaTime;
    if (cloud.x < -120) {
      cloud.x = GAME_WIDTH + 120;
    }
  }

  // Update rowing stroke cycles and oar wakes
  for (const boat of boats) {
    boat.strokePhase = (boat.strokePhase + boat.strokeSpeed * deltaTime) % 1;

    // Spawn subtle water wake during the Drive phase (0.15 .. 0.45)
    if (boat.strokePhase >= 0.15 && boat.strokePhase <= 0.45 && Math.random() < 0.45) {
      const laneY = WATER_TOP + boat.lane * LANE_HEIGHT + LANE_HEIGHT / 2;
      boat.wakes.push({
        x: boat.x - 10,
        y: laneY,
        alpha: 0.7,
        radius: 3,
      });
    }

    for (let i = boat.wakes.length - 1; i >= 0; i--) {
      const w = boat.wakes[i];
      w.x -= envState.baseSpeed * deltaTime;
      w.radius += 14 * deltaTime;
      w.alpha -= 1.1 * deltaTime;
      if (w.alpha <= 0) {
        boat.wakes.splice(i, 1);
      }
    }
  }
}

/**
 * Draw sky gradient, sun, clouds, and distant hills.
 */
function drawSkyAndBackground() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, SKY_HEIGHT);
  skyGrad.addColorStop(0, "#1c3d6e");
  skyGrad.addColorStop(0.6, "#4a7cb5");
  skyGrad.addColorStop(1, "#9ec5e8");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, SKY_HEIGHT);

  // Soft morning sun
  ctx.fillStyle = "rgba(255, 236, 179, 0.85)";
  ctx.beginPath();
  ctx.arc(820, 48, 26, 0, Math.PI * 2);
  ctx.fill();

  // Clouds
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  for (const c of clouds) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 16 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 18 * c.scale, c.y - 6 * c.scale, 20 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 38 * c.scale, c.y, 15 * c.scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant rolling hills (parallax)
  ctx.fillStyle = "#2b4f60";
  ctx.beginPath();
  ctx.moveTo(0, SKY_HEIGHT);
  for (let x = 0; x <= GAME_WIDTH; x += 20) {
    const hillY =
      SKY_HEIGHT -
      16 -
      Math.sin((x + envState.scrollX * 0.1) * 0.012) * 10 -
      Math.cos((x + envState.scrollX * 0.1) * 0.025) * 6;
    ctx.lineTo(x, hillY);
  }
  ctx.lineTo(GAME_WIDTH, SKY_HEIGHT);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw grassy riverbank and scrolling trees/markers.
 */
function drawRiverbank() {
  const bankGrad = ctx.createLinearGradient(0, SKY_HEIGHT, 0, WATER_TOP);
  bankGrad.addColorStop(0, "#3b7a57");
  bankGrad.addColorStop(1, "#27543b");
  ctx.fillStyle = bankGrad;
  ctx.fillRect(0, SKY_HEIGHT, GAME_WIDTH, BANK_HEIGHT);

  // Shoreline edge
  ctx.fillStyle = "#8c7b65";
  ctx.fillRect(0, WATER_TOP - 3, GAME_WIDTH, 3);

  // Scrolling trees along the bank
  const treeSpacing = 140;
  const offset = envState.scrollX * 0.6;
  const startIdx = Math.floor(offset / treeSpacing);

  for (let i = startIdx - 1; i < startIdx + Math.ceil(GAME_WIDTH / treeSpacing) + 2; i++) {
    const x = i * treeSpacing - offset;
    // Trunk
    ctx.fillStyle = "#4a3525";
    ctx.fillRect(x - 3, SKY_HEIGHT - 10, 6, 14);
    // Foliage
    ctx.fillStyle = "#2d6a4f";
    ctx.beginPath();
    ctx.arc(x, SKY_HEIGHT - 16, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Draw river water, animated ripples, and racing lanes/buoys.
 */
function drawRiverAndLanes() {
  const waterGrad = ctx.createLinearGradient(0, WATER_TOP, 0, GAME_HEIGHT);
  waterGrad.addColorStop(0, "#154360");
  waterGrad.addColorStop(0.5, "#1a5276");
  waterGrad.addColorStop(1, "#11354d");
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, WATER_TOP, GAME_WIDTH, WATER_HEIGHT);

  // Highlight player's lane (Lane 2, index 1)
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fillRect(0, WATER_TOP + LANE_HEIGHT, GAME_WIDTH, LANE_HEIGHT);

  // Animated water ripples
  ctx.strokeStyle = "rgba(174, 214, 241, 0.16)";
  ctx.lineWidth = 1.5;
  const rippleSpacing = 90;
  const rippleOffset = envState.scrollX % rippleSpacing;

  for (let row = 0; row < 8; row++) {
    const y = WATER_TOP + 22 + row * (WATER_HEIGHT / 8);
    const waveShift = Math.sin(envState.time * 2 + row) * 12;
    for (let x = -rippleSpacing; x < GAME_WIDTH + rippleSpacing; x += rippleSpacing) {
      const rx = x - rippleOffset + waveShift;
      ctx.beginPath();
      ctx.moveTo(rx, y);
      ctx.lineTo(rx + 28, y);
      ctx.stroke();
    }
  }

  // Lane dividers and buoys
  const buoySpacing = 120;
  const buoyOffset = envState.scrollX % buoySpacing;

  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const y = WATER_TOP + lane * LANE_HEIGHT;

    // Subtle lane line
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 12]);
    ctx.lineDashOffset = envState.scrollX;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Floating buoys
    for (let x = -buoySpacing; x < GAME_WIDTH + buoySpacing; x += buoySpacing) {
      const bx = x - buoyOffset;
      ctx.fillStyle = lane === 1 || lane === 2 ? "#f39c12" : "#e74c3c";
      ctx.beginPath();
      ctx.arc(bx, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Compute oar sweep angle (radians) and blade depth from strokePhase (0..1).
 * Positive angle = swept forward toward bow; negative = swept back toward stern.
 */
function getStrokeKinematics(phase) {
  let sweep = 0;
  let inWater = false;

  if (phase < 0.15) {
    // Catch: reach forward
    const t = phase / 0.15;
    sweep = 0.75 * t;
    inWater = t > 0.7;
  } else if (phase < 0.45) {
    // Drive: forceful pull backward through water
    const t = (phase - 0.15) / 0.3;
    sweep = 0.75 - 1.5 * t;
    inWater = true;
  } else if (phase < 0.55) {
    // Finish: lift oars out
    const t = (phase - 0.45) / 0.1;
    sweep = -0.75 + 0.1 * t;
    inWater = t < 0.3;
  } else {
    // Recovery: smooth return forward above water
    const t = (phase - 0.55) / 0.45;
    sweep = -0.65 + 0.65 * t;
    inWater = false;
  }

  return { sweep, inWater, torsoLean: -sweep * 5 };
}

/**
 * Draw a racing shell, rower, and animated port/starboard oars.
 */
function drawBoat(boat) {
  const baseLaneY = WATER_TOP + boat.lane * LANE_HEIGHT + LANE_HEIGHT / 2;
  const y = boat.isPlayer ? baseLaneY + rhythmState.playerOffsetY : baseLaneY;
  const { sweep, inWater, torsoLean } = getStrokeKinematics(boat.strokePhase);

  // Draw oar wake ripples
  for (const w of boat.wakes) {
    ctx.strokeStyle = `rgba(214, 234, 248, ${w.alpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 18, w.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w.x, w.y + 18, w.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(boat.x, y);

  // Hull shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 48, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Racing shell hull
  ctx.fillStyle = boat.color;
  ctx.beginPath();
  ctx.moveTo(52, 0); // Bow (pointing right)
  ctx.quadraticCurveTo(20, -7, -48, -2);
  ctx.lineTo(-52, 0); // Stern
  ctx.lineTo(-48, 2);
  ctx.quadraticCurveTo(20, 7, 52, 0);
  ctx.closePath();
  ctx.fill();

  // Cockpit
  ctx.fillStyle = "#1b2631";
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Oars (port & starboard)
  const oarLength = 28;
  const oarColor = inWater ? "#f7dc6f" : "#ecf0f1";
  ctx.strokeStyle = oarColor;
  ctx.lineWidth = 2.5;

  for (const side of [-1, 1]) {
    const riggerX = 4;
    const riggerY = side * 6;
    const tipX = riggerX + Math.sin(sweep) * oarLength;
    const tipY = riggerY + side * Math.cos(sweep) * oarLength;

    // Shaft
    ctx.beginPath();
    ctx.moveTo(riggerX, riggerY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Blade
    ctx.fillStyle = boat.isPlayer ? "#ffffff" : boat.color;
    ctx.beginPath();
    ctx.arc(tipX, tipY, inWater ? 3.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rower torso & head leaning with stroke
  ctx.fillStyle = boat.isPlayer ? "#3498db" : "#d5dbdb";
  ctx.beginPath();
  ctx.arc(torsoLean, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f5cba7";
  ctx.beginPath();
  ctx.arc(torsoLean + 1, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Render the complete racing environment and boats.
 */
function render() {
  drawSkyAndBackground();
  drawRiverbank();
  drawRiverAndLanes();
  drawLevelObstacles();

  for (const boat of boats) {
    drawBoat(boat);
  }

  drawRhythmBar();
  drawSpeedIndicator();

  if (rhythmState.raceFinished) {
    drawRaceFinishedOverlay();
  }
}

/**
 * Draw static floating obstacles (logs/markers) in the player's lane for Level 1.
 */
function drawLevelObstacles() {
  const playerBoat = boats.find((b) => b.isPlayer);
  if (!playerBoat) return;

  const laneY = WATER_TOP + playerBoat.lane * LANE_HEIGHT + LANE_HEIGHT / 2;

  for (const obs of LEVEL_1.obstacles) {
    const screenX = playerBoat.x + (obs.worldX - envState.scrollX);
    if (screenX < -30 || screenX > GAME_WIDTH + 30) continue;

    const oy = laneY + obs.offsetY;
    ctx.fillStyle = obs.hit ? "rgba(127, 140, 141, 0.5)" : "#8e5a2b";
    ctx.beginPath();
    ctx.ellipse(screenX, oy, obs.radius + 4, obs.radius - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d35400";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/**
 * Draw the post-race summary overlay when the countdown timer reaches 0.
 */
function drawRaceFinishedOverlay() {
  ctx.fillStyle = "rgba(11, 25, 44, 0.86)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const acc = rhythmState.totalJudged > 0 ? Math.round((rhythmState.hits / rhythmState.totalJudged) * 100) : 100;
  let stars = 0;
  if (rhythmState.levelPassed) {
    stars = acc >= 85 ? 3 : acc >= 65 ? 2 : 1;
  }
  const starText = "★".repeat(stars) + "☆".repeat(3 - stars);

  ctx.fillStyle = rhythmState.levelPassed ? "#2ecc71" : "#e74c3c";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    rhythmState.levelPassed ? "LEVEL 1 COMPLETE!" : "TIME UP — TRY AGAIN",
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2 - 90
  );

  ctx.fillStyle = "#f1c40f";
  ctx.font = "bold 32px system-ui, sans-serif";
  ctx.fillText(starText, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 45);

  ctx.fillStyle = "#f0f6fc";
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${rhythmState.score.toLocaleString()}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 5);
  ctx.fillText(
    `Distance: ${Math.floor(rhythmState.distance)}m / ${LEVEL_1.targetDistance}m`,
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2 + 38
  );
  ctx.fillText(`Accuracy: ${acc}%  |  Max Combo: ${rhythmState.maxCombo}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 71);

  ctx.fillStyle = "#9fb3c8";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Press R to Race Again", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 115);
}

/**
 * Draw a compact speed bar & pace readout on the canvas.
 */
function drawSpeedIndicator() {
  const speed = rhythmState.playerSpeed * (rhythmState.power10Timer > 0 ? 1.45 : 1.0);
  const ratio = Math.max(0, Math.min(1, (speed - 60) / 240));
  const x = 20;
  const y = GAME_HEIGHT - 54;
  const w = 150;
  const h = 12;

  ctx.fillStyle = "rgba(11, 25, 44, 0.8)";
  ctx.fillRect(x - 6, y - 22, w + 12, 42);

  ctx.fillStyle = "#f0f6fc";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(`Speed: ${(speed / 30).toFixed(1)} m/s`, x, y - 4);

  ctx.fillStyle = "#1b2631";
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = rhythmState.power10Timer > 0 ? "#f1c40f" : ratio > 0.6 ? "#2ecc71" : "#3498db";
  ctx.fillRect(x, y, w * ratio, h);
}

/**
 * Show timing feedback text on the rhythm bar.
 */
function showFeedback(text, color) {
  rhythmState.feedbackText = text;
  rhythmState.feedbackColor = color;
  rhythmState.feedbackTimer = 0.6;
}

/**
 * Judge a player's two-step input ("CATCH" on keydown, "FINISH" on keyup).
 * Detects both correct (PERFECT / GOOD) and incorrect (EARLY / OFF-BEAT) inputs.
 */
function handleRhythmInput(expectedType) {
  const HIT_WINDOW_EARLY = 0.32;
  const candidate = rhythmState.beats.find(
    (b) => !b.judged && b.type === expectedType && Math.abs(b.time - envState.time) <= HIT_WINDOW_GOOD
  );

  if (candidate) {
    candidate.judged = true;
    rhythmState.totalJudged++;
    const diff = Math.abs(candidate.time - envState.time);

    const consistencyMult = 1 + Math.floor(rhythmState.combo / 5) * 0.5;
    const powerMult = rhythmState.power10Timer > 0 ? 2 : 1;

    if (diff <= HIT_WINDOW_PERFECT) {
      rhythmState.hits++;
      rhythmState.combo++;
      rhythmState.maxCombo = Math.max(rhythmState.maxCombo, rhythmState.combo);
      const pts = Math.round(100 * consistencyMult * powerMult);
      rhythmState.score += pts;
      rhythmState.playerSpeed = Math.min(260, rhythmState.playerSpeed + 22);
      showFeedback(`${expectedType} PERFECT! +${pts}`, "#2ecc71");
    } else {
      rhythmState.hits++;
      rhythmState.combo++;
      rhythmState.maxCombo = Math.max(rhythmState.maxCombo, rhythmState.combo);
      const pts = Math.round(50 * consistencyMult * powerMult);
      rhythmState.score += pts;
      rhythmState.playerSpeed = Math.min(220, rhythmState.playerSpeed + 12);
      showFeedback(`${expectedType} GOOD +${pts}`, "#f1c40f");
    }

    // Sync player boat stroke phase to the hit
    const playerBoat = boats.find((b) => b.isPlayer);
    if (playerBoat) {
      playerBoat.strokePhase = expectedType === "CATCH" ? 0.12 : 0.48;
    }
    return;
  }

  // Check if the player pressed too early for an upcoming matching beat
  const earlyBeat = rhythmState.beats.find(
    (b) => !b.judged && b.type === expectedType && b.time - envState.time > HIT_WINDOW_GOOD && b.time - envState.time <= HIT_WINDOW_EARLY
  );

  rhythmState.totalJudged++;
  rhythmState.combo = 0;
  rhythmState.playerSpeed = Math.max(70, rhythmState.playerSpeed - 10);

  if (earlyBeat) {
    earlyBeat.judged = true;
    showFeedback(`${expectedType} EARLY!`, "#e67e22");
  } else {
    showFeedback("OFF-BEAT!", "#e74c3c");
  }
}

/**
 * Draw the two-step rhythm bar and scrolling CATCH / FINISH beat markers.
 */
function drawRhythmBar() {
  const barW = 420;
  const barH = 44;
  const barX = (GAME_WIDTH - barW) / 2;
  const barY = GAME_HEIGHT - 58;
  const hitX = barX + 90;
  const pixelsPerSec = 180;

  // Bar background
  ctx.fillStyle = "rgba(11, 25, 44, 0.85)";
  ctx.strokeStyle = "#3b6e8c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 8);
  ctx.fill();
  ctx.stroke();

  // Target hit zone (lights up while rowing key is held)
  if (rhythmState.isHoldingOar) {
    ctx.fillStyle = "rgba(52, 152, 219, 0.35)";
    ctx.beginPath();
    ctx.arc(hitX, barY + barH / 2, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = rhythmState.isHoldingOar ? "#5dade2" : "#f0f6fc";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(hitX, barY + barH / 2, 16, 0, Math.PI * 2);
  ctx.stroke();

  // Scrolling beat markers
  for (const beat of rhythmState.beats) {
    if (beat.judged) continue;
    const dx = (beat.time - envState.time) * pixelsPerSec;
    const bx = hitX + dx;
    if (bx < barX + 16 || bx > barX + barW - 16) continue;

    ctx.fillStyle = beat.type === "CATCH" ? "#3498db" : "#e67e22";
    ctx.beginPath();
    ctx.arc(bx, barY + barH / 2, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(beat.type === "CATCH" ? "IN" : "OUT", bx, barY + barH / 2);
  }

  // Feedback popup
  if (rhythmState.feedbackTimer > 0) {
    ctx.fillStyle = rhythmState.feedbackColor;
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(rhythmState.feedbackText, GAME_WIDTH / 2, barY - 8);
  }
}

function resetRace() {
  envState.time = 0;
  envState.scrollX = 0;
  rhythmState.nextBeatTime = 1.0;
  rhythmState.nextBeatType = "CATCH";
  rhythmState.beats = [];
  rhythmState.timeRemaining = RACE_DURATION;
  rhythmState.raceFinished = false;
  rhythmState.levelPassed = false;
  rhythmState.score = 0;
  rhythmState.combo = 0;
  rhythmState.maxCombo = 0;
  rhythmState.hits = 0;
  rhythmState.totalJudged = 0;
  rhythmState.distance = 0;
  rhythmState.playerSpeed = 120;
  rhythmState.power10Timer = 0;
  rhythmState.isHoldingOar = false;
  rhythmState.paused = false;
  rhythmState.playerOffsetY = 0;
  rhythmState.steerDir = 0;
  for (const obs of LEVEL_1.obstacles) {
    obs.hit = false;
  }
  showFeedback("RACE RESET", "#5dade2");
}

window.addEventListener("keydown", (e) => {
  if (ROW_KEYS.has(e.code) && !e.repeat) {
    e.preventDefault();
    if (!rhythmState.paused) {
      rhythmState.isHoldingOar = true;
      handleRhythmInput("CATCH");
    }
  } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
    rhythmState.steerDir = -1;
  } else if (e.code === "ArrowRight" || e.code === "KeyD") {
    rhythmState.steerDir = 1;
  } else if ((e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "Enter") && !e.repeat) {
    if (!rhythmState.paused && rhythmState.combo >= 6 && rhythmState.power10Timer <= 0) {
      rhythmState.power10Timer = 4.0;
      showFeedback("POWER 10!", "#f1c40f");
    }
  } else if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    rhythmState.paused = !rhythmState.paused;
    showFeedback(rhythmState.paused ? "PAUSED" : "RESUMED", "#f0f6fc");
  } else if (e.code === "KeyR" && !e.repeat) {
    resetRace();
  }
});

window.addEventListener("keyup", (e) => {
  if (ROW_KEYS.has(e.code)) {
    e.preventDefault();
    rhythmState.isHoldingOar = false;
    if (!rhythmState.paused) {
      handleRhythmInput("FINISH");
    }
  } else if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "ArrowRight" || e.code === "KeyD") {
    rhythmState.steerDir = 0;
  }
});

/**
 * Main animation loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const deltaTime = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

configureCanvas();
window.addEventListener("resize", configureCanvas);
requestAnimationFrame(gameLoop);
