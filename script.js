const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const LOGIC_W = 960, LOGIC_H = 640;
const WORLD_W = 2600, WORLD_H = 2200;
const ROOM_W = 900, ROOM_H = 600;

let scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0;

const joystick = {
    baseX: 120, baseY: 510, baseR: 70,
    knobX: 120, knobY: 510, knobR: 35,
    active: false, touchId: null, dx: 0, dy: 0
};
const enterBtn = { x: 860, y: 510, r: 50 };
const closeBtn = { x: 24, y: 20, w: 96, h: 42 };
const muteBtn = { x: LOGIC_W - 74, y: 14, w: 60, h: 46 };

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const scale = Math.min(canvas.width / LOGIC_W, canvas.height / LOGIC_H);
    scaleX = scale;
    scaleY = scale;
    offsetX = (canvas.width - LOGIC_W * scale) / 2;
    offsetY = (canvas.height - LOGIC_H * scale) / 2;
    joystick.baseX = 120;
    joystick.baseY = LOGIC_H - 130;
    if (!joystick.active) {
        joystick.knobX = joystick.baseX;
        joystick.knobY = joystick.baseY;
    }
    enterBtn.x = LOGIC_W - 100;
    enterBtn.y = LOGIC_H - 130;
}
window.addEventListener('resize', resizeCanvas);

const SNOW = '#f0f8ff';
const INK = '#283049';
const PURPLE = '#7e77ab';
const GOLD = '#ffdc7e';

const TASKS = [
    { title: "Домик №1", question: "Когда мы познакомились?", options: ["4.09", "05.09", "30.09"], correct: 2, code: null, gift: null, done: false, stage: "question" },
    { title: "Домик №2", question: "Поймай 10 снежинок!", options: [], correct: 0, code: null, gift: null, done: false, stage: "minigame_snow" },
    { title: "Домик №3", question: "Где мы начали встречаться?", options: ["притяга", "парк", "дома"], correct: 0, code: null, gift: null, done: false, stage: "question" },
    { title: "Домик №4", question: "Собери пазл!", options: [], correct: 0, code: null, gift: null, done: false, stage: "minigame_puzzle" },
    { title: "Домик №5", question: "Где был наш первый поцелуй?", options: ["у твоего дома", "притяга", "на остановке"], correct: 1, code: null, gift: null, done: false, stage: "question" },
];

const GIFTS = [
    { name: "Клавиатура для iPad", file: "gifts/клавиатура.png" },
    { name: "Стилус для iPad", file: "gifts/стилус.png" },
    { name: "Чехол для iPad", file: "gifts/чехол.png" },
];

const giftImages = {};
GIFTS.forEach(g => {
    const img = new Image();
    img.src = encodeURI(g.file);
    giftImages[g.file] = img;
});

const bgMusic = document.getElementById('bgMusic');
let audioCtx = null;
let isMuted = false;

function initAudio() {
    if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (AudioCtor) audioCtx = new AudioCtor();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
}

function startMusic() {
    initAudio();
    if (!bgMusic) return;
    bgMusic.muted = isMuted;
    bgMusic.volume = 0.8;
    if (bgMusic.paused) {
        const p = bgMusic.play();
        if (p && typeof p.catch === 'function') {
            p.catch(() => {});
        }
    }
}

function unlockMedia() {
    startMusic();
}

window.addEventListener('pointerdown', unlockMedia, { passive: true });
window.addEventListener('touchstart', unlockMedia, { passive: true });
window.addEventListener('touchend', unlockMedia, { passive: true });
window.addEventListener('click', unlockMedia, { passive: true });
window.addEventListener('keydown', unlockMedia, { passive: true });

function playTone(freqs, duration = 0.3, volume = 0.16) {
    if (isMuted) return;
    if (!audioCtx) initAudio();
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freqs[0];
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
}

const sounds = {
    chime: () => playTone([880, 1175, 1480], 0.55, 0.2),
    click: () => playTone([600, 800], 0.08, 0.12),
    fanfare: () => playTone([523, 659, 784, 1046], 0.8, 0.2),
};

function roadY(x) {
    const t = x / WORLD_W;
    return Math.floor(WORLD_H * 0.50 + 440 * Math.sin(t * Math.PI * 2 - 0.7) + 135 * Math.sin(t * Math.PI * 5));
}

let groundCanvas = null;
let houses = [];
let objects = [];

function makeTree(size, variant = 0) {
    const w = Math.floor(size * 1.25);
    const h = Math.floor(size * 1.75);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const cx = Math.floor(w / 2);
    g.fillStyle = 'rgba(119,152,174,0.25)';
    g.beginPath(); g.ellipse(cx, h - 13, size / 2, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(111,78,65)'; g.fillRect(cx - 4, h - 25, 8, 20);
    g.fillStyle = 'rgb(151,111,87)'; g.fillRect(cx - 2, h - 24, 2, 16);
    const greens = [
        ['rgb(24,77,70)', 'rgb(41,111,88)'],
        ['rgb(30,85,78)', 'rgb(49,121,97)'],
        ['rgb(34,91,79)', 'rgb(54,128,100)']
    ];
    const [dark, light] = greens[variant % greens.length];
    const tiers = [[3, size * 0.45], [size * 0.18, size * 0.65], [size * 0.42, size * 0.75]];
    for (let tier = 0; tier < tiers.length; tier++) {
        const [top, half] = tiers[tier];
        const bottom = Math.min(h - 16, top + size * 0.64);
        g.fillStyle = dark; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx - half, bottom); g.lineTo(cx + half, bottom); g.closePath(); g.fill();
        g.fillStyle = light; g.beginPath(); g.moveTo(cx, top + 5); g.lineTo(cx - half / 2, bottom - 3); g.lineTo(cx, bottom - 5); g.closePath(); g.fill();
        g.strokeStyle = 'rgb(218,239,249)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(cx - half / 2, top + size * 0.27); g.lineTo(cx + half / 3, top + size * 0.27 + 2); g.stroke();
        if (tier < 2) {
            g.lineWidth = 2; g.beginPath(); g.moveTo(cx - half / 3, bottom - 11); g.lineTo(cx + half / 2, bottom - 9); g.stroke();
        }
    }
    return c;
}

function makeHouse() {
    const w = 100, h = 100;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(205,170,125)'; g.fillRect(10, 35, 80, 55);
    g.fillStyle = 'rgb(180,140,95)'; g.fillRect(10, 35, 80, 5);
    g.fillStyle = 'rgb(120,60,60)'; g.beginPath(); g.moveTo(5, 35); g.lineTo(50, 5); g.lineTo(95, 35); g.closePath(); g.fill();
    g.fillStyle = 'rgb(150,80,80)'; g.beginPath(); g.moveTo(50, 5); g.lineTo(95, 35); g.lineTo(80, 35); g.lineTo(50, 15); g.closePath(); g.fill();
    // Снежная шапка на крыше
    g.fillStyle = 'rgb(246,252,255)';
    g.beginPath();
    g.moveTo(4, 35);
    g.lineTo(50, 4);
    g.lineTo(96, 35);
    g.lineTo(89, 38);
    g.lineTo(50, 12);
    g.lineTo(11, 38);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgb(110,70,40)'; g.fillRect(40, 60, 20, 35);
    g.fillStyle = 'rgb(255,240,150)'; g.fillRect(62, 48, 18, 16);
    return c;
}

function buildWorld() {
    groundCanvas = document.createElement('canvas');
    groundCanvas.width = WORLD_W; groundCanvas.height = WORLD_H;
    const g = groundCanvas.getContext('2d');
    g.fillStyle = 'rgb(220,237,247)'; g.fillRect(0, 0, WORLD_W, WORLD_H);
    const snowColors = ['rgb(229,241,249)', 'rgb(211,230,242)', 'rgb(239,247,251)', 'rgb(205,225,239)'];
    for (let i = 0; i < 2600; i++) {
        g.fillStyle = snowColors[Math.floor(Math.random() * snowColors.length)];
        g.beginPath(); g.arc(Math.random() * WORLD_W, Math.random() * WORLD_H, 1 + Math.random() * 4, 0, Math.PI * 2); g.fill();
    }
    const pathPoints = [];
    for (let x = 0; x <= WORLD_W; x += 7) pathPoints.push([x, roadY(x)]);
    for (const [w, col] of [[112, 'rgb(178,207,226)'], [94, 'rgb(194,219,235)'], [78, 'rgb(207,228,240)']]) {
        g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); pathPoints.forEach((p, idx) => { if (idx === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }); g.stroke();
    }
    houses = [];
    TASKS.forEach((task, i) => {
        const x = 400 + i * 500; const y = roadY(x) - 40;
        houses.push({ x, y, sprite: makeHouse(), task });
    });
    objects = [];
    let attempts = 0;
    while (objects.length < 260 && attempts < 12000) {
        attempts++;
        const x = 35 + Math.random() * (WORLD_W - 70);
        const y = 55 + Math.random() * (WORLD_H - 105);
        if (Math.abs(y - roadY(x)) < 115) continue;
        if (houses.some(h => Math.hypot(x - h.x, y - h.y) < 140)) continue;
        const roll = Math.random();
        if (roll < 0.69) {
            const size = 35 + Math.floor(Math.random() * 27);
            const sprite = makeTree(size, Math.floor(Math.random() * 3));
            objects.push({ x, y, sprite, radius: size * 0.34, kind: 'tree' });
        }
    }
}

function drawRoom(g, task, timeNow) {
    g.fillStyle = 'rgb(42,29,52)'; g.fillRect(0, 0, ROOM_W, ROOM_H);
    g.fillStyle = 'rgb(92,58,42)'; g.fillRect(0, 330, ROOM_W, ROOM_H - 330);

    g.fillStyle = 'rgb(240,248,255)'; g.fillRect(70, 70, 190, 140);
    g.strokeStyle = 'rgb(120,80,60)'; g.lineWidth = 6; g.strokeRect(70, 70, 190, 140);
    for (let i = 0; i < 8; i++) {
        g.fillStyle = 'rgb(200,225,240)';
        g.beginPath(); g.arc(95 + (i * 31) % 160, 90 + (i * 17) % 110, 3, 0, Math.PI * 2); g.fill();
    }

    const colors = ['rgb(255,90,90)', 'rgb(255,220,90)', 'rgb(90,220,120)', 'rgb(90,170,255)', 'rgb(220,110,255)'];
    for (let i = 0; i < 18; i++) {
        const x = 20 + i * 52;
        const y = 20 + Math.sin(i * 0.8 + timeNow * 2) * 14;
        const pulse = 4 + Math.abs(Math.sin(timeNow * 3 + i)) * 4;
        g.fillStyle = colors[i % colors.length];
        g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.fill();
    }

    const treeX = 700, treeY = 330;
    g.fillStyle = 'rgb(100,65,40)'; g.fillRect(treeX - 10, treeY - 25, 20, 30);
    const trees = [[110, 80, 'rgb(24,90,70)'], [85, 70, 'rgb(30,110,84)'], [60, 60, 'rgb(38,125,95)']];
    trees.forEach(([w, h, col], i) => {
        const top = treeY - 80 - i * 55;
        g.fillStyle = col; g.beginPath(); g.moveTo(treeX, top); g.lineTo(treeX - w / 2, top + h); g.lineTo(treeX + w / 2, top + h); g.closePath(); g.fill();
    });
    for (let i = 0; i < 7; i++) {
        g.fillStyle = colors[Math.floor(Math.random() * colors.length)];
        g.beginPath(); g.arc(treeX + Math.sin(i * 2) * 30, treeY - 55 - i * 20, 4, 0, Math.PI * 2); g.fill();
    }

    g.fillStyle = 'rgb(255,225,100)';
    g.beginPath();
    const sx = treeX, sy = treeY - 200;
    for (let i = 0; i < 10; i++) {
        const r = (i % 2 === 0) ? 22 : 10;
        const ang = Math.PI / 5 * i - Math.PI / 2;
        g.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r);
    }
    g.closePath(); g.fill();

    const fx = 390, fy = 370;
    g.fillStyle = 'rgb(85,60,55)'; g.fillRect(fx - 55, fy - 90, 110, 90);
    g.fillStyle = 'rgb(40,30,30)'; g.fillRect(fx - 35, fy - 55, 70, 55);
    for (let i = 0; i < 5; i++) {
        const fl = Math.sin(timeNow * 7 + i) * 5;
        g.fillStyle = `rgb(255,${120 + i * 20},50)`;
        g.beginPath(); g.ellipse(fx - 20 + i * 2, fy - 35 - i * 3 + fl, 17 - i * 2, 14, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(255,230,120)';
    g.beginPath(); g.ellipse(fx, fy - 22, 8, 8, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 6; i++) {
        const st = (timeNow * 1.5 + i * 0.4) % 1;
        const spx = fx + Math.sin(i * 2 + timeNow * 4) * 12;
        const spy = fy - 30 - st * 60;
        g.fillStyle = `rgba(255,190,80,${1 - st})`;
        g.beginPath(); g.arc(spx, spy, 2, 0, Math.PI * 2); g.fill();
    }

    const tx = 180, ty = 360;
    g.fillStyle = 'rgb(130,85,50)'; g.fillRect(tx, ty, 160, 70);
    g.fillStyle = 'rgb(105,65,40)'; g.fillRect(tx + 10, ty + 70, 10, 40); g.fillRect(tx + 140, ty + 70, 10, 40);
    g.fillStyle = 'rgb(250,245,225)'; g.fillRect(tx + 20, ty - 26, 55, 40);
    g.strokeStyle = 'rgb(200,190,160)'; g.lineWidth = 2; g.strokeRect(tx + 20, ty - 26, 55, 40);
    for (let i = 0; i < 3; i++) {
        g.strokeStyle = 'rgb(170,160,140)'; g.beginPath(); g.moveTo(tx + 27, ty - 16 + i * 11); g.lineTo(tx + 68, ty - 16 + i * 11); g.stroke();
    }

    const sfx = 620, sfy = 390;
    g.fillStyle = 'rgb(90,95,110)'; g.fillRect(sfx, sfy, 90, 90);
    g.strokeStyle = 'rgb(55,60,75)'; g.lineWidth = 4; g.strokeRect(sfx, sfy, 90, 90);
    g.fillStyle = 'rgb(190,190,200)'; g.beginPath(); g.arc(sfx + 33, sfy + 45, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(120,125,140)'; g.beginPath(); g.arc(sfx + 33, sfy + 45, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(200,200,210)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(sfx + 70, sfy + 31); g.lineTo(sfx + 70, sfy + 59); g.stroke();

    g.fillStyle = 'rgb(110,70,40)'; g.fillRect(30, 330, 76, 150);
    g.strokeStyle = 'rgb(80,50,30)'; g.lineWidth = 5; g.strokeRect(30, 330, 76, 150);
    g.fillStyle = 'rgb(230,200,100)'; g.beginPath(); g.arc(92, 405, 5, 0, Math.PI * 2); g.fill();

    g.fillStyle = 'rgb(140,50,60)';
    g.beginPath(); g.ellipse(400, 520, 150, 50, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(180,80,90)';
    g.beginPath(); g.ellipse(400, 520, 115, 30, 0, 0, Math.PI * 2); g.fill();
}

function makeCharacterCanvas(name, frame = 0) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 42;
    const g = c.getContext('2d');
    const skin = 'rgb(246,204,176)';
    const outline = 'rgb(65,53,66)';
    const boot = 'rgb(71,69,84)';
    let coatDark, coat, coatLight, scarf, hat;
    if (name === 'jack') {
        coatDark = 'rgb(48,91,151)'; coat = 'rgb(66,126,195)'; coatLight = 'rgb(104,164,219)'; scarf = 'rgb(231,196,109)'; hat = 'rgb(50,91,139)';
    } else {
        coatDark = 'rgb(174,76,124)'; coat = 'rgb(221,112,158)'; coatLight = 'rgb(244,159,190)'; scarf = 'rgb(242,211,222)'; hat = 'rgb(193,104,148)';
    }
    const legShift = (frame % 2 === 0) ? -2 : 2;
    const bob = (frame % 2 === 0) ? 0 : -1;

    g.fillStyle = 'rgba(66,87,108,0.3)';
    g.beginPath(); g.ellipse(16, 38, 11, 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(61,69,91)';
    g.fillRect(10, 27 + bob, 5, 8 + legShift);
    g.fillRect(18, 27 + bob, 5, 8 - legShift);
    g.fillStyle = boot;
    g.fillRect(8, 34 + bob + legShift, 8, 5);
    g.fillRect(17, 34 + bob - legShift, 8, 5);
    g.fillStyle = outline; g.fillRect(7, 17 + bob, 18, 13);
    g.fillStyle = coatDark; g.fillRect(8, 18 + bob, 16, 12);
    g.fillStyle = coat; g.fillRect(9, 18 + bob, 13, 10);
    g.fillStyle = coatLight; g.fillRect(10, 19 + bob, 4, 7);
    g.fillStyle = coatDark; g.fillRect(5, 20 + bob, 4, 9); g.fillRect(23, 20 + bob, 4, 9);
    g.fillStyle = coatLight; g.fillRect(5, 21 + bob, 2, 5); g.fillRect(24, 21 + bob, 2, 5);
    g.fillStyle = scarf; g.fillRect(10, 16 + bob, 12, 4); g.fillRect(19, 18 + bob, 4, 7);
    g.fillStyle = 'rgb(218,158,139)'; g.fillRect(13, 14 + bob, 7, 5);
    g.fillStyle = skin; g.fillRect(11, 5 + bob, 11, 12);
    g.fillStyle = outline; g.fillRect(13, 9 + bob, 2, 2); g.fillRect(19, 9 + bob, 2, 2);
    g.fillStyle = 'rgb(255,255,244)'; g.fillRect(13, 9 + bob, 1, 1); g.fillRect(19, 9 + bob, 1, 1);
    g.fillStyle = outline; g.fillRect(9, 2 + bob, 15, 4);
    g.fillStyle = hat; g.fillRect(10, 1 + bob, 13, 4);
    g.fillStyle = 'rgb(245,244,236)'; g.fillRect(9, 4 + bob, 15, 2);
    return c;
}

const jackSprites = [makeCharacterCanvas('jack', 0), makeCharacterCanvas('jack', 1)];
const sofaSprites = [makeCharacterCanvas('sofa', 0), makeCharacterCanvas('sofa', 1)];

let scene = 'world';
let currentHouse = null;
let sofaPos = { x: 150, y: 0 };
let jackPos = { x: 115, y: 0 };
let facing = { x: 1, y: 0 };
let camera = { x: 0, y: 0 };
let activeHouse = null;
let userInput = '';
let messageText = null;
let messageTimer = 0;
let finalScreen = false;
let finalChars = 0;
let fadeAlpha = 0;
let fadeTarget = 0;
let safeAnim = null;
let fireworks = [];
let snowflakes = [];
let snowCaught = 0;
let snowSpawn = 0;
let puzzleTiles = [];
let puzzleSelected = null;
let puzzleMoves = 0;
let roomSofa = { x: ROOM_W / 2, y: 480 };
let roomJack = { x: ROOM_W / 2 - 35, y: 492 };
let minigameActive = null;
let lastTime = performance.now();
let walkPhase = 0;

let footprints = [];
let footTimer = 0;
let footSide = 1;
let hearts = [];
let heartTimer = 0;

const FINAL_MSG = 'Софа, с Новым Годом! Ты — моё самое большое счастье. Ты собрала все подарки: стилус, чехол и клавиатура для твоего нового iPad. Я люблю тебя. — Ваня';
const SAVE_KEY = 'sofa_new_year_save_v1';

function saveProgress() {
    try {
        const data = {
            isMuted,
            tasks: houses.map(h => ({
                stage: h.task.stage,
                code: h.task.code,
                done: h.task.done,
                gift: h.task.gift
            })),
            sofaPos: { x: sofaPos.x, y: sofaPos.y },
            facing: { x: facing.x, y: facing.y }
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) {}
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data) return false;
        if (typeof data.isMuted === 'boolean') {
            isMuted = data.isMuted;
            if (bgMusic) bgMusic.muted = isMuted;
        }
        if (Array.isArray(data.tasks)) {
            data.tasks.forEach((saved, i) => {
                if (houses[i] && saved) {
                    houses[i].task.stage = saved.stage || houses[i].task.stage;
                    houses[i].task.code = saved.code || houses[i].task.code;
                    houses[i].task.done = !!saved.done;
                    houses[i].task.gift = saved.gift || houses[i].task.gift;
                }
            });
        }
        if (data.sofaPos) {
            sofaPos.x = data.sofaPos.x;
            sofaPos.y = data.sofaPos.y;
            jackPos.x = sofaPos.x - 35;
            jackPos.y = sofaPos.y + 12;
        }
        if (data.facing) {
            facing.x = data.facing.x;
            facing.y = data.facing.y;
        }
        return true;
    } catch (e) {
        return false;
    }
}

window.addEventListener('beforeunload', saveProgress);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveProgress();
});

function resetWorldSnow() {
    snowflakes = [];
    for (let i = 0; i < 120; i++) {
        snowflakes.push({
            x: Math.random() * LOGIC_W,
            y: Math.random() * LOGIC_H,
            speed: 30 + Math.random() * 50,
            drift: 10 + Math.random() * 20,
            size: 1 + Math.floor(Math.random() * 3),
            phase: Math.random() * Math.PI * 2
        });
    }
}

function initGame() {
    initAudio();
    if (bgMusic) {
        bgMusic.src = encodeURI('ikson-merry.mp3');
        bgMusic.volume = 0.8;
        bgMusic.load();
    }
    buildWorld();
    sofaPos.y = roadY(150);
    jackPos.y = sofaPos.y + 12;
    const giftPool = [...GIFTS];
    houses.forEach(h => {
        if (h.task.stage === 'question') {
            h.task.code = String(Math.floor(1000 + Math.random() * 9000));
            h.task.gift = giftPool.length ? giftPool.pop() : null;
        }
    });
    loadProgress();
    saveProgress();
    resetWorldSnow();
    resizeCanvas();
}

const keys = {};
window.addEventListener('keydown', e => {
    keys[e.key] = true;
    if (e.key === 'Enter') handleEnter();
    if (e.key === 'Escape') handleEscape();

    if (activeHouse && activeHouse.task.stage === 'question') {
        if (e.key === '1') handleAnswer(0);
        else if (e.key === '2') handleAnswer(1);
        else if (e.key === '3') handleAnswer(2);
    } else if (activeHouse && activeHouse.task.stage === 'safe') {
        if (/^[0-9]$/.test(e.key) && userInput.length < 4) {
            userInput += e.key;
            sounds.click();
        } else if (e.key === 'Backspace') {
            userInput = userInput.slice(0, -1);
            sounds.click();
        }
    }
});
window.addEventListener('keyup', e => keys[e.key] = false);

function toLogic(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (clientX - rect.left - offsetX) / scaleX,
        y: (clientY - rect.top - offsetY) / scaleY
    };
}

function isInsideBtn(x, y, b) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

function getSafePadLayout() {
    const panelW = 700, panelH = 520;
    const px = (LOGIC_W - panelW) / 2;
    const py = (LOGIC_H - panelH) / 2;
    const keysList = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    const cols = 3;
    const btnW = 88, btnH = 46, gap = 10;
    const totalW = cols * btnW + (cols - 1) * gap;
    const startX = px + (panelW - totalW) / 2;
    const startY = py + 265;
    const buttons = [];
    keysList.forEach((label, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        buttons.push({
            label,
            x: startX + col * (btnW + gap),
            y: startY + row * (btnH + gap),
            w: btnW,
            h: btnH
        });
    });
    return buttons;
}

function submitSafeCode() {
    if (!activeHouse) return;
    const task = activeHouse.task;
    if (userInput === task.code) {
        task.done = true;
        task.stage = 'done';
        sounds.chime();
        if (task.gift) {
            safeAnim = { name: task.gift.name, file: task.gift.file, t: 0 };
        }
        activeHouse = null;
        userInput = '';
        resetWorldSnow();
        saveProgress();
    } else {
        messageText = 'Неверный код, попробуй ещё раз.';
        messageTimer = 2.2;
        sounds.click();
        userInput = '';
    }
}

function handleSafeClick(mx, my) {
    if (!activeHouse || activeHouse.task.stage !== 'safe') return;
    const buttons = getSafePadLayout();
    for (const b of buttons) {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
            sounds.click();
            if (b.label === 'C') {
                userInput = '';
            } else if (b.label === 'OK') {
                submitSafeCode();
            } else if (/^[0-9]$/.test(b.label) && userInput.length < 4) {
                userInput += b.label;
            }
            return;
        }
    }
}

function toggleMute() {
    isMuted = !isMuted;
    if (bgMusic) bgMusic.muted = isMuted;
    if (!isMuted) startMusic();
    sounds.click();
    saveProgress();
}

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    startMusic();
    for (const touch of e.changedTouches) {
        const { x, y } = toLogic(touch.clientX, touch.clientY);

        if (isInsideBtn(x, y, muteBtn)) {
            toggleMute();
            continue;
        }
        if ((activeHouse || minigameActive || safeAnim) && isInsideBtn(x, y, closeBtn)) {
            handleEscape();
            continue;
        }
        if (safeAnim) {
            if (safeAnim.t >= 0.8) safeAnim = null;
            continue;
        }
        if (finalScreen) {
            if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length;
            else location.reload();
            continue;
        }
        if (minigameActive) {
            handleMinigameClick(x, y);
            continue;
        }
        if (activeHouse) {
            if (activeHouse.task.stage === 'question') {
                handleQuestionClick(x, y);
            } else if (activeHouse.task.stage === 'safe') {
                handleSafeClick(x, y);
            }
            continue;
        }
        if (Math.hypot(x - enterBtn.x, y - enterBtn.y) < enterBtn.r) {
            handleEnter();
            continue;
        }
        if (Math.hypot(x - joystick.baseX, y - joystick.baseY) < joystick.baseR + 30) {
            joystick.active = true;
            joystick.touchId = touch.identifier;
            joystick.knobX = x;
            joystick.knobY = y;
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) {
            const { x, y } = toLogic(touch.clientX, touch.clientY);
            let dx = x - joystick.baseX;
            let dy = y - joystick.baseY;
            const dist = Math.hypot(dx, dy);
            const maxDist = joystick.baseR;
            if (dist > maxDist) {
                dx = dx / dist * maxDist;
                dy = dy / dist * maxDist;
            }
            joystick.knobX = joystick.baseX + dx;
            joystick.knobY = joystick.baseY + dy;
            joystick.dx = dx / maxDist;
            joystick.dy = dy / maxDist;
        }
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault();
    startMusic();
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) {
            joystick.active = false;
            joystick.touchId = null;
            joystick.knobX = joystick.baseX;
            joystick.knobY = joystick.baseY;
            joystick.dx = 0;
            joystick.dy = 0;
        }
    }
}, { passive: false });

canvas.addEventListener('touchcancel', e => {
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) {
            joystick.active = false;
            joystick.touchId = null;
            joystick.knobX = joystick.baseX;
            joystick.knobY = joystick.baseY;
            joystick.dx = 0;
            joystick.dy = 0;
        }
    }
});

canvas.addEventListener('click', e => {
    startMusic();
    const { x, y } = toLogic(e.clientX, e.clientY);

    if (isInsideBtn(x, y, muteBtn)) {
        toggleMute();
        return;
    }
    if ((activeHouse || minigameActive || safeAnim) && isInsideBtn(x, y, closeBtn)) {
        handleEscape();
        return;
    }
    if (safeAnim) {
        if (safeAnim.t >= 0.8) safeAnim = null;
        return;
    }
    if (finalScreen) {
        if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length;
        else location.reload();
        return;
    }
    if (minigameActive) {
        handleMinigameClick(x, y);
    } else if (activeHouse) {
        if (activeHouse.task.stage === 'question') handleQuestionClick(x, y);
        else if (activeHouse.task.stage === 'safe') handleSafeClick(x, y);
    } else if (Math.hypot(x - enterBtn.x, y - enterBtn.y) < enterBtn.r) {
        handleEnter();
    }
});

function handleQuestionClick(mx, my) {
    const task = activeHouse.task;
    const panelW = 700, panelH = 520;
    const px = (LOGIC_W - panelW) / 2;
    const py = (LOGIC_H - panelH) / 2;
    for (let i = 0; i < task.options.length; i++) {
        const y = py + 170 + i * 70;
        if (mx >= px + 100 && mx <= px + 600 && my >= y && my <= y + 54) {
            handleAnswer(i);
            return;
        }
    }
}

function handleAnswer(index) {
    if (!activeHouse) return;
    const task = activeHouse.task;
    if (index === task.correct) {
        sounds.chime();
        activeHouse = null;
        userInput = '';
        task.stage = 'safe';
        messageText = `Верно! Код от сейфа: ${task.code}`;
        messageTimer = 5;
        saveProgress();
    } else {
        sounds.click();
        messageText = 'Неверно, попробуй ещё раз.';
        messageTimer = 2;
    }
}

function handleMinigameClick(mx, my) {
    if (minigameActive === 'snow') {
        for (let i = snowflakes.length - 1; i >= 0; i--) {
            const f = snowflakes[i];
            if (Math.hypot(mx - f.x, my - f.y) < f.size + 14) {
                snowflakes.splice(i, 1);
                snowCaught++;
                sounds.chime();
                if (snowCaught >= 10) {
                    minigameActive = null;
                    if (currentHouse) {
                        currentHouse.task.done = true;
                        currentHouse.task.stage = 'done';
                        messageText = 'Снежинки пойманы! Домик пройден!';
                        messageTimer = 3;
                    }
                    resetWorldSnow();
                    saveProgress();
                }
                break;
            }
        }
    } else if (minigameActive === 'puzzle') {
        const cell = 90;
        const startX = (LOGIC_W - 4 * cell) / 2;
        const startY = (LOGIC_H - 4 * cell) / 2 - 20;
        const gx = Math.floor((mx - startX) / cell);
        const gy = Math.floor((my - startY) / cell);
        if (gx >= 0 && gx < 4 && gy >= 0 && gy < 4) {
            const idx = gy * 4 + gx;
            if (puzzleSelected === null) {
                puzzleSelected = idx;
                sounds.click();
            } else if (puzzleSelected === idx) {
                puzzleSelected = null;
                sounds.click();
            } else {
                [puzzleTiles[puzzleSelected], puzzleTiles[idx]] = [puzzleTiles[idx], puzzleTiles[puzzleSelected]];
                puzzleSelected = null;
                puzzleMoves++;
                sounds.click();
                if (puzzleTiles.every((v, i) => v === i)) {
                    sounds.chime();
                    minigameActive = null;
                    if (currentHouse) {
                        currentHouse.task.done = true;
                        currentHouse.task.stage = 'done';
                        messageText = 'Пазл собран! Домик пройден!';
                        messageTimer = 3;
                    }
                    resetWorldSnow();
                    saveProgress();
                }
            }
        }
    }
}

function handleEscape() {
    if (safeAnim) {
        safeAnim = null;
    } else if (activeHouse) {
        activeHouse = null;
        userInput = '';
    } else if (minigameActive) {
        minigameActive = null;
        puzzleSelected = null;
        resetWorldSnow();
    }
}

function handleEnter() {
    startMusic();
    if (safeAnim) {
        if (safeAnim.t >= 0.6) safeAnim = null;
        return;
    }
    if (finalScreen) {
        if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length;
        else location.reload();
        return;
    }
    if (minigameActive) return;

    if (activeHouse && activeHouse.task.stage === 'safe') {
        submitSafeCode();
        return;
    }

    if (scene === 'world') {
        let nearest = null, nearestDist = 9999;
        for (const h of houses) {
            if (h.task.done) continue;
            const d = Math.hypot(sofaPos.x - h.x, sofaPos.y - h.y);
            if (d < 120 && d < nearestDist) {
                nearest = h;
                nearestDist = d;
            }
        }
        if (nearest) {
            currentHouse = nearest;
            scene = 'house';
            fadeAlpha = 255;
            fadeTarget = 0;
            roomSofa = { x: ROOM_W / 2, y: 480 };
            roomJack = { x: ROOM_W / 2 - 35, y: 492 };
            saveProgress();
        }
    } else if (scene === 'house') {
        const task = currentHouse.task;
        const dxTable = Math.hypot(roomSofa.x - 260, roomSofa.y - 430);
        const dxSafe = Math.hypot(roomSofa.x - 665, roomSofa.y - 440);
        const dxDoor = Math.hypot(roomSofa.x - 68, roomSofa.y - 420);

        if (dxTable < 85) {
            if (task.stage === 'question') {
                activeHouse = currentHouse;
                userInput = '';
            } else if (task.stage === 'minigame_snow') {
                minigameActive = 'snow';
                snowCaught = 0;
                snowflakes = [];
                snowSpawn = 0;
            } else if (task.stage === 'minigame_puzzle') {
                minigameActive = 'puzzle';
                puzzleTiles = Array.from({ length: 16 }, (_, i) => i);
                for (let i = puzzleTiles.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [puzzleTiles[i], puzzleTiles[j]] = [puzzleTiles[j], puzzleTiles[i]];
                }
                puzzleSelected = null;
                puzzleMoves = 0;
            } else if (task.stage === 'safe') {
                messageText = 'Сначала открой сейф и забери подарок!';
                messageTimer = 2.2;
            } else {
                messageText = 'Ты уже прошла этот домик!';
                messageTimer = 2;
            }
        } else if (dxSafe < 85) {
            if (task.stage === 'safe') {
                activeHouse = currentHouse;
                userInput = '';
            } else if (task.stage === 'question') {
                messageText = 'Сначала ответь на вопрос у стола!';
                messageTimer = 2;
            } else if (task.stage === 'minigame_snow' || task.stage === 'minigame_puzzle') {
                messageText = 'Сначала пройди мини-игру у стола!';
                messageTimer = 2;
            } else {
                messageText = 'Сейф уже открыт, подарок получен!';
                messageTimer = 2;
            }
        } else if (dxDoor < 85) {
            scene = 'world';
            currentHouse = null;
            fadeAlpha = 255;
            fadeTarget = 0;
            resetWorldSnow();
            saveProgress();
        }
    }
}

function update(dt) {
    if (messageTimer > 0) messageTimer -= dt;
    if (fadeAlpha !== fadeTarget) {
        if (fadeAlpha < fadeTarget) fadeAlpha = Math.min(fadeTarget, fadeAlpha + 600 * dt);
        else fadeAlpha = Math.max(fadeTarget, fadeAlpha - 600 * dt);
    }
    if (safeAnim) safeAnim.t += dt;

    if (finalScreen) {
        finalChars = Math.min(FINAL_MSG.length, finalChars + dt * 34);
    }

    const canMove = !activeHouse && !safeAnim && !finalScreen && !minigameActive && fadeAlpha < 20;
    let isMoving = false;

    if (canMove) {
        if (scene === 'world') {
            let dx = joystick.dx, dy = joystick.dy;
            if (keys['ArrowRight'] || keys['d'] || keys['D']) dx += 1;
            if (keys['ArrowLeft'] || keys['a'] || keys['A']) dx -= 1;
            if (keys['ArrowDown'] || keys['s'] || keys['S']) dy += 1;
            if (keys['ArrowUp'] || keys['w'] || keys['W']) dy -= 1;
            if (dx || dy) {
                isMoving = true;
                const len = Math.hypot(dx, dy);
                dx /= len; dy /= len;
                facing = { x: dx, y: dy };
                sofaPos.x = Math.max(20, Math.min(WORLD_W - 20, sofaPos.x + dx * 190 * dt));
                sofaPos.y = Math.max(25, Math.min(WORLD_H - 25, sofaPos.y + dy * 190 * dt));
                walkPhase += dt * 10;
            }
            const tx = sofaPos.x - facing.x * 38, ty = sofaPos.y - facing.y * 38 + 8;
            jackPos.x += (tx - jackPos.x) * Math.min(1, dt * 5);
            jackPos.y += (ty - jackPos.y) * Math.min(1, dt * 5);
        } else {
            let dx = joystick.dx, dy = joystick.dy;
            if (keys['ArrowRight'] || keys['d'] || keys['D']) dx += 1;
            if (keys['ArrowLeft'] || keys['a'] || keys['A']) dx -= 1;
            if (keys['ArrowDown'] || keys['s'] || keys['S']) dy += 1;
            if (keys['ArrowUp'] || keys['w'] || keys['W']) dy -= 1;
            if (dx || dy) {
                isMoving = true;
                const len = Math.hypot(dx, dy);
                dx /= len; dy /= len;
                facing = { x: dx, y: dy };
                roomSofa.x = Math.max(110, Math.min(ROOM_W - 30, roomSofa.x + dx * 180 * dt));
                roomSofa.y = Math.max(400, Math.min(ROOM_H - 30, roomSofa.y + dy * 180 * dt));
                walkPhase += dt * 10;
            }
            const tx = roomSofa.x - facing.x * 38, ty = roomSofa.y - facing.y * 38 + 8;
            roomJack.x += (tx - roomJack.x) * Math.min(1, dt * 5);
            roomJack.y += (ty - roomJack.y) * Math.min(1, dt * 5);
        }
    }

    // Следы на снегу
    if (scene === 'world' && canMove && isMoving) {
        footTimer -= dt;
        if (footTimer <= 0) {
            footTimer = 0.22;
            const px = -facing.y * 7 * footSide;
            const py = facing.x * 7 * footSide;
            footprints.push({
                x: sofaPos.x - facing.x * 8 + px,
                y: sofaPos.y - facing.y * 8 + py,
                ang: Math.atan2(facing.y, facing.x),
                life: 1
            });
            footSide *= -1;
            if (footprints.length > 120) footprints.shift();
        }
    }
    for (let i = footprints.length - 1; i >= 0; i--) {
        footprints[i].life -= dt * 0.035;
        if (footprints[i].life <= 0) footprints.splice(i, 1);
    }

    // Парящие сердечки между Софой и Ваней
    if (scene === 'world' && !finalScreen && !activeHouse && !minigameActive) {
        heartTimer -= dt;
        if (heartTimer <= 0) {
            heartTimer = 0.75;
            hearts.push({
                x: (sofaPos.x + jackPos.x) / 2 + (Math.random() - 0.5) * 16,
                y: (sofaPos.y + jackPos.y) / 2 - 32,
                vx: (Math.random() - 0.5) * 10,
                vy: -18 - Math.random() * 12,
                life: 1,
                size: 6 + Math.random() * 4
            });
        }
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
        const h = hearts[i];
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.life -= dt * 0.7;
        if (h.life <= 0) hearts.splice(i, 1);
    }

    if (minigameActive === 'snow') {
        for (const f of snowflakes) {
            f.y += f.speed * dt;
            f.x += Math.sin(performance.now() / 1000 * 2 + f.phase) * f.drift * dt;
            if (f.y > LOGIC_H + 20) {
                f.y = -20;
                f.x = 50 + Math.random() * (LOGIC_W - 100);
            }
        }
        snowSpawn -= dt;
        if (snowSpawn <= 0 && snowflakes.length < 15) {
            snowSpawn = 0.28 + Math.random() * 0.4;
            snowflakes.push({
                x: 50 + Math.random() * (LOGIC_W - 100),
                y: -20,
                speed: 50 + Math.random() * 50,
                drift: 25 + Math.random() * 35,
                size: 9 + Math.floor(Math.random() * 8),
                phase: Math.random() * Math.PI * 2
            });
        }
    } else {
        for (const f of snowflakes) {
            f.y += f.speed * dt;
            f.x += Math.sin(performance.now() / 1000 * 2 + f.phase) * f.drift * dt;
            if (f.y > LOGIC_H + 10) {
                f.y = -10;
                f.x = Math.random() * LOGIC_W;
            }
            f.x = ((f.x % LOGIC_W) + LOGIC_W) % LOGIC_W;
        }
    }

    const doneCount = houses.filter(h => h.task.done).length;
    if (doneCount === houses.length && !activeHouse && !safeAnim && !minigameActive && !finalScreen && fadeAlpha < 20) {
        finalScreen = true;
        finalChars = 0;
        sounds.fanfare();
        for (let i = 0; i < 50; i++) {
            fireworks.push({
                x: LOGIC_W * 0.2 + Math.random() * LOGIC_W * 0.6,
                y: 100 + Math.random() * 300,
                vx: -50 + Math.random() * 100,
                vy: -100 + Math.random() * 80,
                color: ['#ff6464', '#64ff64', '#6464ff', '#ffff64', '#ff64ff'][Math.floor(Math.random() * 5)],
                life: 0.5 + Math.random()
            });
        }
    }

    for (let i = fireworks.length - 1; i >= 0; i--) {
        const fw = fireworks[i];
        fw.x += fw.vx * dt;
        fw.y += fw.vy * dt;
        fw.vy += 200 * dt;
        fw.life -= dt;
        if (fw.life <= 0) fireworks.splice(i, 1);
    }
}

function drawCloseBtn() {
    ctx.fillStyle = 'rgba(35,49,77,0.9)';
    ctx.fillRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.strokeRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h);
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 18px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('Назад', closeBtn.x + closeBtn.w / 2, closeBtn.y + 27);
    ctx.textAlign = 'left';
}

function drawMuteBtn() {
    ctx.fillStyle = 'rgba(35,49,77,0.9)';
    ctx.fillRect(muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.strokeRect(muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h);
    const cx = muteBtn.x + muteBtn.w / 2;
    const cy = muteBtn.y + muteBtn.h / 2;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 5);
    ctx.lineTo(cx - 8, cy - 5);
    ctx.lineTo(cx - 2, cy - 11);
    ctx.lineTo(cx - 2, cy + 11);
    ctx.lineTo(cx - 8, cy + 5);
    ctx.lineTo(cx - 14, cy + 5);
    ctx.closePath();
    ctx.fill();
    if (isMuted) {
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + 2, cy - 7);
        ctx.lineTo(cx + 14, cy + 7);
        ctx.moveTo(cx + 14, cy - 7);
        ctx.lineTo(cx + 2, cy + 7);
        ctx.stroke();
    } else {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx + 2, cy, 6, -Math.PI / 3, Math.PI / 3);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 2, cy, 11, -Math.PI / 3, Math.PI / 3);
        ctx.stroke();
    }
}

function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a0014';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scaleX, scaleY);
    ctx.beginPath();
    ctx.rect(0, 0, LOGIC_W, LOGIC_H);
    ctx.clip();

    if (scene === 'world') {
        const camX = Math.max(0, Math.min(WORLD_W - LOGIC_W, sofaPos.x - LOGIC_W / 2));
        const camY = Math.max(0, Math.min(WORLD_H - LOGIC_H, sofaPos.y - LOGIC_H / 2));
        camera.x += (camX - camera.x) * 0.1;
        camera.y += (camY - camera.y) * 0.1;
        ctx.drawImage(groundCanvas, camera.x, camera.y, LOGIC_W, LOGIC_H, 0, 0, LOGIC_W, LOGIC_H);

        // Следы на снегу
        for (const fp of footprints) {
            const sx = fp.x - camera.x, sy = fp.y - camera.y;
            if (sx > -30 && sx < LOGIC_W + 30 && sy > -30 && sy < LOGIC_H + 30) {
                ctx.save();
                ctx.translate(sx, sy);
                ctx.rotate(fp.ang);
                ctx.fillStyle = `rgba(150, 182, 206, ${fp.life * 0.65})`;
                ctx.beginPath();
                ctx.ellipse(0, 0, 4, 2.5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        for (const h of houses) {
            const sx = h.x - camera.x, sy = h.y - camera.y;
            if (sx > -100 && sx < LOGIC_W + 100 && sy > -100 && sy < LOGIC_H + 100) {
                ctx.drawImage(h.sprite, sx - h.sprite.width / 2, sy - h.sprite.height);
                if (!h.task.done) {
                    ctx.fillStyle = 'rgba(255,220,126,0.9)';
                    ctx.beginPath();
                    ctx.arc(sx, sy - 108, 6, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        for (const obj of objects) {
            const sx = obj.x - camera.x, sy = obj.y - camera.y;
            if (sx > -60 && sx < LOGIC_W + 60 && sy > -80 && sy < LOGIC_H + 80) {
                ctx.drawImage(obj.sprite, sx - obj.sprite.width / 2, sy - obj.sprite.height);
            }
        }

        const frame = Math.floor(walkPhase) % 2;
        ctx.drawImage(jackSprites[frame], jackPos.x - camera.x - 16, jackPos.y - camera.y - 36);
        ctx.drawImage(sofaSprites[frame], sofaPos.x - camera.x - 16, sofaPos.y - camera.y - 36);

        // Стрелка к ближайшему непройденному домику
        let nearestHouse = null, nearestDist = Infinity;
        for (const h of houses) {
            if (h.task.done) continue;
            const d = Math.hypot(sofaPos.x - h.x, sofaPos.y - h.y);
            if (d < nearestDist) {
                nearestDist = d;
                nearestHouse = h;
            }
        }
        if (nearestHouse && nearestDist > 150 && !finalScreen && !activeHouse && !minigameActive) {
            const dx = nearestHouse.x - sofaPos.x;
            const dy = nearestHouse.y - sofaPos.y;
            const ang = Math.atan2(dy, dx);
            const bob = Math.sin(performance.now() / 180) * 4;
            const distOffset = 52 + bob;
            const sx = sofaPos.x - camera.x + Math.cos(ang) * distOffset;
            const sy = sofaPos.y - camera.y + Math.sin(ang) * distOffset - 10;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(ang);
            ctx.fillStyle = GOLD;
            ctx.strokeStyle = 'rgba(35,49,77,0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(14, 0);
            ctx.lineTo(-8, -8);
            ctx.lineTo(-4, 0);
            ctx.lineTo(-8, 8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // Сердечки
        for (const h of hearts) {
            const sx = h.x - camera.x, sy = h.y - camera.y;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.globalAlpha = Math.max(0, Math.min(1, h.life));
            ctx.fillStyle = '#f4729e';
            const s = h.size;
            ctx.beginPath();
            ctx.moveTo(0, s * 0.3);
            ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.6, -s * 1.1, 0, -s * 0.5);
            ctx.bezierCurveTo(s * 0.6, -s * 1.1, s, -s * 0.4, 0, s * 0.3);
            ctx.fill();
            ctx.restore();
        }

        for (const f of snowflakes) {
            ctx.fillStyle = '#f7fbff';
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
            ctx.fill();
        }
        const doneCount = houses.filter(h => h.task.done).length;
        ctx.fillStyle = 'rgba(35,49,77,0.9)';
        ctx.fillRect(14, 14, 282, 50);
        ctx.fillStyle = SNOW;
        ctx.font = 'bold 18px Courier New';
        ctx.fillText(`Домики: ${doneCount} / ${houses.length}`, 29, 45);
    } else {
        const roomScale = Math.min(LOGIC_W / ROOM_W, LOGIC_H / ROOM_H);
        const offX = (LOGIC_W - ROOM_W * roomScale) / 2;
        const offY = (LOGIC_H - ROOM_H * roomScale) / 2;
        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(roomScale, roomScale);
        drawRoom(ctx, currentHouse.task, performance.now() / 1000);
        const frame = Math.floor(walkPhase) % 2;
        ctx.drawImage(jackSprites[frame], roomJack.x - 16, roomJack.y - 36);
        ctx.drawImage(sofaSprites[frame], roomSofa.x - 16, roomSofa.y - 36);
        ctx.restore();
    }

    // Виньетка для уюта
    const grad = ctx.createRadialGradient(LOGIC_W / 2, LOGIC_H / 2, LOGIC_H * 0.35, LOGIC_W / 2, LOGIC_H / 2, LOGIC_W * 0.68);
    grad.addColorStop(0, 'rgba(10,15,35,0)');
    grad.addColorStop(1, 'rgba(10,15,35,0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);

    if (activeHouse) {
        const task = activeHouse.task;
        ctx.fillStyle = 'rgba(18,28,51,0.72)';
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        const panelW = 700, panelH = 520;
        const px = (LOGIC_W - panelW) / 2;
        const py = (LOGIC_H - panelH) / 2;
        ctx.fillStyle = '#f6f9fd';
        ctx.fillRect(px, py, panelW, panelH);
        ctx.fillStyle = INK;
        ctx.font = 'bold 36px Courier New';
        ctx.fillText(task.title, px + 50, py + 55);

        if (task.stage === 'question') {
            ctx.font = 'bold 24px Courier New';
            ctx.fillText(task.question, px + 50, py + 115);
            task.options.forEach((opt, i) => {
                const y = py + 170 + i * 70;
                ctx.fillStyle = '#e1edf6';
                ctx.fillRect(px + 100, y, 500, 54);
                ctx.fillStyle = INK;
                ctx.font = 'bold 22px Courier New';
                ctx.fillText(`${i + 1}. ${opt}`, px + 130, y + 34);
            });
            ctx.fillStyle = PURPLE;
            ctx.font = '16px Courier New';
            ctx.fillText('Нажми на вариант ответа или клавишу 1, 2, 3', px + 100, py + panelH - 35);
        } else if (task.stage === 'safe') {
            ctx.font = 'bold 22px Courier New';
            ctx.fillText('Введи 4-значный код от сейфа:', px + 50, py + 125);
            ctx.fillStyle = '#e1edf6';
            ctx.fillRect(px + 200, py + 155, 300, 64);
            ctx.fillStyle = INK;
            ctx.font = 'bold 36px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText(userInput ? userInput.padEnd(4, '_') : '_ _ _ _', px + 350, py + 198);
            ctx.textAlign = 'left';

            const buttons = getSafePadLayout();
            buttons.forEach(b => {
                ctx.fillStyle = b.label === 'OK' ? '#c9e7cf' : (b.label === 'C' ? '#f3d1d1' : '#e1edf6');
                ctx.fillRect(b.x, b.y, b.w, b.h);
                ctx.strokeStyle = '#b9cde0';
                ctx.lineWidth = 2;
                ctx.strokeRect(b.x, b.y, b.w, b.h);
                ctx.fillStyle = INK;
                ctx.font = 'bold 22px Courier New';
                ctx.textAlign = 'center';
                ctx.fillText(b.label, b.x + b.w / 2, b.y + 30);
                ctx.textAlign = 'left';
            });
        }
    }

    if (minigameActive === 'snow') {
        ctx.fillStyle = '#141e3c';
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        for (const f of snowflakes) {
            ctx.fillStyle = '#f7fbff';
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = SNOW;
        ctx.font = 'bold 36px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('Поймай снежинки!', LOGIC_W / 2, 55);
        ctx.fillStyle = GOLD;
        ctx.font = 'bold 24px Courier New';
        ctx.fillText(`Поймано: ${snowCaught} / 10`, LOGIC_W / 2, 100);
        ctx.textAlign = 'left';
    }

    if (minigameActive === 'puzzle') {
        ctx.fillStyle = '#141e3c';
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        const cell = 90;
        const startX = (LOGIC_W - 4 * cell) / 2;
        const startY = (LOGIC_H - 4 * cell) / 2 - 20;
        puzzleTiles.forEach((val, i) => {
            const gx = i % 4, gy = Math.floor(i / 4);
            const x = startX + gx * cell, y = startY + gy * cell;
            const isCorrect = val === i;
            ctx.fillStyle = (i === puzzleSelected) ? '#ffdc64' : (isCorrect ? '#7bc48f' : '#6496c8');
            ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
            ctx.fillStyle = INK;
            ctx.font = 'bold 36px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText(String(val + 1), x + cell / 2, y + cell / 2 + 12);
            ctx.textAlign = 'left';
        });
        ctx.fillStyle = SNOW;
        ctx.font = 'bold 36px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('Собери пазл!', LOGIC_W / 2, 50);
        ctx.fillStyle = GOLD;
        ctx.font = 'bold 24px Courier New';
        ctx.fillText(`Ходов: ${puzzleMoves}`, LOGIC_W / 2, 95);
        ctx.textAlign = 'left';
    }

    if (safeAnim) {
        ctx.fillStyle = 'rgba(12,18,36,0.86)';
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        ctx.fillStyle = '#f8fafd';
        ctx.fillRect(140, 80, 680, 480);
        if (safeAnim.t < 0.8) {
            ctx.fillStyle = '#5a5f6e';
            ctx.fillRect(LOGIC_W / 2 - 90, 190, 180, 180);
            ctx.fillStyle = INK;
            ctx.font = 'bold 24px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText('Сейф открывается...', LOGIC_W / 2, 440);
            ctx.textAlign = 'left';
        } else {
            ctx.fillStyle = '#3c8c50';
            ctx.font = 'bold 36px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText('Подарок получен!', LOGIC_W / 2, 130);

            const img = giftImages[safeAnim.file];
            if (img && img.complete && img.naturalWidth > 0) {
                const maxW = 320, maxH = 230;
                const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
                const dw = img.naturalWidth * ratio;
                const dh = img.naturalHeight * ratio;
                ctx.drawImage(img, LOGIC_W / 2 - dw / 2, 175 + (maxH - dh) / 2, dw, dh);
            } else {
                ctx.fillStyle = 'rgb(231,119,159)';
                ctx.beginPath();
                ctx.arc(LOGIC_W / 2 - 20, 280, 25, 0, Math.PI * 2);
                ctx.arc(LOGIC_W / 2 + 20, 280, 25, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.moveTo(LOGIC_W / 2 - 45, 290);
                ctx.lineTo(LOGIC_W / 2, 350);
                ctx.lineTo(LOGIC_W / 2 + 45, 290);
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = INK;
            ctx.font = 'bold 24px Courier New';
            ctx.fillText(safeAnim.name, LOGIC_W / 2, 450);
            ctx.fillStyle = PURPLE;
            ctx.font = '16px Courier New';
            ctx.fillText('Нажми на экран или Enter, чтобы продолжить', LOGIC_W / 2, 515);
            ctx.textAlign = 'left';
        }
    }

    // Постоянная плашка с кодом от сейфа (не перекрывает кнопку звука)
    if (scene === 'house' && currentHouse && currentHouse.task.stage === 'safe' && !safeAnim && !finalScreen) {
        const bx = LOGIC_W - 310, by = 8, bw = 224, bh = 46;
        ctx.fillStyle = 'rgba(35,49,77,0.92)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = GOLD;
        ctx.font = 'bold 18px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText(`Код от сейфа: ${currentHouse.task.code}`, bx + bw / 2, by + 29);
        ctx.textAlign = 'left';
    }

    if (messageText && messageTimer > 0) {
        ctx.fillStyle = 'rgba(35,49,77,0.92)';
        ctx.fillRect(LOGIC_W / 2 - 290, LOGIC_H - 96, 580, 44);
        ctx.fillStyle = SNOW;
        ctx.font = 'bold 20px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText(messageText, LOGIC_W / 2, LOGIC_H - 67);
        ctx.textAlign = 'left';
    }

    if (finalScreen) {
        ctx.fillStyle = 'rgba(19,28,51,0.88)';
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        ctx.fillStyle = '#f8fafd';
        ctx.fillRect(100, 125, 760, 390);
        ctx.fillStyle = '#4d5b8f';
        ctx.font = 'bold 36px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('С Новым годом!', LOGIC_W / 2, 195);
        ctx.fillStyle = INK;
        ctx.font = 'bold 22px Courier New';

        const typed = FINAL_MSG.slice(0, Math.floor(finalChars));
        const cursor = finalChars < FINAL_MSG.length
            ? (Math.floor(performance.now() / 350) % 2 === 0 ? '_' : ' ')
            : '';
        const msg = typed + cursor;
        const words = msg.split(' ');
        let line = '';
        let y = 260;
        for (const w of words) {
            const test = line + w + ' ';
            if (ctx.measureText(test).width > 620) {
                ctx.fillText(line, LOGIC_W / 2, y);
                line = w + ' ';
                y += 30;
            } else {
                line = test;
            }
        }
        ctx.fillText(line, LOGIC_W / 2, y);

        ctx.fillStyle = PURPLE;
        ctx.font = '16px Courier New';
        ctx.fillText(
            finalChars < FINAL_MSG.length
                ? 'Нажми, чтобы показать весь текст...'
                : 'Нажми на экран или Enter, чтобы закончить',
            LOGIC_W / 2, 455
        );
        for (const fw of fireworks) {
            ctx.fillStyle = fw.color;
            ctx.beginPath();
            ctx.arc(fw.x, fw.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.textAlign = 'left';
    }

    const showHud = (scene === 'world' || scene === 'house') &&
        !activeHouse && !minigameActive && !safeAnim && !finalScreen;

    if (showHud) {
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.arc(joystick.baseX, joystick.baseY, joystick.baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = joystick.active ? 'rgba(255,220,126,0.7)' : 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.arc(joystick.knobX, joystick.knobY, joystick.knobR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,220,126,0.5)';
        ctx.beginPath();
        ctx.arc(enterBtn.x, enterBtn.y, enterBtn.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('Enter', enterBtn.x, enterBtn.y + 6);
        ctx.textAlign = 'left';
    }

    // Кнопка Назад в окнах/мини-играх
    if (activeHouse || minigameActive || safeAnim) {
        drawCloseBtn();
    }

    // Кнопка звука всегда сверху
    drawMuteBtn();

    if (fadeAlpha > 0) {
        ctx.fillStyle = `rgba(0,0,0,${fadeAlpha / 255})`;
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
    }
    ctx.restore();
}

function gameLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
}

initGame();
requestAnimationFrame(gameLoop);
