const canvas = document.getElementById("main_screen");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const pressedKeys = {};
let enterPressedInitially = false;
const audioElement = document.getElementById("theAudio");

const scanCanvas = document.createElement("canvas");
const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });

function isSolidPixel(r, g, b, a) {
  if (a <= 25) return false;
  if (r > 240 && g > 240 && b > 240) return false;
  return true;
}

function detectSlices(img, expectedFrames) {
  const w = img.width;
  const h = img.height;
  const fallback = [];
  const fw = Math.floor(w / expectedFrames);
  for (let i = 0; i < expectedFrames; i++) {
    fallback.push({ sx: i * fw, sy: 0, sw: fw, sh: h, footY: h });
  }
  if (!w || !h) return { slices: fallback, refHeight: h || 1 };

  try {
    scanCanvas.width = w;
    scanCanvas.height = h;
    scanCtx.clearRect(0, 0, w, h);
    scanCtx.drawImage(img, 0, 0);
    const data = scanCtx.getImageData(0, 0, w, h).data;

    const colHasPixel = new Uint8Array(w);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4;
        if (isSolidPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
          colHasPixel[x] = 1;
          break;
        }
      }
    }

    const rawRanges = [];
    let inBlob = false;
    let startX = 0;
    for (let x = 0; x < w; x++) {
      if (colHasPixel[x] && !inBlob) {
        inBlob = true;
        startX = x;
      } else if (!colHasPixel[x] && inBlob) {
        inBlob = false;
        if (x - startX > 12) {
          rawRanges.push([startX, x - 1]);
        }
      }
    }
    if (inBlob && w - startX > 12) {
      rawRanges.push([startX, w - 1]);
    }

    const ranges =
      rawRanges.length === expectedFrames
        ? rawRanges
        : fallback.map(function (f) {
            return [f.sx, f.sx + f.sw - 1];
          });

    const slices = [];
    const heights = [];

    for (let r = 0; r < ranges.length; r++) {
      const x0 = ranges[r][0];
      const x1 = ranges[r][1];
      let minY = h;
      let maxY = -1;
      for (let y = 0; y < h; y++) {
        const row = y * w * 4;
        for (let x = x0; x <= x1; x++) {
          const i = row + x * 4;
          if (isSolidPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY < minY) {
        minY = 0;
        maxY = h - 1;
      }
      const boxH = maxY - minY + 1;
      heights.push(boxH);
      slices.push({
        sx: x0,
        sy: minY,
        sw: x1 - x0 + 1,
        sh: boxH,
        footY: maxY
      });
    }

    heights.sort(function (a, b) {
      return a - b;
    });
    const medianHeight = heights[Math.floor(heights.length / 2)] || h;
    return { slices: slices, refHeight: medianHeight };
  } catch (e) {
    return { slices: fallback, refHeight: h };
  }
}

function loadSpriteSheet(src, expectedFrames, heightRatio) {
  const entry = {
    img: new Image(),
    loaded: false,
    slices: [],
    scale: 1,
    expectedFrames: expectedFrames,
    heightRatio: heightRatio
  };
  entry.img.onload = function () {
    const info = detectSlices(entry.img, expectedFrames);
    entry.slices = info.slices;
    entry.scale = (TARGET_HEIGHT * heightRatio) / info.refHeight;
    entry.loaded = true;
  };
  entry.img.src = src;
  return entry;
}

function loadImage(src) {
  const entry = { img: new Image(), loaded: false };
  entry.img.onload = function () {
    entry.loaded = true;
  };
  entry.img.src = src;
  return entry;
}

const TARGET_HEIGHT = 112;
const groundY = canvas.height - 64;
const MAX_HP = 4;
const MAX_WAVE = 3;

const platforms = [
  { x: 118, y: groundY - 96, w: 168, h: 24 },
  { x: 324, y: groundY - 178, w: 176, h: 24 },
  { x: 540, y: groundY - 102, w: 168, h: 24 }
];

const sprites = {
  idleRight: loadSpriteSheet("assets/hero-idle-right.png", 4, 1.0),
  idleLeft: loadSpriteSheet("assets/hero-idle-left.png", 4, 1.0),
  runRight: loadSpriteSheet("assets/hero-run-right.png", 6, 1.0),
  runLeft: loadSpriteSheet("assets/hero-run-left.png", 6, 1.0),
  attackRight: loadSpriteSheet("assets/hero-attack-right.png", 4, 1.0),
  attackLeft: loadSpriteSheet("assets/hero-attack-left.png", 4, 1.0),
  jumpRight: loadSpriteSheet("assets/hero-jump-right.png", 3, 1.0),
  jumpLeft: loadSpriteSheet("assets/hero-jump-left.png", 3, 1.0),
  crouchRight: loadSpriteSheet("assets/hero-crouch-right.png", 2, 0.85),
  crouchLeft: loadSpriteSheet("assets/hero-crouch-left.png", 2, 0.85),
  hurtRight: loadSpriteSheet("assets/hero-hurt-right.png", 2, 1.0),
  hurtLeft: loadSpriteSheet("assets/hero-hurt-left.png", 2, 1.0)
};

const bgImage = loadImage("assets/background.png");
const tilesetImage = loadImage("assets/Tileset.png");

const player = {
  x: 42,
  y: groundY - TARGET_HEIGHT,
  w: 112,
  h: TARGET_HEIGHT,
  vx: 0,
  vy: 0,
  facing: "right",
  grounded: true,
  onPlatform: false,
  dropThroughTimer: 0,
  attackTimer: 0,
  attackHitIds: [],
  hurtTimer: 0,
  invulnTimer: 0,
  hp: MAX_HP,
  score: 0,
  wave: 1,
  waveBannerTimer: 1.6,
  gameOver: false,
  victory: false,
  state: "idle",
  frame: 0,
  frameTimer: 0
};

let enemies = [];
let potions = [];
let sparks = [];
let nextEnemyId = 1;

function makeEnemy(kind, x, minX, maxX) {
  if (kind === "shield") {
    return {
      id: nextEnemyId++,
      kind: "shield",
      x: x,
      y: groundY - 82,
      w: 58,
      h: 82,
      minX: minX,
      maxX: maxX,
      speed: 78,
      dir: -1,
      hp: 3,
      maxHp: 3,
      scoreValue: 150,
      hurtTimer: 0,
      alive: true,
      anim: Math.random() * 4
    };
  }
  if (kind === "captain") {
    return {
      id: nextEnemyId++,
      kind: "captain",
      x: x,
      y: groundY - 94,
      w: 66,
      h: 94,
      minX: minX,
      maxX: maxX,
      speed: 118,
      dir: -1,
      hp: 5,
      maxHp: 5,
      scoreValue: 300,
      hurtTimer: 0,
      alive: true,
      anim: Math.random() * 4
    };
  }
  return {
    id: nextEnemyId++,
    kind: "spear",
    x: x,
    y: groundY - 76,
    w: 52,
    h: 76,
    minX: minX,
    maxX: maxX,
    speed: 102,
    dir: -1,
    hp: 2,
    maxHp: 2,
    scoreValue: 100,
    hurtTimer: 0,
    alive: true,
    anim: Math.random() * 4
  };
}

function spawnWave(waveNum) {
  enemies = [];
  if (waveNum === 1) {
    enemies.push(makeEnemy("spear", 440, 290, 560));
    enemies.push(makeEnemy("spear", 690, 520, 745));
  } else if (waveNum === 2) {
    enemies.push(makeEnemy("spear", 360, 220, 490));
    enemies.push(makeEnemy("shield", 590, 430, 680));
    enemies.push(makeEnemy("spear", 730, 540, 750));
  } else {
    enemies.push(makeEnemy("shield", 390, 240, 540));
    enemies.push(makeEnemy("captain", 680, 420, 735));
  }
  player.wave = waveNum;
  player.waveBannerTimer = 1.6;
}

spawnWave(1);

function resetGame() {
  player.x = 42;
  player.y = groundY - player.h;
  player.vx = 0;
  player.vy = 0;
  player.facing = "right";
  player.grounded = true;
  player.onPlatform = false;
  player.dropThroughTimer = 0;
  player.attackTimer = 0;
  player.attackHitIds = [];
  player.hurtTimer = 0;
  player.invulnTimer = 0;
  player.hp = MAX_HP;
  player.score = 0;
  player.gameOver = false;
  player.victory = false;
  player.state = "idle";
  player.frame = 0;
  player.frameTimer = 0;
  potions = [];
  sparks = [];
  spawnWave(1);
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function getPlayerHitbox() {
  const crouchOffset = player.state === "crouch" ? 20 : 0;
  return {
    x: player.x + 28,
    y: player.y + 18 + crouchOffset,
    w: player.w - 56,
    h: player.h - 18 - crouchOffset
  };
}

function getSwordHitbox() {
  const reach = 78;
  return {
    x: player.facing === "right" ? player.x + player.w - 28 : player.x + 28 - reach,
    y: player.y + 20,
    w: reach,
    h: 68
  };
}

function spawnSparks(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = 70 + Math.random() * 170;
    sparks.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 40,
      life: 0.28 + Math.random() * 0.16,
      color: color
    });
  }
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
    if (player.gameOver || player.victory) resetGame();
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
    if (player.gameOver || player.victory) resetGame();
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

  if (sprites[key] && sprites[key].loaded) {
    return { sheet: sprites[key], flip: false };
  }
  if (sprites[rightKey] && sprites[rightKey].loaded) {
    return { sheet: sprites[rightKey], flip: player.facing === "left" };
  }
  if (sprites.idleRight.loaded) {
    return { sheet: sprites.idleRight, flip: player.facing === "left" };
  }
  return { sheet: null, flip: false };
}

function updatePotionsAndSparks(dt) {
  const pBox = getPlayerHitbox();
  for (let i = potions.length - 1; i >= 0; i--) {
    const pot = potions[i];
    pot.bob += dt * 5;
    if (rectsOverlap(pBox, pot)) {
      if (player.hp < MAX_HP) {
        player.hp += 1;
      } else {
        player.score += 50;
      }
      spawnSparks(pot.x + pot.w / 2, pot.y + pot.h / 2, "#ff4d6d", 8);
      potions.splice(i, 1);
    }
  }

  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i];
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 420 * dt;
    sp.life -= dt;
    if (sp.life <= 0) {
      sparks.splice(i, 1);
    }
  }
}

function updateEnemies(dt) {
  let aliveCount = 0;
  const pBox = getPlayerHitbox();
  const swordBox = player.attackTimer > 0 ? getSwordHitbox() : null;

  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en.alive) continue;
    aliveCount++;

    en.anim += dt * 7;
    if (en.hurtTimer > 0) {
      en.hurtTimer -= dt;
    } else {
      en.x += en.dir * en.speed * dt;
      if (en.x <= en.minX) {
        en.x = en.minX;
        en.dir = 1;
      } else if (en.x >= en.maxX) {
        en.x = en.maxX;
        en.dir = -1;
      }
    }

    if (
      swordBox &&
      player.attackHitIds.indexOf(en.id) === -1 &&
      rectsOverlap(swordBox, en)
    ) {
      player.attackHitIds.push(en.id);
      en.hp -= 1;
      en.hurtTimer = 0.24;
      en.x += player.facing === "right" ? 28 : -28;
      en.x = Math.max(20, Math.min(canvas.width - en.w - 20, en.x));
      spawnSparks(en.x + en.w / 2, en.y + en.h / 2, "#ffd166", 10);

      if (en.hp <= 0) {
        en.alive = false;
        player.score += en.scoreValue;
        aliveCount--;
        if (en.kind !== "spear" || player.hp < MAX_HP) {
          potions.push({
            x: en.x + Math.round(en.w / 2) - 11,
            y: groundY - 26,
            w: 22,
            h: 24,
            bob: 0
          });
        }
        continue;
      }
    }

    if (player.invulnTimer <= 0 && !player.gameOver && rectsOverlap(pBox, en)) {
      player.hp -= 1;
      player.hurtTimer = 0.35;
      player.invulnTimer = 1.1;
      const knockDir = pBox.x < en.x ? -1 : 1;
      player.vx = knockDir * 220;
      player.vy = -260;
      player.grounded = false;
      player.onPlatform = false;
      player.frame = 0;
      spawnSparks(pBox.x + pBox.w / 2, pBox.y + 24, "#ff4d4d", 10);

      if (player.hp <= 0) {
        player.hp = 0;
        player.gameOver = true;
      }
    }
  }

  if (aliveCount === 0 && !player.gameOver) {
    if (player.wave < MAX_WAVE) {
      spawnWave(player.wave + 1);
    } else {
      player.victory = true;
    }
  }
}

function update(dt) {
  if (player.invulnTimer > 0) player.invulnTimer -= dt;
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
  if (player.waveBannerTimer > 0) player.waveBannerTimer -= dt;
  if (player.dropThroughTimer > 0) player.dropThroughTimer -= dt;

  updatePotionsAndSparks(dt);

  if (player.gameOver || player.victory) {
    player.state = player.gameOver ? "hurt" : "idle";
    return;
  }

  const moveLeft = isDown(["65", "37"]);
  const moveRight = isDown(["68", "39"]);
  const crouch = isDown(["83", "40"]);
  const jump = isDown(["87", "38"]);
  const attack = isDown(["75", "74", "32"]);

  if (attack && player.attackTimer <= 0 && player.hurtTimer <= 0) {
    player.attackTimer = 0.36;
    player.attackHitIds = [];
    player.frame = 0;
    player.frameTimer = 0;
  }
  if (player.attackTimer > 0) {
    player.attackTimer -= dt;
  }

  if (player.hurtTimer <= 0) {
    const speed = 245;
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
      if (crouch && player.onPlatform) {
        player.dropThroughTimer = 0.24;
        player.grounded = false;
        player.onPlatform = false;
        player.vy = 80;
      } else {
        player.vy = -525;
        player.grounded = false;
        player.onPlatform = false;
      }
      player.frame = 0;
    }
  }

  const prevFootY = player.y + player.h;
  player.vy += 1200 * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  if (player.x < 0) player.x = 0;
  if (player.x > canvas.width - player.w) player.x = canvas.width - player.w;

  player.grounded = false;
  player.onPlatform = false;

  const footLeft = player.x + 34;
  const footRight = player.x + player.w - 34;
  const newFootY = player.y + player.h;

  if (player.vy >= 0 && player.dropThroughTimer <= 0) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      const horizOverlap = footRight > plat.x && footLeft < plat.x + plat.w;
      if (horizOverlap && prevFootY <= plat.y + 10 && newFootY >= plat.y) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.grounded = true;
        player.onPlatform = true;
        break;
      }
    }
  }

  if (player.y >= groundY - player.h) {
    player.y = groundY - player.h;
    player.vy = 0;
    player.grounded = true;
    player.onPlatform = false;
  }

  updateEnemies(dt);

  let nextState = "idle";
  if (player.hurtTimer > 0) {
    nextState = "hurt";
  } else if (player.attackTimer > 0) {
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
  const count = active.sheet ? active.sheet.slices.length || 1 : 1;
  const frameDuration = player.state === "attack" ? 0.09 : 0.14;
  player.frameTimer += dt;
  if (player.frameTimer >= frameDuration) {
    player.frameTimer = 0;
    player.frame = (player.frame + 1) % count;
  }
}

function drawPlatforms() {
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];

    // Bayangan bawah batu melayang
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(plat.x + 6, plat.y + plat.h, plat.w - 12, 6);

    if (tilesetImage.loaded) {
      const tileW = Math.floor(tilesetImage.img.width / 6);
      const tileH = Math.floor(tilesetImage.img.height / 7);
      const segW = 42;
      for (let ox = 0; ox < plat.w; ox += segW) {
        const drawW = Math.min(segW, plat.w - ox);
        ctx.drawImage(
          tilesetImage.img,
          0,
          tileH * 2,
          tileW,
          tileH,
          plat.x + ox,
          plat.y,
          drawW,
          plat.h + 10
        );
      }
    } else {
      ctx.fillStyle = "#2b2630";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.fillStyle = "#3f3746";
      for (let bx = plat.x + 6; bx < plat.x + plat.w - 10; bx += 28) {
        ctx.fillRect(bx, plat.y + 8, 22, 10);
      }
    }

    // Lapisan rumput merah tipis di tepi atas pijakan
    ctx.fillStyle = "#7a1d28";
    ctx.fillRect(plat.x + 2, plat.y, plat.w - 4, 4);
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

  drawPlatforms();
}

function drawPotionsAndSparks() {
  for (let i = 0; i < potions.length; i++) {
    const pot = potions[i];
    const py = Math.round(pot.y + Math.sin(pot.bob) * 4);
    ctx.fillStyle = "#d9c9b8";
    ctx.fillRect(pot.x + 7, py, 8, 6);
    ctx.fillStyle = "#e11d38";
    ctx.fillRect(pot.x + 2, py + 6, 18, 16);
    ctx.fillStyle = "#ff99aa";
    ctx.fillRect(pot.x + 5, py + 9, 4, 8);
  }

  for (let i = 0; i < sparks.length; i++) {
    const sp = sparks[i];
    ctx.fillStyle = sp.color;
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 4, 4);
  }
}

function drawEnemies() {
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en.alive) continue;

    const bob = Math.round(Math.sin(en.anim) * 3);
    const x = Math.round(en.x);
    const y = Math.round(en.y + bob);
    const flash = en.hurtTimer > 0;

    const barW = en.kind === "captain" ? 60 : 46;
    const barX = x + Math.round((en.w - barW) / 2);
    ctx.fillStyle = "#181016";
    ctx.fillRect(barX, y - 14, barW, 6);
    ctx.fillStyle = en.kind === "captain" ? "#e8a33a" : "#d92b3a";
    ctx.fillRect(barX + 1, y - 13, Math.round(((barW - 2) * en.hp) / en.maxHp), 4);

    let armorColor = "#24212c";
    let helmColor = "#3a3545";
    let eyeColor = "#ff3b3b";
    if (en.kind === "shield") {
      armorColor = "#20303b";
      helmColor = "#344e5e";
      eyeColor = "#5eead4";
    } else if (en.kind === "captain") {
      armorColor = "#3d141b";
      helmColor = "#5c1f28";
      eyeColor = "#fbbf24";
    }

    ctx.fillStyle = flash ? "#fff2f2" : armorColor;
    ctx.fillRect(x + 8, y + 22, en.w - 16, en.h - 32);

    ctx.fillStyle = flash ? "#ffffff" : helmColor;
    ctx.fillRect(x + 12, y, en.w - 24, 24);
    if (en.kind === "captain") {
      ctx.fillStyle = "#e8a33a";
      ctx.fillRect(x + 10, y - 8, 6, 10);
      ctx.fillRect(x + en.w - 16, y - 8, 6, 10);
    }

    ctx.fillStyle = flash ? "#ff9900" : eyeColor;
    const eyeX = en.dir > 0 ? x + en.w - 22 : x + 16;
    ctx.fillRect(eyeX, y + 10, 6, 4);

    const step = Math.round(Math.sin(en.anim) * 5);
    ctx.fillStyle = flash ? "#ffd6d6" : "#17141d";
    ctx.fillRect(x + 12 + step, y + en.h - 12, 11, 12);
    ctx.fillRect(x + en.w - 23 - step, y + en.h - 12, 11, 12);

    if (en.kind === "shield") {
      ctx.fillStyle = "#6c7a89";
      const shieldX = en.dir > 0 ? x + en.w - 10 : x - 4;
      ctx.fillRect(shieldX, y + 26, 12, 38);
    } else {
      ctx.fillStyle = en.kind === "captain" ? "#d9a441" : "#8a8f9e";
      const weaponX = en.dir > 0 ? x + en.w - 8 : x - 22;
      ctx.fillRect(weaponX, y + 34, 30, en.kind === "captain" ? 7 : 5);
    }
  }
}

function drawPlayer() {
  const blinkSkip =
    player.invulnTimer > 0 &&
    !player.gameOver &&
    Math.floor(player.invulnTimer * 14) % 2 === 0;
  if (blinkSkip) return;

  const active = pickSprite();
  if (!active.sheet || !active.sheet.slices.length) {
    ctx.fillStyle = "#b11226";
    ctx.fillRect(player.x + 26, player.y + 10, 60, player.h - 10);
    return;
  }

  const sheet = active.sheet;
  const slice = sheet.slices[player.frame % sheet.slices.length];
  const drawW = Math.round(slice.sw * sheet.scale);
  const drawH = Math.round(slice.sh * sheet.scale);

  const footY = player.y + player.h;
  const drawX = Math.round(player.x + (player.w - drawW) / 2);
  const drawY = Math.round(footY - drawH);

  ctx.save();
  if (active.flip) {
    ctx.translate(drawX + drawW, drawY);
    ctx.scale(-1, 1);
    ctx.drawImage(sheet.img, slice.sx, slice.sy, slice.sw, slice.sh, 0, 0, drawW, drawH);
  } else {
    ctx.drawImage(sheet.img, slice.sx, slice.sy, slice.sw, slice.sh, drawX, drawY, drawW, drawH);
  }
  ctx.restore();
}

function drawHeart(x, y, filled) {
  ctx.fillStyle = filled ? "#e11d38" : "#3a2a30";
  ctx.fillRect(x + 4, y, 8, 6);
  ctx.fillRect(x + 16, y, 8, 6);
  ctx.fillRect(x, y + 4, 28, 10);
  ctx.fillRect(x + 4, y + 14, 20, 6);
  ctx.fillRect(x + 8, y + 20, 12, 4);
  ctx.fillRect(x + 12, y + 24, 4, 3);
}

function drawHUD() {
  ctx.fillStyle = "rgba(15, 10, 14, 0.68)";
  ctx.fillRect(14, 14, 316, 44);
  ctx.strokeStyle = "#7a1d28";
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 316, 44);

  for (let i = 0; i < MAX_HP; i++) {
    drawHeart(24 + i * 34, 23, i < player.hp);
  }

  ctx.fillStyle = "#f5e9ea";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("W" + player.wave + "/" + MAX_WAVE + "  SKOR " + player.score, 318, 41);

  if (player.waveBannerTimer > 0 && !player.gameOver && !player.victory) {
    ctx.fillStyle = "rgba(15, 10, 14, 0.6)";
    ctx.fillRect(canvas.width / 2 - 110, 74, 220, 36);
    ctx.fillStyle = "#f7d47c";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("GELOMBANG " + player.wave, canvas.width / 2, 98);
  }

  if (player.gameOver || player.victory) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
    ctx.fillRect(canvas.width / 2 - 190, canvas.height / 2 - 54, 380, 108);
    ctx.strokeStyle = player.victory ? "#d9a441" : "#b11226";
    ctx.strokeRect(canvas.width / 2 - 190, canvas.height / 2 - 54, 380, 108);

    ctx.fillStyle = player.victory ? "#f7d47c" : "#ff5a67";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(player.victory ? "MENANG!" : "KALAH!", canvas.width / 2, canvas.height / 2 - 8);

    ctx.fillStyle = "#f5e9ea";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("Tekan ULANG atau MULAI untuk main lagi", canvas.width / 2, canvas.height / 2 + 28);
  }
}

let lastTime = 0;
function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  drawBackground();
  drawPotionsAndSparks();
  drawEnemies();
  drawPlayer();
  drawHUD();

  if (!enterPressedInitially && !player.gameOver && !player.victory) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(canvas.width - 256, 14, 242, 34);
    ctx.fillStyle = "#f5e9ea";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Tekan MULAI untuk musik", canvas.width - 135, 36);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
