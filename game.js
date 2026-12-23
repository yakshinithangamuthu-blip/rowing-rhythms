const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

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
 * Update game state.
 * @param {number} deltaTime - Time elapsed since last frame in seconds.
 */
function update(deltaTime) {
  // Placeholder for Phase 3+ game logic
  void deltaTime;
}

/**
 * Render the game frame to the HTML5 Canvas.
 */
function render() {
  // Clear canvas
  ctx.fillStyle = "#1a3a5f";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Draw lane lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 12]);
  for (let y = 135; y < GAME_HEIGHT; y += 135) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Placeholder title text
  ctx.fillStyle = "#f0f6fc";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Rowing Rhythms — Canvas Ready", GAME_WIDTH / 2, GAME_HEIGHT / 2);
}

/**
 * Main animation loop.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const deltaTime = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

configureCanvas();
window.addEventListener("resize", configureCanvas);
requestAnimationFrame(gameLoop);
