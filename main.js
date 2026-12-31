const canvas = document.getElementById("main_screen");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const pressedKeys = {};
let enterPressedInitially = false;
const audioElement = document.getElementById("theAudio");

function loadImage(src) {
  const entry = { img: new Image(), loaded: false, bounds: {} };
  entry.img.onload = function () {
    entry.loaded = true;
  };
  entry.img.src = src;
  return entry;
}

const sprites = {
  idleRight: { data: loadImage("assets/hero-idle-right.png"), frames: 4 },
  idleLeft: { data: loadImage("assets/hero-idle-left.png"), frames: 4 },
  runRight: { data: loadImage("assets/hero-run-right.png"), frames: 6 },
  runLeft: { data: loadImage("assets/hero-run-left.png"), frames: 6 },
  attackRight: { data: loadImage("assets/hero-attack-right.png"), frames: 4 },
  attackLeft: { data: loadImage("assets/hero-attack-left.png"), frames: 4 },
  jumpRight: { data: loadImage("assets/hero-jump-right.png"), frames: 3 },
  jumpLeft: { data: loadImage("assets/hero-jump-left.png"), frames: 3 },
  crouchRight: { data: loadImage("assets/hero-crouch-right.png"), frames: 2 },
  crouchLeft: { data: loadImage("assets/hero-crouch-left.png"), frames: 2 },
  hurtRight: { data: loadImage("assets/hero-hurt-right.png"), frames: 2 },
  hurtLeft: { data: loadImage("assets/hero-hurt-left.png"), frames: 2 }
};

const bgImage = loadImage("assets/background.png");
const tilesetImage = loadImage("assets/Tileset.png");

const groundY = canvas.height - 64;
const TARGET_BODY_HEIGHT = 112;

const stateHeightFactor = {
  idle: 1.0,
  run: 1.0,
  attack: 1.05,
  jump: 1.0,
  crouch: 0.84,
  hurt: 0.98
};

const player = {
  x: 110,
  y: groundY - TARGET_BODY_HEIGHT,
  w: 120,
  h: TARGET_BODY_HEIGHT,
  vx: 0,
  vy: 0,
  facing: "right",
  grounded: true,
  attackTimer: 0,
  state: "idle",
  frame: 0,
  frameTimer: 0
};

const scanCanvas = document.createElement("canvas");
const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });

function getFrameBounds(entry, frameIndex, totalFrames) {
  const cacheKey = frameIndex + "_" + totalFrames;
  if (entry.bounds[cacheKey]) {
    return entry.bounds[cacheKey];
  }

  const frameW = Math.floor(entry.img.width / totalFrames);
  const frameH = entry.img.height;
  const sx = frameIndex * frameW;

  const fallback = { sx: sx, sy: 0, sw: frameW, sh: frameH };
  if (frameW <= 0 || frameH <= 0) {
    entry.bounds[cacheKey] = fallback;
    return fallback;
  }

  try {
    scanCanvas.width = frameW;
    scanCanvas.height = frameH;
    scanCtx.clearRect(0, 0, frameW, frameH);
    scanCtx.drawImage(entry.img, sx, 0, frameW, frameH, 0, 0, frameW, frameH);
    const data = scanCtx.getImageData(0, 0, frameW, frameH).data;

    let minX = frameW;
    let minY = frameH;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < frameH; y++) {
      const rowOffset = y * frameW * 4;
      for (let x = 0; x < frameW; x++) {
        const idx = rowOffset + x * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        const isWhiteBg = r > 245 && g > 245 && b > 245;
        if (a > 20 && !isWhiteBg) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      const result = {
        sx: sx + minX,
        sy: minY,
        sw: maxX - minX + 1,
        sh: maxY - minY + 1
      };
      entry.bounds[cacheKey] = result;
      return result;
    }
  } catch (err) {
    entry.bounds[cacheKey] = fallback;
    return fallback;
  }

  entry.bounds[cacheKey] = fallback;
  return fallback;
}

function resetGame() {
  player.x = 110;
  player.y = groundY - player.h;
  player.vx = 0;
  player.vy = 0;
  player.facing = "right";
  player.grounded = true;
  player.attackTimer = 0;
  player.state = "idle";
  player.frame = 0;
  player.frameTimer = 0;
}

function isDown(codes) {
  return codes.some(function (code) {
    return Boolean(pressedKeys[code]);
  });
}

window.addEventListener("keydown", function (e) {
  const code = String(e.keyCode || e.which);
  pressedKeys[code] = true;
  if (code === "13") {
    enterPressedInitially = true;
    if (audioElement) audioElement.play().catch(function () {});
  }
  if (code === "27") {
    resetGame();
  }
});

window.addEventListener("keyup", function (e) {
  const code = String(e.keyCode || e.which);
  pressedKeys[code] = false;
});

const mobileButtons = document.querySelectorAll(".ctrl-btn");

function setVirtualKey(keyCode, isPressed, btn) {
  pressedKeys[keyCode] = isPressed;
  if (btn) {
    btn.classList.toggle("active", isPressed);
  }
  if (isPressed && keyCode === "13") {
    enterPressedInitially = true;
    if (audioElement) audioElement.play().catch(function () {});
  }
  if (isPressed && keyCode === "27") {
    resetGame();
  }
}

mobileButtons.forEach(function (btn) {
  const keyCode = btn.dataset.key;

  btn.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (btn.setPointerCapture) {
      btn.setPointerCapture(e.pointerId);
    }
    setVirtualKey(keyCode, true, btn);
  });

  btn.addEventListener("pointerup", function (e) {
    e.preventDefault();
    setVirtualKey(keyCode, false, btn);
  });

  btn.addEventListener("pointercancel", function () {
    setVirtualKey(keyCode, false, btn);
  });
});

function pickSprite() {
  const dir = player.facing === "left" ? "Left" : "Right";
  const key = player.state + dir;
  const rightKey = player.state + "Right";

  if (sprites[key] && sprites[key].data.loaded) {
    return { entry: sprites[key].data, frames: sprites[key].frames, flip: false };
  }
  if (sprites[rightKey] && sprites[rightKey].data.loaded) {
    return { entry: sprites[rightKey].data, frames: sprites[rightKey].frames, flip: player.facing === "left" };
  }
  if (sprites.idleRight.data.loaded) {
    return { entry: sprites.idleRight.data, frames: sprites.idleRight.frames, flip: player.facing === "left" };
  }
  return { entry: null, frames: 1, flip: false };
}

function update(dt) {
  const moveLeft = isDown(["65", "37"]);
  const moveRight = isDown(["68", "39"]);
  const crouch = isDown(["83", "40"]);
  const jump = isDown(["87", "38"]);
  const attack = isDown(["75", "74", "32"]);

  if (attack && player.attackTimer <= 0) {
    player.attackTimer = 0.36;
    player.frame = 0;
    player.frameTimer = 0;
  }
  if (player.attackTimer > 0) {
    player.attackTimer -= dt;
  }

  const speed = 240;
  if (moveLeft && !moveRight) {
    player.vx = -speed;
    player.facing = "left";
  } else if (moveRight && !moveLeft) {
    player.vx = speed;
    player.facing = "right";
  } else {
    player.vx = 0;
  }

  if (jump && player.grounded) {
    player.vy = -500;
    player.grounded = false;
    player.frame = 0;
  }

  player.vy += 1200 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  if (player.x < 0) player.x = 0;
  if (player.x > canvas.width - player.w) player.x = canvas.width - player.w;

  if (player.y >= groundY - player.h) {
    player.y = groundY - player.h;
    player.vy = 0;
    player.grounded = true;
  }

  let nextState = "idle";
  if (player.attackTimer > 0) {
    nextState = "attack";
  } else if (!player.grounded) {
    nextState = "jump";
  } else if (crouch) {
    nextState = "crouch";
  } else if (player.vx !== 0) {
    nextState = "run";
  }

  if (nextState !== player.state) {
    player.state = nextState;
    player.frame = 0;
    player.frameTimer = 0;
  }

  const active = pickSprite();
  const frameDuration = player.state === "attack" ? 0.09 : 0.14;
  player.frameTimer += dt;
  if (player.frameTimer >= frameDuration) {
    player.frameTimer = 0;
    player.frame = (player.frame + 1) % active.frames;
  }
}

function drawBackground() {
  if (bgImage.loaded) {
    ctx.drawImage(bgImage.img, 0, 0, canvas.width, canvas.height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#1c0d14");
    grad.addColorStop(1, "#3a161f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.fillStyle = "#231f24";
  ctx.fillRect(0, groundY, canvas.width, canvas.height - groundY);
  ctx.fillStyle = "#6e1d26";
  ctx.fillRect(0, groundY, canvas.width, 6);

  if (tilesetImage.loaded) {
    const tileW = Math.floor(tilesetImage.img.width / 6);
    const tileH = Math.floor(tilesetImage.img.height / 7);
    for (let x = 0; x < canvas.width; x += 64) {
      ctx.drawImage(tilesetImage.img, 0, 0, tileW, tileH, x, groundY - 4, 64, 68);
    }
  }
}

function drawPlayer() {
  const active = pickSprite();
  if (!active.entry) {
    ctx.fillStyle = "#b11226";
    ctx.fillRect(player.x + 30, player.y + 10, 60, player.h - 10);
    return;
  }

  const frameIdx = player.frame % active.frames;
  const box = getFrameBounds(active.entry, frameIdx, active.frames);
  const factor = stateHeightFactor[player.state] || 1.0;

  const drawH = Math.round(TARGET_BODY_HEIGHT * factor);
  const drawW = Math.round((box.sw / box.sh) * drawH);

  const footY = player.y + player.h;
  const drawX = Math.round(player.x + (player.w - drawW) / 2);
  const drawY = Math.round(footY - drawH);

  ctx.save();
  if (active.flip) {
    ctx.translate(drawX + drawW, drawY);
    ctx.scale(-1, 1);
    ctx.drawImage(active.entry.img, box.sx, box.sy, box.sw, box.sh, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(active.entry.img, box.sx, box.sy, box.sw, box.sh, drawX, drawY, drawW, drawH);
  }
  ctx.restore();
}

let lastTime = 0;
function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  drawBackground();
  drawPlayer();

  if (!enterPressedInitially) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(canvas.width / 2 - 140, 22, 280, 34);
    ctx.fillStyle = "#f5e9ea";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Tekan MULAI untuk musik", canvas.width / 2, 44);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
