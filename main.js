const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

if (!canvas.width || !canvas.height) {
    canvas.width = 640;
    canvas.height = 360;
}

const pressedKeys = {};
let enterPressedInitially = false;
const audioElement = new Audio("assets/moonlight.mp3");
audioElement.loop = true;

function loadImage(src) {
    const entry = { img: new Image(), loaded: false, failed: false };
    entry.img.onload = function () {
        entry.loaded = true;
    };
    entry.img.onerror = function () {
        entry.failed = true;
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

const groundY = canvas.height - 56;
const player = {
    x: 90,
    y: groundY - 96,
    w: 96,
    h: 96,
    vx: 0,
    vy: 0,
    facing: "right",
    grounded: true,
    attackTimer: 0,
    state: "idle",
    frame: 0,
    frameTimer: 0
};

function resetGame() {
    player.x = 90;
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
    pressedKeys[e.code] = true;
    if (code === "13" || e.code === "Enter") {
        enterPressedInitially = true;
        audioElement.play().catch(function () {});
    }
    if (code === "82" || e.code === "KeyR") {
        resetGame();
    }
});

window.addEventListener("keyup", function (e) {
    const code = String(e.keyCode || e.which);
    pressedKeys[code] = false;
    pressedKeys[e.code] = false;
});

const mobileButtons = document.querySelectorAll(".ctrl-btn");

function setVirtualKey(keyCode, isPressed, btn) {
    pressedKeys[keyCode] = isPressed;
    if (btn) {
        btn.classList.toggle("active", isPressed);
    }
    if (isPressed && keyCode === "13") {
        enterPressedInitially = true;
        audioElement.play().catch(function () {});
    }
    if (isPressed && (keyCode === "82" || btn && btn.textContent.trim().toUpperCase() === "ULANG")) {
        resetGame();
    }
    if (isPressed && btn) {
        const label = btn.textContent.trim().toUpperCase();
        if (label === "MULAI") {
            enterPressedInitially = true;
            audioElement.play().catch(function () {});
        } else if (label === "SERANG") {
            pressedKeys.virtualAttack = true;
        } else if (label === "LOMPAT") {
            pressedKeys.virtualJump = true;
        }
    } else if (!isPressed && btn) {
        const label = btn.textContent.trim().toUpperCase();
        if (label === "SERANG") {
            pressedKeys.virtualAttack = false;
        } else if (label === "LOMPAT") {
            pressedKeys.virtualJump = false;
        }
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

let lastTime = 0;

function update(dt) {
    const moveLeft = isDown(["37", "65", "ArrowLeft", "KeyA"]);
    const moveRight = isDown(["39", "68", "ArrowRight", "KeyD"]);
    const crouch = isDown(["40", "83", "ArrowDown", "KeyS"]);
    const jump = isDown(["38", "87", "ArrowUp", "KeyW", "virtualJump"]);
    const attack = isDown(["32", "74", "90", "Space", "KeyJ", "KeyZ", "virtualAttack"]);

    if (attack && player.attackTimer <= 0) {
        player.attackTimer = 0.36;
        player.frame = 0;
        player.frameTimer = 0;
    }

    if (player.attackTimer > 0) {
        player.attackTimer -= dt;
    }

    const speed = 210;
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
        player.vy = -440;
        player.grounded = false;
        player.frame = 0;
    }

    player.vy += 1100 * dt;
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

function pickSprite() {
    const dir = player.facing === "left" ? "Left" : "Right";
    const key = player.state + dir;
    const rightKey = player.state + "Right";

    if (sprites[key] && sprites[key].data.loaded) {
        return { img: sprites[key].data.img, frames: sprites[key].frames, flip: false };
    }
    if (sprites[rightKey] && sprites[rightKey].data.loaded) {
        return { img: sprites[rightKey].data.img, frames: sprites[rightKey].frames, flip: player.facing === "left" };
    }
    if (sprites.idleRight.data.loaded) {
        return { img: sprites.idleRight.data.img, frames: sprites.idleRight.frames, flip: player.facing === "left" };
    }
    return { img: null, frames: 1, flip: false };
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
        for (let x = 0; x < canvas.width; x += 56) {
            ctx.drawImage(tilesetImage.img, 0, 0, tileW, tileH, x, groundY - 4, 56, 60);
        }
    }
}

function drawPlayer() {
    const active = pickSprite();
    if (!active.img) {
        ctx.fillStyle = "#b11226";
        ctx.fillRect(player.x + 24, player.y + 12, 48, 84);
        return;
    }

    const frameW = active.img.width / active.frames;
    const frameH = active.img.height;
    const sx = (player.frame % active.frames) * frameW;
    const drawH = player.h;
    const drawW = (frameW / frameH) * drawH;
    const drawX = player.x + (player.w - drawW) / 2;
    const drawY = player.y;

    ctx.save();
    if (active.flip) {
        ctx.translate(drawX + drawW, drawY);
        ctx.scale(-1, 1);
        ctx.drawImage(active.img, sx, 0, frameW, frameH, 0, 0, drawW, drawH);
    } else {
        ctx.drawImage(active.img, sx, 0, frameW, frameH, drawX, drawY, drawW, drawH);
    }
    ctx.restore();
}

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    drawBackground();
    drawPlayer();

    if (!enterPressedInitially) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.fillRect(canvas.width / 2 - 125, 22, 250, 32);
        ctx.fillStyle = "#f5e9ea";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Tekan MULAI untuk musik", canvas.width / 2, 43);
    }

    requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
