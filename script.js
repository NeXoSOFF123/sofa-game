const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const LOGIC_W = 960, LOGIC_H = 640;
const WORLD_W = 2600, WORLD_H = 2200;
const ROOM_W = 900, ROOM_H = 600;

let scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0;

const joystick = { baseX: 120, baseY: 510, baseR: 70, knobX: 120, knobY: 510, knobR: 35, active: false, touchId: null, dx: 0, dy: 0 };
const enterBtn = { x: 860, y: 510, r: 50 };
const closeBtn = { x: 24, y: 20, w: 96, h: 42 };
const muteBtn = { x: LOGIC_W - 74, y: 14, w: 60, h: 46 };
const resetBtn = { x: LOGIC_W / 2 - 140, y: 430, w: 280, h: 42 };

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const scale = Math.min(canvas.width / LOGIC_W, canvas.height / LOGIC_H);
    scaleX = scale; scaleY = scale;
    offsetX = (canvas.width - LOGIC_W * scale) / 2;
    offsetY = (canvas.height - LOGIC_H * scale) / 2;
    if (!joystick.active) {
        joystick.baseX = 120;
        joystick.baseY = LOGIC_H - 130;
        joystick.knobX = joystick.baseX;
        joystick.knobY = joystick.baseY;
    }
    enterBtn.x = LOGIC_W - 100;
    enterBtn.y = LOGIC_H - 130;
}
window.addEventListener('resize', resizeCanvas);

const SNOW = '#f0f8ff', INK = '#283049', PURPLE = '#7e77ab', GOLD = '#ffdc7e';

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
GIFTS.forEach(g => { const img = new Image(); img.src = encodeURI(g.file); giftImages[g.file] = img; });

const bgMusic = document.getElementById('bgMusic');
let audioCtx = null, isMuted = false, noiseBuffer = null, vignetteCanvas = null, paused = false;

function initAudio() {
    if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (AudioCtor) audioCtx = new AudioCtor();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}

function startMusic() {
    initAudio();
    if (!bgMusic) return;
    bgMusic.muted = isMuted;
    bgMusic.volume = 0.8;
    if (bgMusic.paused) {
        const p = bgMusic.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
    }
}

function vibrate(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
}

function unlockMedia() { startMusic(); }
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
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + duration);
}

function getNoiseBuffer() {
    if (noiseBuffer || !audioCtx) return noiseBuffer;
    const len = Math.floor(audioCtx.sampleRate * 0.12);
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
}

function playSnowStep() {
    if (isMuted || !audioCtx || audioCtx.state !== 'running') return;
    const buf = getNoiseBuffer();
    if (!buf) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + Math.random() * 400;
    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    src.start(now);
}

const sounds = {
    chime: () => playTone([880, 1175, 1480], 0.55, 0.2),
    click: () => playTone([600, 800], 0.08, 0.12),
    fanfare: () => playTone([523, 659, 784, 1046], 0.8, 0.2),
    error: () => playTone([220, 180], 0.25, 0.18),
};

function roundRect(g, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + h, rad);
    g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
}

function roadY(x) {
    const t = x / WORLD_W;
    return Math.floor(WORLD_H * 0.50 + 440 * Math.sin(t * Math.PI * 2 - 0.7) + 135 * Math.sin(t * Math.PI * 5));
}

let groundCanvas = null, houses = [], objects = [], roadLamps = [];

function makeTree(size, variant = 0) {
    const w = Math.floor(size * 1.25), h = Math.floor(size * 1.75);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), cx = Math.floor(w / 2);
    g.fillStyle = 'rgba(119,152,174,0.25)'; g.beginPath(); g.ellipse(cx, h - 13, size / 2, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(111,78,65)'; g.fillRect(cx - 4, h - 25, 8, 20);
    g.fillStyle = 'rgb(151,111,87)'; g.fillRect(cx - 2, h - 24, 2, 16);
    const greens = [['rgb(24,77,70)', 'rgb(41,111,88)'], ['rgb(30,85,78)', 'rgb(49,121,97)'], ['rgb(34,91,79)', 'rgb(54,128,100)']];
    const [dark, light] = greens[variant % greens.length];
    const tiers = [[3, size * 0.45], [size * 0.18, size * 0.65], [size * 0.42, size * 0.75]];
    for (let tier = 0; tier < tiers.length; tier++) {
        const [top, half] = tiers[tier], bottom = Math.min(h - 16, top + size * 0.64);
        g.fillStyle = dark; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx - half, bottom); g.lineTo(cx + half, bottom); g.closePath(); g.fill();
        g.fillStyle = light; g.beginPath(); g.moveTo(cx, top + 5); g.lineTo(cx - half / 2, bottom - 3); g.lineTo(cx, bottom - 5); g.closePath(); g.fill();
        g.strokeStyle = 'rgb(218,239,249)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(cx - half / 2, top + size * 0.27); g.lineTo(cx + half / 3, top + size * 0.27 + 2); g.stroke();
        if (tier < 2) { g.lineWidth = 2; g.beginPath(); g.moveTo(cx - half / 3, bottom - 11); g.lineTo(cx + half / 2, bottom - 9); g.stroke(); }
    }
    return c;
}

function makeHouse() {
    const w = 110, h = 112, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(205,170,125)'; g.fillRect(10, 42, 90, 60);
    g.fillStyle = 'rgb(180,140,95)'; g.fillRect(10, 42, 90, 6);
    g.fillStyle = 'rgb(120,60,60)'; g.beginPath(); g.moveTo(4, 42); g.lineTo(55, 8); g.lineTo(106, 42); g.closePath(); g.fill();
    g.fillStyle = 'rgb(150,80,80)'; g.beginPath(); g.moveTo(55, 8); g.lineTo(106, 42); g.lineTo(88, 42); g.lineTo(55, 19); g.closePath(); g.fill();
    g.fillStyle = 'rgb(246,252,255)'; g.beginPath(); g.moveTo(3, 42); g.lineTo(55, 5); g.lineTo(107, 42); g.lineTo(99, 46); g.lineTo(55, 14); g.lineTo(11, 46); g.closePath(); g.fill();
    g.fillStyle = 'rgb(125,70,60)'; g.fillRect(78, 8, 14, 22);
    g.fillStyle = 'rgb(245,252,255)'; g.fillRect(76, 5, 18, 5);
    g.fillStyle = 'rgb(110,70,40)'; g.fillRect(45, 66, 22, 36);
    g.fillStyle = 'rgb(255,240,150)'; g.fillRect(68, 54, 20, 18);
    g.strokeStyle = 'rgb(110,70,40)'; g.lineWidth = 2; g.strokeRect(68, 54, 20, 18);
    g.beginPath(); g.moveTo(78, 54); g.lineTo(78, 72); g.moveTo(68, 63); g.lineTo(88, 63); g.stroke();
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
    TASKS.forEach((task, i) => { const x = 400 + i * 500, y = roadY(x) - 40; houses.push({ x, y, sprite: makeHouse(), task }); });
    objects = [];
    let attempts = 0;
    while (objects.length < 260 && attempts < 12000) {
        attempts++;
        const x = 35 + Math.random() * (WORLD_W - 70), y = 55 + Math.random() * (WORLD_H - 105);
        if (Math.abs(y - roadY(x)) < 115) continue;
        if (houses.some(h => Math.hypot(x - h.x, y - h.y) < 150)) continue;
        if (Math.random() < 0.69) {
            const size = 35 + Math.floor(Math.random() * 27);
            objects.push({ x, y, sprite: makeTree(size, Math.floor(Math.random() * 3)), radius: size * 0.34, kind: 'tree' });
        }
    }
    roadLamps = [];
    for (let i = 0; i < 6; i++) { const x = 200 + i * 420; roadLamps.push({ x, y: roadY(x) - 52, phase: i * 1.7 }); }
}

const TABLE_INTERACT = { x: 245, y: 472, r: 95 };
const SAFE_INTERACT = { x: 660, y: 476, r: 95 };
const DOOR_INTERACT = { x: 72, y: 472, r: 90 };
const ROOM_CHAR_SCALE = 3.1;

function drawRoomBackground(g, task, timeNow) {
    const wallGrad = g.createLinearGradient(0, 0, 0, 305);
    wallGrad.addColorStop(0, 'rgb(38,26,52)'); wallGrad.addColorStop(1, 'rgb(58,39,72)');
    g.fillStyle = wallGrad; g.fillRect(0, 0, ROOM_W, 305);
    g.fillStyle = 'rgba(255,220,180,0.045)';
    for (let x = 0; x < ROOM_W; x += 44) g.fillRect(x, 0, 18, 296);
    g.fillStyle = 'rgb(72,48,42)'; g.fillRect(0, 288, ROOM_W, 18);
    g.fillStyle = 'rgb(110,76,56)'; g.fillRect(0, 288, ROOM_W, 5);
    const floorGrad = g.createLinearGradient(0, 305, 0, ROOM_H);
    floorGrad.addColorStop(0, 'rgb(84,54,40)'); floorGrad.addColorStop(1, 'rgb(56,35,27)');
    g.fillStyle = floorGrad; g.fillRect(0, 305, ROOM_W, ROOM_H - 305);
    g.strokeStyle = 'rgba(30,18,14,0.45)'; g.lineWidth = 2;
    for (let y = 335; y < ROOM_H; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(ROOM_W, y); g.stroke(); }
    for (let row = 0; row < 9; row++) {
        const y = 305 + row * 34, offset = (row % 2) * 60;
        for (let x = offset; x < ROOM_W; x += 120) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 12, y + 34); g.stroke(); }
    }
    g.save(); g.translate(440, 505);
    g.fillStyle = 'rgba(20,12,18,0.35)'; g.beginPath(); g.ellipse(0, 6, 200, 78, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(115,38,52)'; g.beginPath(); g.ellipse(0, 0, 195, 74, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(232,192,110)'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 176, 64, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgb(152,56,72)'; g.beginPath(); g.ellipse(0, 0, 145, 50, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(240,210,140,0.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, 110, 36, 0, 0, Math.PI * 2); g.stroke();
    g.restore();

    g.fillStyle = 'rgb(28,22,44)'; g.fillRect(74, 52, 204, 154);
    g.fillStyle = 'rgb(22,34,68)'; g.fillRect(84, 62, 184, 134);
    g.fillStyle = 'rgb(248,244,214)'; g.beginPath(); g.arc(215, 98, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(22,34,68,0.95)'; g.beginPath(); g.arc(207, 94, 16, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 12; i++) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(timeNow * 2 + i));
        g.fillStyle = `rgba(240,248,255,${tw * 0.8})`; g.beginPath(); g.arc(92 + (i * 53) % 168, 70 + (i * 37) % 110, 1.5, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 16; i++) {
        g.fillStyle = 'rgba(240,248,255,0.8)'; g.beginPath(); g.arc(90 + ((i * 37 + timeNow * 24) % 170), 66 + ((i * 29 + timeNow * 18) % 124), 2, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgb(125,84,58)'; g.lineWidth = 8; g.strokeRect(80, 58, 192, 142);
    g.lineWidth = 5; g.beginPath(); g.moveTo(176, 62); g.lineTo(176, 196); g.moveTo(84, 128); g.lineTo(268, 128); g.stroke();
    g.fillStyle = 'rgb(148,104,72)'; g.fillRect(68, 200, 216, 12);
    g.fillStyle = 'rgb(138,46,66)';
    g.beginPath(); g.moveTo(64, 44); g.lineTo(106, 44); g.quadraticCurveTo(92, 130, 72, 206); g.lineTo(60, 206); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(282, 44); g.lineTo(246, 44); g.quadraticCurveTo(258, 130, 276, 206); g.lineTo(288, 206); g.closePath(); g.fill();
    g.fillStyle = 'rgb(232,192,110)'; g.fillRect(58, 42, 228, 8);
    for (let i = 0; i < 3; i++) {
        const cx = 110 + i * 58, fl = Math.sin(timeNow * 9 + i) * 2;
        g.fillStyle = 'rgb(246,238,220)'; g.fillRect(cx - 5, 176, 10, 24);
        g.fillStyle = 'rgb(255,205,90)'; g.beginPath(); g.ellipse(cx, 170 + fl, 4, 7, 0, 0, Math.PI * 2); g.fill();
    }

    g.fillStyle = 'rgb(130,88,52)'; g.fillRect(305, 62, 76, 96);
    g.fillStyle = 'rgb(46,72,96)'; g.fillRect(314, 71, 58, 78);
    g.fillStyle = 'rgb(230,238,246)'; g.beginPath(); g.moveTo(314, 138); g.lineTo(342, 98); g.lineTo(372, 138); g.closePath(); g.fill();
    g.fillStyle = 'rgb(255,225,120)'; g.beginPath(); g.arc(356, 88, 7, 0, Math.PI * 2); g.fill();

    const colors = ['rgb(255,90,90)', 'rgb(255,220,90)', 'rgb(90,220,120)', 'rgb(90,170,255)', 'rgb(220,110,255)'];
    g.strokeStyle = 'rgba(40,35,50,0.7)'; g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= 26; i++) { const x = 20 + i * 34, y = 26 + Math.sin(i * 0.6 + 1.2) * 14; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
    for (let i = 0; i < 26; i++) {
        const x = 20 + i * 34, y = 26 + Math.sin(i * 0.6 + 1.2) * 14, pulse = 3.5 + Math.abs(Math.sin(timeNow * 3 + i)) * 3.5;
        g.fillStyle = colors[i % colors.length]; g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.fill();
    }

    const fx = 420, fy = 285;
    g.fillStyle = 'rgb(72,64,68)'; g.fillRect(fx - 95, fy - 175, 190, 175);
    g.strokeStyle = 'rgb(45,38,44)'; g.lineWidth = 3;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) g.strokeRect(fx - 95 + c * 38 + (r % 2) * 19, fy - 175 + r * 29, 38, 29);
    g.fillStyle = 'rgb(24,18,22)';
    g.beginPath(); g.moveTo(fx - 58, fy); g.lineTo(fx - 58, fy - 78); g.quadraticCurveTo(fx, fy - 118, fx + 58, fy - 78); g.lineTo(fx + 58, fy); g.closePath(); g.fill();
    const fireGlow = g.createRadialGradient(fx, fy - 45, 5, fx, fy - 45, 160);
    fireGlow.addColorStop(0, 'rgba(255,160,60,0.42)'); fireGlow.addColorStop(0.5, 'rgba(255,120,40,0.14)'); fireGlow.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = fireGlow; g.beginPath(); g.arc(fx, fy - 45, 160, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 6; i++) {
        const fl = Math.sin(timeNow * 7 + i * 1.3) * 6, fh = 26 + (i % 2) * 12;
        g.fillStyle = i < 3 ? 'rgb(255,110,40)' : 'rgb(255,190,70)';
        g.beginPath(); g.ellipse(fx - 28 + i * 11, fy - 24 - i * 2 + fl * 0.4, 11, fh, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(255,238,160)'; g.beginPath(); g.ellipse(fx, fy - 16, 12, 10, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) {
        const st = (timeNow * 1.4 + i * 0.37) % 1;
        g.fillStyle = `rgba(255,190,80,${1 - st})`; g.beginPath(); g.arc(fx + Math.sin(i * 2 + timeNow * 4) * 22, fy - 36 - st * 85, 2.2, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(96,64,48)'; g.fillRect(fx - 112, fy - 192, 224, 18);
    g.fillStyle = 'rgb(130,90,64)'; g.fillRect(fx - 112, fy - 192, 224, 5);
    for (let i = 0; i < 3; i++) {
        const sx = fx - 66 + i * 66;
        g.fillStyle = ['rgb(190,54,62)', 'rgb(64,142,92)', 'rgb(186,72,126)'][i];
        g.fillRect(sx - 9, fy - 182, 18, 26); g.beginPath(); g.arc(sx + 3, fy - 158, 9, 0, Math.PI, false); g.fill();
        g.fillStyle = 'rgb(246,244,236)'; g.fillRect(sx - 9, fy - 184, 18, 6);
    }

    const treeX = 735, treeY = 300;
    g.fillStyle = 'rgba(18,10,16,0.4)'; g.beginPath(); g.ellipse(treeX, treeY + 2, 78, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(96,60,36)'; g.fillRect(treeX - 12, treeY - 34, 24, 36);
    [[132, 92, 'rgb(20,78,58)'], [106, 80, 'rgb(28,100,74)'], [78, 68, 'rgb(36,120,88)'], [50, 56, 'rgb(46,140,102)']].forEach(([w, h, col], i) => {
        const top = treeY - 280 + i * 48, bottom = top + h;
        g.fillStyle = col; g.beginPath(); g.moveTo(treeX, top); g.lineTo(treeX - w / 2, bottom); g.lineTo(treeX + w / 2, bottom); g.closePath(); g.fill();
        g.fillStyle = 'rgba(246,252,255,0.85)';
        g.beginPath(); g.moveTo(treeX - w / 4, bottom - 6); g.quadraticCurveTo(treeX, bottom - 16, treeX + w / 4, bottom - 6); g.quadraticCurveTo(treeX, bottom - 2, treeX - w / 4, bottom - 6); g.fill();
    });
    const ballColors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#e66bff', '#ff9f43'];
    for (let i = 0; i < 24; i++) {
        const t = i / 24, y = treeY - 258 + t * 230, spread = 18 + t * 46, x = treeX + Math.sin(i * 2.4) * spread;
        g.fillStyle = ballColors[i % ballColors.length]; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 1.2, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(255,225,100)'; g.beginPath();
    const sx = treeX, sy = treeY - 296;
    for (let i = 0; i < 10; i++) { const r = (i % 2 === 0) ? 20 : 9, ang = Math.PI / 5 * i - Math.PI / 2 + Math.sin(timeNow * 2) * 0.08; g.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r); }
    g.closePath(); g.fill();
    [{ x: treeX - 44, y: treeY - 6, w: 32, h: 26, c: '#c8434f', r: '#ffd97a' }, { x: treeX - 6, y: treeY - 2, w: 38, h: 30, c: '#3f7cc4', r: '#f6f2e8' }, { x: treeX + 34, y: treeY - 4, w: 28, h: 24, c: '#4f9e67', r: '#ffdc7e' }].forEach(b => {
        g.fillStyle = b.c; g.fillRect(b.x, b.y, b.w, b.h);
        g.fillStyle = b.r; g.fillRect(b.x + b.w / 2 - 3, b.y, 6, b.h); g.fillRect(b.x, b.y + b.h / 2 - 3, b.w, 6);
    });

    g.fillStyle = 'rgb(82,54,36)'; g.fillRect(22, 258, 102, 202);
    g.fillStyle = 'rgb(112,74,46)'; g.fillRect(32, 268, 82, 192);
    g.strokeStyle = 'rgb(74,48,28)'; g.lineWidth = 3; g.strokeRect(42, 280, 62, 72); g.strokeRect(42, 366, 62, 82);
    g.fillStyle = 'rgb(230,244,255)'; g.beginPath(); g.arc(73, 308, 16, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(74,48,28)'; g.stroke();
    g.fillStyle = 'rgb(232,192,110)'; g.beginPath(); g.arc(102, 368, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(42,112,72)'; g.lineWidth = 9; g.beginPath(); g.arc(73, 326, 22, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgb(210,54,66)';
    for (let i = 0; i < 5; i++) { const a = i * 1.26; g.beginPath(); g.arc(73 + Math.cos(a) * 22, 326 + Math.sin(a) * 22, 3.5, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(73, 304, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(92,66,48)'; g.beginPath(); g.moveTo(28, 468); g.lineTo(118, 468); g.lineTo(104, 488); g.lineTo(42, 488); g.closePath(); g.fill();
}

function drawTable(g, timeNow, highlight) {
    const tx = 140, ty = 332, tw = 210, th = 74;
    g.fillStyle = 'rgba(16,10,14,0.42)'; g.beginPath(); g.ellipse(tx + tw / 2, ty + th + 46, 104, 20, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(84,52,32)'; g.fillRect(tx + 14, ty + th, 16, 46); g.fillRect(tx + tw - 30, ty + th, 16, 46);
    g.fillStyle = 'rgb(104,66,40)'; g.fillRect(tx + 4, ty + th - 10, tw - 8, 18);
    const topGrad = g.createLinearGradient(tx, ty, tx, ty + th);
    topGrad.addColorStop(0, 'rgb(164,108,64)'); topGrad.addColorStop(1, 'rgb(130,82,46)');
    g.fillStyle = topGrad; roundRect(g, tx, ty, tw, th, 8); g.fill();
    g.strokeStyle = 'rgb(84,50,28)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgb(168,48,64)'; g.fillRect(tx + 64, ty + 6, 80, th - 12);
    g.strokeStyle = 'rgba(246,214,130,0.7)'; g.lineWidth = 2; g.strokeRect(tx + 68, ty + 10, 72, th - 20);
    g.fillStyle = 'rgb(248,244,230)'; g.beginPath(); g.moveTo(tx + 18, ty + 20); g.lineTo(tx + 58, ty + 14); g.lineTo(tx + 64, ty + 48); g.lineTo(tx + 24, ty + 54); g.closePath(); g.fill();
    g.strokeStyle = 'rgb(170,155,128)'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(tx + 40, ty + 16); g.lineTo(tx + 44, ty + 51); g.stroke();
    g.fillStyle = 'rgb(52,60,86)'; g.beginPath(); g.arc(tx + 66, ty + 24, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgb(240,236,226)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(tx + 66, ty + 18); g.lineTo(tx + 78, ty + 4); g.stroke();
    const lx = tx + tw - 30, ly = ty + 16;
    const glow = g.createRadialGradient(lx, ly, 2, lx, ly, 72);
    glow.addColorStop(0, `rgba(255,214,120,${highlight ? 0.55 : 0.35})`); glow.addColorStop(1, 'rgba(255,214,120,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, 72, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(46,44,52)'; g.fillRect(lx - 9, ly - 12, 18, 24);
    g.fillStyle = 'rgb(255,224,130)'; g.fillRect(lx - 6, ly - 9, 12, 18);
    g.fillStyle = 'rgb(46,44,52)'; g.fillRect(lx - 11, ly - 15, 22, 4); g.fillRect(lx - 11, ly + 11, 22, 4);
    const mx = tx + 154, my = ty + 26;
    g.fillStyle = 'rgb(238,234,224)'; g.fillRect(mx, my, 20, 24);
    g.strokeStyle = 'rgb(238,234,224)'; g.lineWidth = 3; g.beginPath(); g.arc(mx + 20, my + 12, 7, -Math.PI / 2, Math.PI / 2); g.stroke();
    g.fillStyle = 'rgb(120,66,42)'; g.fillRect(mx, my, 20, 6);
    for (let i = 0; i < 3; i++) {
        const st = (timeNow * 0.8 + i * 0.33) % 1;
        g.fillStyle = `rgba(246,248,255,${(1 - st) * 0.45})`;
        g.beginPath(); g.arc(mx + 10 + Math.sin(timeNow * 3 + i) * 4, my - 4 - st * 28, 3 + st * 3, 0, Math.PI * 2); g.fill();
    }
    if (highlight) {
        g.strokeStyle = `rgba(255,220,126,${0.55 + Math.sin(timeNow * 6) * 0.3})`;
        g.lineWidth = 4; roundRect(g, tx - 4, ty - 4, tw + 8, th + 8, 10); g.stroke();
    }
}

function drawSafeObject(g, task, timeNow, highlight) {
    const sx = 585, sy = 306, sw = 150, sh = 146;
    g.fillStyle = 'rgba(16,10,14,0.45)'; g.beginPath(); g.ellipse(sx + sw / 2, sy + sh + 8, 82, 16, 0, 0, Math.PI * 2); g.fill();
    const opened = task.stage === 'done';
    const bodyGrad = g.createLinearGradient(sx, sy, sx + sw, sy + sh);
    bodyGrad.addColorStop(0, '#5d6478'); bodyGrad.addColorStop(0.5, '#3e4454'); bodyGrad.addColorStop(1, '#2c303d');
    g.fillStyle = bodyGrad; roundRect(g, sx, sy, sw, sh, 10); g.fill();
    g.strokeStyle = '#1f222c'; g.lineWidth = 4; g.stroke();
    if (opened) {
        g.fillStyle = '#181a22'; roundRect(g, sx + 12, sy + 12, sw - 24, sh - 24, 6); g.fill();
        g.fillStyle = 'rgba(255,220,126,0.85)'; g.beginPath(); g.arc(sx + sw / 2, sy + sh / 2, 16 + Math.sin(timeNow * 4) * 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#4a5164'; g.beginPath(); g.moveTo(sx + sw - 10, sy + 8); g.lineTo(sx + sw + 34, sy + 22); g.lineTo(sx + sw + 34, sy + sh - 22); g.lineTo(sx + sw - 10, sy + sh - 8); g.closePath(); g.fill();
        g.strokeStyle = '#252934'; g.lineWidth = 3; g.stroke();
    } else {
        const doorGrad = g.createLinearGradient(sx + 8, sy + 8, sx + sw - 8, sy + sh - 8);
        doorGrad.addColorStop(0, '#737b92'); doorGrad.addColorStop(1, '#414758');
        g.fillStyle = doorGrad; roundRect(g, sx + 8, sy + 8, sw - 16, sh - 16, 7); g.fill();
        g.strokeStyle = '#272b36'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#23262f'; g.fillRect(sx + 4, sy + 22, 8, 22); g.fillRect(sx + 4, sy + sh - 44, 8, 22);
        g.fillStyle = '#9aa3b8';
        [[sx + 22, sy + 22], [sx + sw - 22, sy + 22], [sx + 22, sy + sh - 22], [sx + sw - 22, sy + sh - 22]].forEach(([bx, by]) => { g.beginPath(); g.arc(bx, by, 4, 0, Math.PI * 2); g.fill(); });
        const cx = sx + 58, cy = sy + sh / 2;
        g.fillStyle = '#252934'; g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#b8c0d4'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.stroke();
        g.save(); g.translate(cx, cy); g.rotate(Math.sin(timeNow * 0.6) * 0.05);
        g.strokeStyle = '#cfd6e6'; g.lineWidth = 4;
        for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(-Math.cos(a) * 20, -Math.sin(a) * 20); g.lineTo(Math.cos(a) * 20, Math.sin(a) * 20); g.stroke(); }
        g.restore();
        const kx = sx + 92, ky = sy + 30;
        g.fillStyle = '#1c1f28'; roundRect(g, kx, ky, 44, 54, 5); g.fill();
        g.strokeStyle = '#5c6478'; g.lineWidth = 2; g.stroke();
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#646d82'; g.fillRect(kx + 6 + c * 11, ky + 8 + r * 12, 8, 8); }
        const ready = task.stage === 'safe' || task.stage === 'done';
        const blink = ready ? (0.6 + 0.4 * Math.sin(timeNow * 6)) : 0.5;
        g.fillStyle = opened ? `rgba(90,235,130,${blink})` : (ready ? `rgba(90,235,130,${blink})` : 'rgba(255,80,80,0.85)');
        g.beginPath(); g.arc(kx + 22, ky + 88, 5, 0, Math.PI * 2); g.fill();
        if (ready) {
            const sg = g.createRadialGradient(kx + 22, ky + 88, 2, kx + 22, ky + 88, 50);
            sg.addColorStop(0, 'rgba(120,255,160,0.35)'); sg.addColorStop(1, 'rgba(120,255,160,0)');
            g.fillStyle = sg; g.beginPath(); g.arc(kx + 22, ky + 88, 50, 0, Math.PI * 2); g.fill();
        }
    }
    if (highlight && !opened) {
        g.strokeStyle = `rgba(255,220,126,${0.55 + Math.sin(timeNow * 6) * 0.3})`;
        g.lineWidth = 4; roundRect(g, sx - 5, sy - 5, sw + 10, sh + 10, 13); g.stroke();
    }
}

function drawCharacterScaled(g, sprite, x, y, scale, flip) {
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(16,10,14,0.38)'; g.beginPath(); g.ellipse(0, 2, 11 * scale * 0.78, 3.5 * scale * 0.72, 0, 0, Math.PI * 2); g.fill();
    const moving = joystick.dx || joystick.dy || keys['ArrowUp'] || keys['ArrowDown'] || keys['ArrowLeft'] || keys['ArrowRight'] || keys['w'] || keys['a'] || keys['s'] || keys['d'] || keys['W'] || keys['A'] || keys['S'] || keys['D'];
    g.translate(0, Math.sin(walkPhase) * 1.6 * (moving ? 1 : 0.25));
    if (flip) g.scale(-1, 1);
    g.drawImage(sprite, -16 * scale, -42 * scale, 32 * scale, 42 * scale);
    g.restore();
}

function makeCharacterCanvas(name, frame = 0) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 42;
    const g = c.getContext('2d');
    const skin = 'rgb(246,204,176)', outline = 'rgb(65,53,66)', boot = 'rgb(71,69,84)';
    const coatDark = name === 'jack' ? 'rgb(48,91,151)' : 'rgb(174,76,124)';
    const coat = name === 'jack' ? 'rgb(66,126,195)' : 'rgb(221,112,158)';
    const coatLight = name === 'jack' ? 'rgb(104,164,219)' : 'rgb(244,159,190)';
    const scarf = name === 'jack' ? 'rgb(231,196,109)' : 'rgb(242,211,222)';
    const hat = name === 'jack' ? 'rgb(50,91,139)' : 'rgb(193,104,148)';
    const legShift = (frame % 2 === 0) ? -2 : 2, bob = (frame % 2 === 0) ? 0 : -1;
    g.fillStyle = 'rgba(66,87,108,0.3)'; g.beginPath(); g.ellipse(16, 38, 11, 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgb(61,69,91)'; g.fillRect(10, 27 + bob, 5, 8 + legShift); g.fillRect(18, 27 + bob, 5, 8 - legShift);
    g.fillStyle = boot; g.fillRect(8, 34 + bob + legShift, 8, 5); g.fillRect(17, 34 + bob - legShift, 8, 5);
    g.fillStyle = outline; g.fillRect(7, 17 + bob, 18, 13);
    g.fillStyle = coatDark; g.fillRect(8, 18 + bob, 16, 12);
    g.fillStyle = coat; g.fillRect(9, 18 + bob, 13, 10);
    g.fillStyle = coatLight; g.fillRect(10, 19 + bob, 4, 7);
    g.fillStyle = coatDark; g.fillRect(5, 20 + bob, 4, 9); g.fillRect(23, 20 + bob, 4, 9);
    g.fillStyle = coatLight; g.fillRect(5, 21 + bob, 2, 5); g.fillRect(24, 21 + bob, 2, 5);
    g.fillStyle = scarf; g.fillRect(10, 16 + bob, 12, 4); g.fillRect(19, 18 + bob, 4, 7);
    g.fillStyle = 'rgb(218,158,139)'; g.fillRect(13, 14 + bob, 7, 5);
    g.fillStyle = skin; g.fillRect(11, 5 + bob, 11, 12);
    g.fillStyle = 'rgba(255,120,150,0.45)'; g.fillRect(11, 11 + bob, 3, 2); g.fillRect(19, 11 + bob, 3, 2);
    g.fillStyle = outline; g.fillRect(13, 9 + bob, 2, 2); g.fillRect(19, 9 + bob, 2, 2);
    g.fillStyle = 'rgb(255,255,244)'; g.fillRect(13, 9 + bob, 1, 1); g.fillRect(19, 9 + bob, 1, 1);
    g.fillStyle = outline; g.fillRect(9, 2 + bob, 15, 4);
    g.fillStyle = hat; g.fillRect(10, 1 + bob, 13, 4);
    g.fillStyle = 'rgb(245,244,236)'; g.fillRect(9, 4 + bob, 15, 2);
    return c;
}

const jackSprites = [makeCharacterCanvas('jack', 0), makeCharacterCanvas('jack', 1)];
const sofaSprites = [makeCharacterCanvas('sofa', 0), makeCharacterCanvas('sofa', 1)];

let scene = 'world', currentHouse = null;
let sofaPos = { x: 150, y: 0 }, jackPos = { x: 115, y: 0 }, facing = { x: 1, y: 0 }, camera = { x: 0, y: 0 };
let activeHouse = null, userInput = '', messageText = null, messageTimer = 0;
let finalScreen = false, finalChars = 0, fadeAlpha = 0, fadeTarget = 0, safeAnim = null;
let fireworks = [], snowflakes = [], snowCaught = 0, snowSpawn = 0;
let puzzleTiles = [], puzzleSelected = null, puzzleMoves = 0;
let roomSofa = { x: 430, y: 515 }, roomJack = { x: 360, y: 525 };
let minigameActive = null, lastTime = performance.now(), walkPhase = 0;
let footprints = [], footTimer = 0, footSide = 1, hearts = [], heartTimer = 0;
let snowPuffs = [], smokePuffs = [], giftSparkles = [], roomHearts = [];
let screenShake = 0, safeShake = 0, roomNearPrompt = null;
let showTitle = true, resetHolding = false, resetHoldStart = 0, resetHint = '';

const FINAL_MSG = 'Софа, с Новым Годом! Ты — моё самое большое счастье. Ты собрала все подарки: стилус, чехол и клавиатура для твоего нового iPad. Я люблю тебя. — Ваня';
const SAVE_KEY = 'sofa_new_year_save_v1';

function saveProgress() {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
            isMuted,
            tasks: houses.map(h => ({ stage: h.task.stage, code: h.task.code, done: h.task.done, gift: h.task.gift })),
            sofaPos: { x: sofaPos.x, y: sofaPos.y },
            facing: { x: facing.x, y: facing.y }
        }));
    } catch (e) {}
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data) return false;
        if (typeof data.isMuted === 'boolean') { isMuted = data.isMuted; if (bgMusic) bgMusic.muted = isMuted; }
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
        if (data.sofaPos) { sofaPos.x = data.sofaPos.x; sofaPos.y = data.sofaPos.y; jackPos.x = sofaPos.x - 35; jackPos.y = sofaPos.y + 12; }
        if (data.facing) { facing.x = data.facing.x; facing.y = data.facing.y; }
        return true;
    } catch (e) { return false; }
}

function buildVignette() {
    vignetteCanvas = document.createElement('canvas');
    vignetteCanvas.width = LOGIC_W; vignetteCanvas.height = LOGIC_H;
    const g = vignetteCanvas.getContext('2d');
    const grad = g.createRadialGradient(LOGIC_W / 2, LOGIC_H / 2, LOGIC_H * 0.36, LOGIC_W / 2, LOGIC_H / 2, LOGIC_W * 0.68);
    grad.addColorStop(0, 'rgba(10,15,35,0)'); grad.addColorStop(1, 'rgba(10,15,35,0.42)');
    g.fillStyle = grad; g.fillRect(0, 0, LOGIC_W, LOGIC_H);
}

window.addEventListener('beforeunload', saveProgress);
document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (paused) saveProgress();
    else lastTime = performance.now();
});

function resetWorldSnow() {
    snowflakes = [];
    for (let i = 0; i < 120; i++) {
        snowflakes.push({ x: Math.random() * LOGIC_W, y: Math.random() * LOGIC_H, speed: 30 + Math.random() * 50, drift: 10 + Math.random() * 20, size: 1 + Math.floor(Math.random() * 3), phase: Math.random() * Math.PI * 2 });
    }
}

function initGame() {
    initAudio();
    if (bgMusic) { bgMusic.src = encodeURI('ikson-merry.mp3'); bgMusic.volume = 0.8; bgMusic.load(); }
    buildWorld();
    buildVignette();
    sofaPos.y = roadY(150); jackPos.y = sofaPos.y + 12;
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
        if (e.key === '1') handleAnswer(0); else if (e.key === '2') handleAnswer(1); else if (e.key === '3') handleAnswer(2);
    } else if (activeHouse && activeHouse.task.stage === 'safe') {
        if (/^[0-9]$/.test(e.key) && userInput.length < 4) { userInput += e.key; sounds.click(); }
        else if (e.key === 'Backspace') { userInput = userInput.slice(0, -1); sounds.click(); }
    }
});
window.addEventListener('keyup', e => keys[e.key] = false);

function toLogic(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left - offsetX) / scaleX, y: (clientY - rect.top - offsetY) / scaleY };
}
function isInsideBtn(x, y, b) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }

function getSafePadLayout() {
    const panelW = 700, panelH = 520, px = (LOGIC_W - panelW) / 2, py = (LOGIC_H - panelH) / 2;
    const keysList = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    const cols = 3, btnW = 96, btnH = 46, gap = 12, totalW = cols * btnW + (cols - 1) * gap;
    const startX = px + (panelW - totalW) / 2, startY = py + 265;
    return keysList.map((label, idx) => ({ label, x: startX + (idx % cols) * (btnW + gap), y: startY + Math.floor(idx / cols) * (btnH + gap), w: btnW, h: btnH }));
}

function submitSafeCode() {
    if (!activeHouse) return;
    const task = activeHouse.task;
    if (userInput === task.code) {
        task.done = true; task.stage = 'done'; sounds.chime(); vibrate(45);
        if (task.gift) {
            safeAnim = { name: task.gift.name, file: task.gift.file, t: 0 };
            giftSparkles = [];
            for (let i = 0; i < 34; i++) {
                giftSparkles.push({ ang: Math.random() * Math.PI * 2, rad: 30 + Math.random() * 160, speed: 0.5 + Math.random() * 1.5, size: 2 + Math.random() * 3, color: ['#ffdc7e', '#ff8fb1', '#8fe3ff', '#ffffff'][i % 4], life: 1 + Math.random() });
            }
        }
        activeHouse = null; userInput = ''; resetWorldSnow(); saveProgress();
    } else {
        messageText = 'Неверный код, попробуй ещё раз.'; messageTimer = 2.2;
        safeShake = 0.35; screenShake = 0.2; sounds.error(); vibrate(60); userInput = '';
    }
}

function handleSafeClick(mx, my) {
    if (!activeHouse || activeHouse.task.stage !== 'safe') return;
    for (const b of getSafePadLayout()) {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
            sounds.click(); vibrate(10);
            if (b.label === 'C') userInput = '';
            else if (b.label === 'OK') submitSafeCode();
            else if (/^[0-9]$/.test(b.label) && userInput.length < 4) userInput += b.label;
            return;
        }
    }
}

function toggleMute() {
    isMuted = !isMuted;
    if (bgMusic) bgMusic.muted = isMuted;
    if (!isMuted) startMusic();
    sounds.click(); vibrate(12); saveProgress();
}

function resetJoystick() {
    joystick.active = false; joystick.touchId = null;
    joystick.baseX = 120; joystick.baseY = LOGIC_H - 130;
    joystick.knobX = joystick.baseX; joystick.knobY = joystick.baseY;
    joystick.dx = 0; joystick.dy = 0;
}

function startResetHold() {
    if (!showTitle) return;
    resetHolding = true; resetHoldStart = performance.now(); resetHint = '';
}

function endResetHold() {
    if (!resetHolding) return;
    resetHolding = false;
    const held = performance.now() - resetHoldStart;
    if (held >= 900) {
        try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
        vibrate(80);
        location.reload();
    } else if (held > 120) {
        resetHint = 'Удерживай кнопку 1 сек для сброса';
    }
}

window.addEventListener('mouseup', endResetHold);
window.addEventListener('touchend', endResetHold, { passive: true });
window.addEventListener('touchcancel', endResetHold, { passive: true });

canvas.addEventListener('touchstart', e => {
    e.preventDefault(); startMusic();
    for (const touch of e.changedTouches) {
        const { x, y } = toLogic(touch.clientX, touch.clientY);
        if (showTitle) {
            if (isInsideBtn(x, y, resetBtn)) { startResetHold(); continue; }
            showTitle = false; vibrate(20); continue;
        }
        if (isInsideBtn(x, y, muteBtn)) { toggleMute(); continue; }
        if ((activeHouse || minigameActive || safeAnim) && isInsideBtn(x, y, closeBtn)) { handleEscape(); continue; }
        if (safeAnim) { if (safeAnim.t >= 0.8) safeAnim = null; continue; }
        if (finalScreen) { if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length; else location.reload(); continue; }
        if (minigameActive) { handleMinigameClick(x, y); continue; }
        if (activeHouse) {
            if (activeHouse.task.stage === 'question') handleQuestionClick(x, y);
            else if (activeHouse.task.stage === 'safe') handleSafeClick(x, y);
            continue;
        }
        if (Math.hypot(x - enterBtn.x, y - enterBtn.y) < enterBtn.r) { handleEnter(); continue; }
        if ((scene === 'world' || scene === 'house') && x < LOGIC_W * 0.58 && y > 220) {
            joystick.baseX = x; joystick.baseY = y;
            joystick.knobX = x; joystick.knobY = y;
            joystick.active = true; joystick.touchId = touch.identifier;
            joystick.dx = 0; joystick.dy = 0;
            vibrate(8);
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) {
            const { x, y } = toLogic(touch.clientX, touch.clientY);
            let dx = x - joystick.baseX, dy = y - joystick.baseY;
            const dist = Math.hypot(dx, dy), maxDist = joystick.baseR;
            if (dist > maxDist) { dx = dx / dist * maxDist; dy = dy / dist * maxDist; }
            joystick.knobX = joystick.baseX + dx; joystick.knobY = joystick.baseY + dy;
            joystick.dx = dx / maxDist; joystick.dy = dy / maxDist;
        }
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    e.preventDefault(); startMusic();
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) resetJoystick();
    }
}, { passive: false });

canvas.addEventListener('touchcancel', e => {
    for (const touch of e.changedTouches) {
        if (joystick.active && touch.identifier === joystick.touchId) resetJoystick();
    }
});

canvas.addEventListener('mousedown', e => {
    if (!showTitle) return;
    const { x, y } = toLogic(e.clientX, e.clientY);
    if (isInsideBtn(x, y, resetBtn)) startResetHold();
});

canvas.addEventListener('click', e => {
    startMusic();
    const { x, y } = toLogic(e.clientX, e.clientY);
    if (showTitle) {
        if (isInsideBtn(x, y, resetBtn)) { if (!resetHolding) startResetHold(); endResetHold(); return; }
        showTitle = false; vibrate(20); return;
    }
    if (isInsideBtn(x, y, muteBtn)) { toggleMute(); return; }
    if ((activeHouse || minigameActive || safeAnim) && isInsideBtn(x, y, closeBtn)) { handleEscape(); return; }
    if (safeAnim) { if (safeAnim.t >= 0.8) safeAnim = null; return; }
    if (finalScreen) { if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length; else location.reload(); return; }
    if (minigameActive) handleMinigameClick(x, y);
    else if (activeHouse) {
        if (activeHouse.task.stage === 'question') handleQuestionClick(x, y);
        else if (activeHouse.task.stage === 'safe') handleSafeClick(x, y);
    } else if (Math.hypot(x - enterBtn.x, y - enterBtn.y) < enterBtn.r) handleEnter();
});

function handleQuestionClick(mx, my) {
    const task = activeHouse.task, panelW = 700, panelH = 520;
    const px = (LOGIC_W - panelW) / 2, py = (LOGIC_H - panelH) / 2;
    for (let i = 0; i < task.options.length; i++) {
        const y = py + 170 + i * 70;
        if (mx >= px + 100 && mx <= px + 600 && my >= y && my <= y + 54) { handleAnswer(i); return; }
    }
}

function handleAnswer(index) {
    if (!activeHouse) return;
    const task = activeHouse.task;
    if (index === task.correct) {
        sounds.chime(); vibrate(25); activeHouse = null; userInput = ''; task.stage = 'safe';
        messageText = `Верно! Код от сейфа: ${task.code}`; messageTimer = 5; saveProgress();
    } else {
        sounds.error(); vibrate(50); screenShake = 0.18;
        messageText = 'Неверно, попробуй ещё раз.'; messageTimer = 2;
    }
}

function handleMinigameClick(mx, my) {
    if (minigameActive === 'snow') {
        for (let i = snowflakes.length - 1; i >= 0; i--) {
            const f = snowflakes[i];
            if (Math.hypot(mx - f.x, my - f.y) < f.size + 14) {
                snowflakes.splice(i, 1); snowCaught++; sounds.chime(); vibrate(12);
                if (snowCaught >= 10) {
                    minigameActive = null; vibrate(35);
                    if (currentHouse) { currentHouse.task.done = true; currentHouse.task.stage = 'done'; messageText = 'Снежинки пойманы! Домик пройден!'; messageTimer = 3; }
                    resetWorldSnow(); saveProgress();
                }
                break;
            }
        }
    } else if (minigameActive === 'puzzle') {
        const cell = 90, startX = (LOGIC_W - 4 * cell) / 2, startY = (LOGIC_H - 4 * cell) / 2 - 20;
        const gx = Math.floor((mx - startX) / cell), gy = Math.floor((my - startY) / cell);
        if (gx >= 0 && gx < 4 && gy >= 0 && gy < 4) {
            const idx = gy * 4 + gx;
            if (puzzleSelected === null) { puzzleSelected = idx; sounds.click(); vibrate(10); }
            else if (puzzleSelected === idx) { puzzleSelected = null; sounds.click(); }
            else {
                [puzzleTiles[puzzleSelected], puzzleTiles[idx]] = [puzzleTiles[idx], puzzleTiles[puzzleSelected]];
                puzzleSelected = null; puzzleMoves++; sounds.click(); vibrate(10);
                if (puzzleTiles.every((v, i) => v === i)) {
                    sounds.chime(); vibrate(35); minigameActive = null;
                    if (currentHouse) { currentHouse.task.done = true; currentHouse.task.stage = 'done'; messageText = 'Пазл собран! Домик пройден!'; messageTimer = 3; }
                    resetWorldSnow(); saveProgress();
                }
            }
        }
    }
}

function handleEscape() {
    if (safeAnim) safeAnim = null;
    else if (activeHouse) { activeHouse = null; userInput = ''; }
    else if (minigameActive) { minigameActive = null; puzzleSelected = null; resetWorldSnow(); }
}

function handleEnter() {
    startMusic();
    if (showTitle) { showTitle = false; vibrate(20); return; }
    if (safeAnim) { if (safeAnim.t >= 0.6) safeAnim = null; return; }
    if (finalScreen) { if (finalChars < FINAL_MSG.length) finalChars = FINAL_MSG.length; else location.reload(); return; }
    if (minigameActive) return;
    if (activeHouse && activeHouse.task.stage === 'safe') { submitSafeCode(); return; }

    if (scene === 'world') {
        let nearest = null, nearestDist = 9999;
        for (const h of houses) {
            if (h.task.done) continue;
            const d = Math.hypot(sofaPos.x - h.x, sofaPos.y - h.y);
            if (d < 125 && d < nearestDist) { nearest = h; nearestDist = d; }
        }
        if (nearest) {
            currentHouse = nearest; scene = 'house'; fadeAlpha = 255; fadeTarget = 0;
            roomSofa = { x: 430, y: 515 }; roomJack = { x: 360, y: 525 }; facing = { x: 1, y: 0 };
            vibrate(15); saveProgress();
        }
    } else if (scene === 'house') {
        const task = currentHouse.task;
        const dxTable = Math.hypot(roomSofa.x - TABLE_INTERACT.x, roomSofa.y - TABLE_INTERACT.y);
        const dxSafe = Math.hypot(roomSofa.x - SAFE_INTERACT.x, roomSofa.y - SAFE_INTERACT.y);
        const dxDoor = Math.hypot(roomSofa.x - DOOR_INTERACT.x, roomSofa.y - DOOR_INTERACT.y);

        if (dxTable < TABLE_INTERACT.r) {
            if (task.stage === 'question') { activeHouse = currentHouse; userInput = ''; }
            else if (task.stage === 'minigame_snow') { minigameActive = 'snow'; snowCaught = 0; snowflakes = []; snowSpawn = 0; }
            else if (task.stage === 'minigame_puzzle') {
                minigameActive = 'puzzle'; puzzleTiles = Array.from({ length: 16 }, (_, i) => i);
                for (let i = puzzleTiles.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [puzzleTiles[i], puzzleTiles[j]] = [puzzleTiles[j], puzzleTiles[i]]; }
                puzzleSelected = null; puzzleMoves = 0;
            } else if (task.stage === 'safe') { messageText = 'Сначала открой сейф и забери подарок!'; messageTimer = 2.2; }
            else { messageText = 'Ты уже прошла этот домик!'; messageTimer = 2; }
        } else if (dxSafe < SAFE_INTERACT.r) {
            if (task.stage === 'safe') { activeHouse = currentHouse; userInput = ''; }
            else if (task.stage === 'question') { messageText = 'Сначала ответь на вопрос у стола!'; messageTimer = 2; }
            else if (task.stage === 'minigame_snow' || task.stage === 'minigame_puzzle') { messageText = 'Сначала пройди мини-игру у стола!'; messageTimer = 2; }
            else { messageText = 'Сейф уже открыт, подарок получен!'; messageTimer = 2; }
        } else if (dxDoor < DOOR_INTERACT.r) {
            scene = 'world'; currentHouse = null; fadeAlpha = 255; fadeTarget = 0; resetWorldSnow(); saveProgress();
        }
    }
}

function update(dt) {
    if (messageTimer > 0) messageTimer -= dt;
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt);
    if (safeShake > 0) safeShake = Math.max(0, safeShake - dt);
    if (fadeAlpha !== fadeTarget) {
        if (fadeAlpha < fadeTarget) fadeAlpha = Math.min(fadeTarget, fadeAlpha + 600 * dt);
        else fadeAlpha = Math.max(fadeTarget, fadeAlpha - 600 * dt);
    }
    if (safeAnim) {
        safeAnim.t += dt;
        for (const s of giftSparkles) { s.ang += dt * s.speed; s.rad += dt * 22; s.life -= dt * 0.6; }
        giftSparkles = giftSparkles.filter(s => s.life > 0);
    }
    if (finalScreen) finalChars = Math.min(FINAL_MSG.length, finalChars + dt * 34);

    const canMove = !showTitle && !activeHouse && !safeAnim && !finalScreen && !minigameActive && fadeAlpha < 20;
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
                const len = Math.hypot(dx, dy); dx /= len; dy /= len;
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
                const len = Math.hypot(dx, dy); dx /= len; dy /= len;
                facing = { x: dx, y: dy };
                roomSofa.x = Math.max(95, Math.min(ROOM_W - 35, roomSofa.x + dx * 175 * dt));
                roomSofa.y = Math.max(420, Math.min(ROOM_H - 30, roomSofa.y + dy * 175 * dt));
                walkPhase += dt * 9;
            }
            const tx = roomSofa.x - facing.x * 44, ty = roomSofa.y - facing.y * 24 + 6;
            roomJack.x += (tx - roomJack.x) * Math.min(1, dt * 5);
            roomJack.y += (ty - roomJack.y) * Math.min(1, dt * 5);
        }
    }

    roomNearPrompt = null;
    if (scene === 'house' && currentHouse && canMove) {
        const task = currentHouse.task;
        const dxTable = Math.hypot(roomSofa.x - TABLE_INTERACT.x, roomSofa.y - TABLE_INTERACT.y);
        const dxSafe = Math.hypot(roomSofa.x - SAFE_INTERACT.x, roomSofa.y - SAFE_INTERACT.y);
        const dxDoor = Math.hypot(roomSofa.x - DOOR_INTERACT.x, roomSofa.y - DOOR_INTERACT.y);
        if (dxTable < TABLE_INTERACT.r) {
            if (task.stage === 'question') roomNearPrompt = 'Enter: Ответить на вопрос';
            else if (task.stage === 'minigame_snow') roomNearPrompt = 'Enter: Поймать снежинки';
            else if (task.stage === 'minigame_puzzle') roomNearPrompt = 'Enter: Собрать пазл';
        } else if (dxSafe < SAFE_INTERACT.r) {
            if (task.stage === 'safe') roomNearPrompt = 'Enter: Открыть сейф';
        } else if (dxDoor < DOOR_INTERACT.r) {
            roomNearPrompt = 'Enter: Выйти на улицу';
        }
    }

    if (scene === 'world' && canMove && isMoving) {
        footTimer -= dt;
        if (footTimer <= 0) {
            footTimer = 0.22;
            const px = -facing.y * 7 * footSide, py = facing.x * 7 * footSide;
            footprints.push({ x: sofaPos.x - facing.x * 8 + px, y: sofaPos.y - facing.y * 8 + py, ang: Math.atan2(facing.y, facing.x), life: 1 });
            footSide *= -1;
            if (footprints.length > 120) footprints.shift();
            snowPuffs.push({ x: sofaPos.x + px, y: sofaPos.y + py + 4, vx: -facing.x * 14 + (Math.random() - 0.5) * 18, vy: -facing.y * 14 - 8, r: 4 + Math.random() * 3, life: 1 });
            playSnowStep();
        }
    }
    for (let i = footprints.length - 1; i >= 0; i--) { footprints[i].life -= dt * 0.035; if (footprints[i].life <= 0) footprints.splice(i, 1); }
    for (let i = snowPuffs.length - 1; i >= 0; i--) {
        const p = snowPuffs[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 10; p.life -= dt * 1.4;
        if (p.life <= 0) snowPuffs.splice(i, 1);
    }
    if (scene === 'world' && Math.random() < dt * 5) {
        const h = houses[Math.floor(Math.random() * houses.length)];
        smokePuffs.push({ x: h.x + 30 + (Math.random() - 0.5) * 4, y: h.y - 105, vx: 6 + Math.random() * 10, vy: -16 - Math.random() * 12, r: 5 + Math.random() * 4, life: 1 });
        if (smokePuffs.length > 70) smokePuffs.shift();
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 8; p.life -= dt * 0.42;
        if (p.life <= 0) smokePuffs.splice(i, 1);
    }
    if (scene === 'world' && !finalScreen && !activeHouse && !minigameActive && !showTitle) {
        heartTimer -= dt;
        if (heartTimer <= 0) {
            heartTimer = 0.75;
            hearts.push({ x: (sofaPos.x + jackPos.x) / 2 + (Math.random() - 0.5) * 16, y: (sofaPos.y + jackPos.y) / 2 - 32, vx: (Math.random() - 0.5) * 10, vy: -18 - Math.random() * 12, life: 1, size: 6 + Math.random() * 4 });
        }
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
        const h = hearts[i]; h.x += h.vx * dt; h.y += h.vy * dt; h.life -= dt * 0.7;
        if (h.life <= 0) hearts.splice(i, 1);
    }
    if (scene === 'house' && canMove && Math.random() < dt * 1.2) {
        roomHearts.push({ x: (roomSofa.x + roomJack.x) / 2 + (Math.random() - 0.5) * 60, y: (roomSofa.y + roomJack.y) / 2 - 110, vy: -26 - Math.random() * 14, life: 1, size: 8 + Math.random() * 4 });
    }
    for (let i = roomHearts.length - 1; i >= 0; i--) {
        const h = roomHearts[i]; h.y += h.vy * dt; h.life -= dt * 0.75;
        if (h.life <= 0) roomHearts.splice(i, 1);
    }

    if (minigameActive === 'snow') {
        for (const f of snowflakes) {
            f.y += f.speed * dt; f.x += Math.sin(performance.now() / 1000 * 2 + f.phase) * f.drift * dt;
            if (f.y > LOGIC_H + 20) { f.y = -20; f.x = 50 + Math.random() * (LOGIC_W - 100); }
        }
        snowSpawn -= dt;
        if (snowSpawn <= 0 && snowflakes.length < 15) {
            snowSpawn = 0.28 + Math.random() * 0.4;
            snowflakes.push({ x: 50 + Math.random() * (LOGIC_W - 100), y: -20, speed: 50 + Math.random() * 50, drift: 25 + Math.random() * 35, size: 9 + Math.floor(Math.random() * 8), phase: Math.random() * Math.PI * 2 });
        }
    } else {
        for (const f of snowflakes) {
            f.y += f.speed * dt; f.x += Math.sin(performance.now() / 1000 * 2 + f.phase) * f.drift * dt;
            if (f.y > LOGIC_H + 10) { f.y = -10; f.x = Math.random() * LOGIC_W; }
            f.x = ((f.x % LOGIC_W) + LOGIC_W) % LOGIC_W;
        }
    }

    const doneCount = houses.filter(h => h.task.done).length;
    if (doneCount === houses.length && !activeHouse && !safeAnim && !minigameActive && !finalScreen && fadeAlpha < 20 && !showTitle) {
        finalScreen = true; finalChars = 0; sounds.fanfare(); vibrate(70);
        for (let i = 0; i < 60; i++) {
            fireworks.push({
                x: LOGIC_W * 0.15 + Math.random() * LOGIC_W * 0.7, y: 90 + Math.random() * 320,
                vx: -55 + Math.random() * 110, vy: -110 + Math.random() * 90,
                color: ['#ff6464', '#64ff64', '#6464ff', '#ffff64', '#ff64ff', '#ffb84d'][Math.floor(Math.random() * 6)],
                life: 0.5 + Math.random()
            });
        }
    }
    for (let i = fireworks.length - 1; i >= 0; i--) {
        const fw = fireworks[i]; fw.x += fw.vx * dt; fw.y += fw.vy * dt; fw.vy += 200 * dt; fw.life -= dt;
        if (fw.life <= 0) fireworks.splice(i, 1);
    }
}

function drawCloseBtn() {
    ctx.fillStyle = 'rgba(35,49,77,0.92)'; roundRect(ctx, closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, 10); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.font = 'bold 18px Courier New'; ctx.textAlign = 'center';
    ctx.fillText('Назад', closeBtn.x + closeBtn.w / 2, closeBtn.y + 27); ctx.textAlign = 'left';
}

function drawMuteBtn() {
    ctx.fillStyle = 'rgba(35,49,77,0.92)'; roundRect(ctx, muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h, 10); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    const cx = muteBtn.x + muteBtn.w / 2, cy = muteBtn.y + muteBtn.h / 2;
    ctx.fillStyle = GOLD; ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 5); ctx.lineTo(cx - 8, cy - 5); ctx.lineTo(cx - 2, cy - 11);
    ctx.lineTo(cx - 2, cy + 11); ctx.lineTo(cx - 8, cy + 5); ctx.lineTo(cx - 14, cy + 5); ctx.closePath(); ctx.fill();
    if (isMuted) {
        ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(cx + 2, cy - 7); ctx.lineTo(cx + 14, cy + 7); ctx.moveTo(cx + 14, cy - 7); ctx.lineTo(cx + 2, cy + 7); ctx.stroke();
    } else {
        ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx + 2, cy, 6, -Math.PI / 3, Math.PI / 3); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + 2, cy, 11, -Math.PI / 3, Math.PI / 3); ctx.stroke();
    }
}

function drawTitleScreen(timeNow) {
    ctx.fillStyle = 'rgba(12,18,36,0.92)'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
    ctx.fillStyle = '#f8fafd'; roundRect(ctx, 160, 90, 640, 460, 24); ctx.fill();
    ctx.strokeStyle = '#d7e3ee'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#4d5b8f'; ctx.font = 'bold 42px Courier New'; ctx.textAlign = 'center';
    ctx.fillText('Для Софы ❄️', LOGIC_W / 2, 185);
    ctx.fillStyle = INK; ctx.font = 'bold 22px Courier New';
    ctx.fillText('Новогоднее приключение', LOGIC_W / 2, 235);

    // Кнопка Играть
    ctx.fillStyle = '#e1edf6'; roundRect(ctx, LOGIC_W / 2 - 150, 290, 300, 64, 16); ctx.fill();
    ctx.strokeStyle = '#7e77ab'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = INK; ctx.font = 'bold 24px Courier New';
    ctx.fillText('Нажми, чтобы начать', LOGIC_W / 2, 330);

    // Кнопка сброса (долгий тап)
    ctx.fillStyle = '#f3d1d1'; roundRect(ctx, resetBtn.x, resetBtn.y, resetBtn.w, resetBtn.h, 10); ctx.fill();
    ctx.strokeStyle = '#c76b6b'; ctx.lineWidth = 2; ctx.stroke();
    if (resetHolding) {
        const p = Math.min(1, (performance.now() - resetHoldStart) / 900);
        ctx.fillStyle = 'rgba(199,107,107,0.45)';
        roundRect(ctx, resetBtn.x, resetBtn.y, resetBtn.w * p, resetBtn.h, 10); ctx.fill();
    }
    ctx.fillStyle = '#7a2e2e'; ctx.font = 'bold 16px Courier New';
    ctx.fillText('Сбросить прогресс (удерживай)', resetBtn.x + resetBtn.w / 2, resetBtn.y + 26);

    if (resetHint) {
        ctx.fillStyle = PURPLE; ctx.font = '16px Courier New';
        ctx.fillText(resetHint, LOGIC_W / 2, 505);
    } else {
        ctx.fillStyle = PURPLE; ctx.font = '15px Courier New';
        ctx.fillText('С Новым Годом, любимая!', LOGIC_W / 2, 505);
    }
    ctx.textAlign = 'left';
}

function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a0014'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    const shakeX = screenShake > 0 ? (Math.random() - 0.5) * 14 * screenShake : 0;
    const shakeY = screenShake > 0 ? (Math.random() - 0.5) * 14 * screenShake : 0;

    ctx.save();
    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scaleX, scaleY);
    ctx.beginPath(); ctx.rect(0, 0, LOGIC_W, LOGIC_H); ctx.clip();

    const timeNow = performance.now() / 1000;

    if (scene === 'world') {
        const camX = Math.max(0, Math.min(WORLD_W - LOGIC_W, sofaPos.x - LOGIC_W / 2));
        const camY = Math.max(0, Math.min(WORLD_H - LOGIC_H, sofaPos.y - LOGIC_H / 2));
        camera.x += (camX - camera.x) * 0.1; camera.y += (camY - camera.y) * 0.1;
        ctx.drawImage(groundCanvas, camera.x, camera.y, LOGIC_W, LOGIC_H, 0, 0, LOGIC_W, LOGIC_H);

        for (const fp of footprints) {
            const sx = fp.x - camera.x, sy = fp.y - camera.y;
            if (sx > -30 && sx < LOGIC_W + 30 && sy > -30 && sy < LOGIC_H + 30) {
                ctx.save(); ctx.translate(sx, sy); ctx.rotate(fp.ang);
                ctx.fillStyle = `rgba(150,182,206,${fp.life * 0.65})`;
                ctx.beginPath(); ctx.ellipse(0, 0, 4, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
        }
        for (const lamp of roadLamps) {
            const sx = lamp.x - camera.x, sy = lamp.y - camera.y;
            if (sx > -160 && sx < LOGIC_W + 160 && sy > -160 && sy < LOGIC_H + 160) {
                const glow = ctx.createRadialGradient(sx, sy - 26, 4, sx, sy - 26, 135);
                glow.addColorStop(0, 'rgba(255,214,120,0.34)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
                ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy - 26, 135, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgb(64,52,54)'; ctx.fillRect(sx - 3, sy - 22, 6, 44);
                ctx.fillStyle = 'rgb(255,224,130)'; ctx.beginPath(); ctx.arc(sx, sy - 28, 8, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgba(246,252,255,0.9)'; ctx.beginPath(); ctx.ellipse(sx, sy - 35, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
            }
        }
        for (const p of smokePuffs) { ctx.fillStyle = `rgba(232,238,246,${p.life * 0.45})`; ctx.beginPath(); ctx.arc(p.x - camera.x, p.y - camera.y, p.r, 0, Math.PI * 2); ctx.fill(); }
        for (const h of houses) {
            const sx = h.x - camera.x, sy = h.y - camera.y;
            if (sx > -130 && sx < LOGIC_W + 130 && sy > -130 && sy < LOGIC_H + 130) {
                ctx.drawImage(h.sprite, sx - h.sprite.width / 2, sy - h.sprite.height);
                if (!h.task.done) {
                    const bob = Math.sin(timeNow * 3 + h.x * 0.01) * 3;
                    ctx.fillStyle = 'rgba(255,220,126,0.92)'; ctx.beginPath(); ctx.arc(sx, sy - 118 + bob, 6, 0, Math.PI * 2); ctx.fill();
                } else {
                    ctx.fillStyle = 'rgba(110,220,140,0.9)'; ctx.beginPath(); ctx.arc(sx, sy - 116, 7, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#183324'; ctx.font = 'bold 11px Courier New'; ctx.textAlign = 'center'; ctx.fillText('✓', sx, sy - 112); ctx.textAlign = 'left';
                }
            }
        }
        for (const obj of objects) {
            const sx = obj.x - camera.x, sy = obj.y - camera.y;
            if (sx > -60 && sx < LOGIC_W + 60 && sy > -80 && sy < LOGIC_H + 80) ctx.drawImage(obj.sprite, sx - obj.sprite.width / 2, sy - obj.sprite.height);
        }

        const frame = Math.floor(walkPhase) % 2;
        drawCharacterScaled(ctx, jackSprites[frame], jackPos.x - camera.x, jackPos.y - camera.y, 1.12, facing.x < -0.1);
        drawCharacterScaled(ctx, sofaSprites[frame], sofaPos.x - camera.x, sofaPos.y - camera.y, 1.12, facing.x < -0.1);
        for (const p of snowPuffs) { ctx.fillStyle = `rgba(246,252,255,${p.life * 0.6})`; ctx.beginPath(); ctx.arc(p.x - camera.x, p.y - camera.y, p.r, 0, Math.PI * 2); ctx.fill(); }

        let nearestHouse = null, nearestDist = Infinity;
        for (const h of houses) {
            if (h.task.done) continue;
            const d = Math.hypot(sofaPos.x - h.x, sofaPos.y - h.y);
            if (d < nearestDist) { nearestDist = d; nearestHouse = h; }
        }
        if (nearestHouse && nearestDist > 150 && !finalScreen && !activeHouse && !minigameActive) {
            const dx = nearestHouse.x - sofaPos.x, dy = nearestHouse.y - sofaPos.y;
            const ang = Math.atan2(dy, dx), bob = Math.sin(performance.now() / 180) * 4;
            const sx = sofaPos.x - camera.x + Math.cos(ang) * (56 + bob), sy = sofaPos.y - camera.y + Math.sin(ang) * (56 + bob) - 12;
            ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
            ctx.fillStyle = GOLD; ctx.strokeStyle = 'rgba(35,49,77,0.9)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.restore();
            ctx.fillStyle = 'rgba(35,49,77,0.88)'; roundRect(ctx, sx - 26, sy - 32, 52, 18, 6); ctx.fill();
            ctx.fillStyle = GOLD; ctx.font = 'bold 11px Courier New'; ctx.textAlign = 'center';
            ctx.fillText(`${Math.max(1, Math.round(nearestDist / 12))} м`, sx, sy - 19); ctx.textAlign = 'left';
        }

        for (const h of hearts) {
            ctx.save(); ctx.translate(h.x - camera.x, h.y - camera.y);
            ctx.globalAlpha = Math.max(0, Math.min(1, h.life)); ctx.fillStyle = '#f4729e';
            const s = h.size;
            ctx.beginPath(); ctx.moveTo(0, s * 0.3);
            ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.6, -s * 1.1, 0, -s * 0.5);
            ctx.bezierCurveTo(s * 0.6, -s * 1.1, s, -s * 0.4, 0, s * 0.3); ctx.fill(); ctx.restore();
        }
        for (const f of snowflakes) { ctx.fillStyle = '#f7fbff'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.fill(); }

        const doneCount = houses.filter(h => h.task.done).length;
        ctx.fillStyle = 'rgba(35,49,77,0.9)'; roundRect(ctx, 14, 14, 290, 62, 10); ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,126,0.4)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = SNOW; ctx.font = 'bold 16px Courier New'; ctx.fillText(`Домики: ${doneCount} / ${houses.length}`, 26, 38);
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(ctx, 24, 48, 190, 12, 6); ctx.fill();
        if (doneCount > 0) { ctx.fillStyle = GOLD; roundRect(ctx, 24, 48, Math.max(12, 190 * (doneCount / houses.length)), 12, 6); ctx.fill(); }
        for (let i = 0; i < houses.length; i++) {
            ctx.fillStyle = i < doneCount ? '#7be38f' : 'rgba(255,220,126,0.45)';
            ctx.beginPath(); ctx.arc(232 + i * 13, 54, 4, 0, Math.PI * 2); ctx.fill();
        }
    } else {
        const roomScale = Math.min(LOGIC_W / ROOM_W, LOGIC_H / ROOM_H);
        const offX = (LOGIC_W - ROOM_W * roomScale) / 2, offY = (LOGIC_H - ROOM_H * roomScale) / 2;
        ctx.save(); ctx.translate(offX, offY); ctx.scale(roomScale, roomScale);
        drawRoomBackground(ctx, currentHouse.task, timeNow);
        const task = currentHouse.task;
        const nearTable = !!roomNearPrompt && roomSofa.y >= 420 && Math.hypot(roomSofa.x - TABLE_INTERACT.x, roomSofa.y - TABLE_INTERACT.y) < TABLE_INTERACT.r && (task.stage === 'question' || task.stage === 'minigame_snow' || task.stage === 'minigame_puzzle');
        const nearSafe = !!roomNearPrompt && roomSofa.y >= 420 && Math.hypot(roomSofa.x - SAFE_INTERACT.x, roomSofa.y - SAFE_INTERACT.y) < SAFE_INTERACT.r && task.stage === 'safe';
        const nearDoor = !!roomNearPrompt && roomSofa.y >= 420 && Math.hypot(roomSofa.x - DOOR_INTERACT.x, roomSofa.y - DOOR_INTERACT.y) < DOOR_INTERACT.r;
        if (nearDoor) {
            ctx.strokeStyle = `rgba(255,220,126,${0.55 + Math.sin(timeNow * 6) * 0.3})`;
            ctx.lineWidth = 4; roundRect(ctx, 18, 254, 110, 210, 10); ctx.stroke();
        }
        drawTable(ctx, timeNow, nearTable);
        drawSafeObject(ctx, currentHouse.task, timeNow, nearSafe);

        const frame = Math.floor(walkPhase) % 2;
        drawCharacterScaled(ctx, jackSprites[frame], roomJack.x, roomJack.y, ROOM_CHAR_SCALE, facing.x < -0.1);
        drawCharacterScaled(ctx, sofaSprites[frame], roomSofa.x, roomSofa.y, ROOM_CHAR_SCALE, facing.x < -0.1);

        for (const h of roomHearts) {
            ctx.save(); ctx.translate(h.x, h.y); ctx.globalAlpha = Math.max(0, Math.min(1, h.life));
            ctx.fillStyle = '#f4729e'; const s = h.size;
            ctx.beginPath(); ctx.moveTo(0, s * 0.3);
            ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.6, -s * 1.1, 0, -s * 0.5);
            ctx.bezierCurveTo(s * 0.6, -s * 1.1, s, -s * 0.4, 0, s * 0.3); ctx.fill(); ctx.restore();
        }
        ctx.restore();
    }

    if (vignetteCanvas) ctx.drawImage(vignetteCanvas, 0, 0);

    if (activeHouse) {
        const task = activeHouse.task;
        ctx.fillStyle = 'rgba(18,28,51,0.72)'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        const panelW = 700, panelH = 520, px = (LOGIC_W - panelW) / 2, py = (LOGIC_H - panelH) / 2;
        ctx.fillStyle = '#f6f9fd'; roundRect(ctx, px, py, panelW, panelH, 18); ctx.fill();
        ctx.strokeStyle = '#d7e3ee'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = INK; ctx.font = 'bold 36px Courier New'; ctx.fillText(task.title, px + 50, py + 55);

        if (task.stage === 'question') {
            ctx.font = 'bold 24px Courier New'; ctx.fillText(task.question, px + 50, py + 115);
            task.options.forEach((opt, i) => {
                const y = py + 170 + i * 70;
                ctx.fillStyle = '#e1edf6'; roundRect(ctx, px + 100, y, 500, 54, 12); ctx.fill();
                ctx.strokeStyle = '#c3d5e4'; ctx.lineWidth = 2; ctx.stroke();
                ctx.fillStyle = INK; ctx.font = 'bold 22px Courier New'; ctx.fillText(`${i + 1}. ${opt}`, px + 130, y + 34);
            });
            ctx.fillStyle = PURPLE; ctx.font = '16px Courier New';
            ctx.fillText('Нажми на вариант ответа или клавишу 1, 2, 3', px + 100, py + panelH - 35);
        } else if (task.stage === 'safe') {
            const sh = safeShake > 0 ? Math.sin(timeNow * 60) * 8 * (safeShake / 0.35) : 0;
            ctx.save(); ctx.translate(sh, 0);
            ctx.fillStyle = INK; ctx.font = 'bold 22px Courier New'; ctx.fillText('Введи 4-значный код от сейфа:', px + 50, py + 125);
            for (let i = 0; i < 4; i++) {
                const sx = px + 205 + i * 74, sy = py + 152;
                ctx.fillStyle = i < userInput.length ? '#dbe9f5' : '#edf4fa'; roundRect(ctx, sx, sy, 58, 68, 10); ctx.fill();
                ctx.strokeStyle = i === userInput.length ? '#e0a92e' : '#b9cde0'; ctx.lineWidth = i === userInput.length ? 3 : 2; ctx.stroke();
                if (i < userInput.length) {
                    ctx.fillStyle = INK; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center';
                    ctx.fillText(userInput[i], sx + 29, sy + 45); ctx.textAlign = 'left';
                }
            }
            ctx.restore();
            getSafePadLayout().forEach(b => {
                ctx.fillStyle = b.label === 'OK' ? '#c9e7cf' : (b.label === 'C' ? '#f3d1d1' : '#e1edf6');
                roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
                ctx.strokeStyle = '#b9cde0'; ctx.lineWidth = 2; ctx.stroke();
                ctx.fillStyle = INK; ctx.font = 'bold 22px Courier New'; ctx.textAlign = 'center';
                ctx.fillText(b.label, b.x + b.w / 2, b.y + 30); ctx.textAlign = 'left';
            });
        }
    }

    if (minigameActive === 'snow') {
        ctx.fillStyle = '#141e3c'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        for (const f of snowflakes) { ctx.fillStyle = '#f7fbff'; ctx.beginPath(); ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = SNOW; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center'; ctx.fillText('Поймай снежинки!', LOGIC_W / 2, 55);
        ctx.fillStyle = GOLD; ctx.font = 'bold 24px Courier New'; ctx.fillText(`Поймано: ${snowCaught} / 10`, LOGIC_W / 2, 100); ctx.textAlign = 'left';
    }

    if (minigameActive === 'puzzle') {
        ctx.fillStyle = '#141e3c'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        const cell = 90, startX = (LOGIC_W - 4 * cell) / 2, startY = (LOGIC_H - 4 * cell) / 2 - 20;
        puzzleTiles.forEach((val, i) => {
            const x = startX + (i % 4) * cell, y = startY + Math.floor(i / 4) * cell;
            ctx.fillStyle = (i === puzzleSelected) ? '#ffdc64' : (val === i ? '#7bc48f' : '#6496c8');
            ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
            ctx.fillStyle = INK; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center';
            ctx.fillText(String(val + 1), x + cell / 2, y + cell / 2 + 12); ctx.textAlign = 'left';
        });
        ctx.fillStyle = SNOW; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center'; ctx.fillText('Собери пазл!', LOGIC_W / 2, 50);
        ctx.fillStyle = GOLD; ctx.font = 'bold 24px Courier New'; ctx.fillText(`Ходов: ${puzzleMoves}`, LOGIC_W / 2, 95); ctx.textAlign = 'left';
    }

    if (safeAnim) {
        ctx.fillStyle = 'rgba(12,18,36,0.86)'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        ctx.fillStyle = '#f8fafd'; roundRect(ctx, 140, 80, 680, 480, 20); ctx.fill();
        if (safeAnim.t < 0.8) {
            ctx.fillStyle = '#5a5f6e'; roundRect(ctx, LOGIC_W / 2 - 90, 190, 180, 180, 14); ctx.fill();
            ctx.fillStyle = INK; ctx.font = 'bold 24px Courier New'; ctx.textAlign = 'center'; ctx.fillText('Сейф открывается...', LOGIC_W / 2, 440); ctx.textAlign = 'left';
        } else {
            ctx.save(); ctx.translate(LOGIC_W / 2, 290);
            for (let i = 0; i < 12; i++) {
                ctx.rotate(Math.PI / 6 + timeNow * 0.25);
                ctx.fillStyle = `rgba(255,220,126,${0.14 + (i % 2) * 0.08})`;
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, -22); ctx.lineTo(150, 22); ctx.closePath(); ctx.fill();
            }
            ctx.restore();
            ctx.fillStyle = '#3c8c50'; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center'; ctx.fillText('Подарок получен!', LOGIC_W / 2, 130);
            const img = giftImages[safeAnim.file];
            if (img && img.complete && img.naturalWidth > 0) {
                const maxW = 300, maxH = 220, ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
                const dw = img.naturalWidth * ratio, dh = img.naturalHeight * ratio;
                ctx.drawImage(img, LOGIC_W / 2 - dw / 2, 180 + (maxH - dh) / 2, dw, dh);
            } else {
                ctx.fillStyle = 'rgb(231,119,159)';
                ctx.beginPath(); ctx.arc(LOGIC_W / 2 - 20, 285, 25, 0, Math.PI * 2); ctx.arc(LOGIC_W / 2 + 20, 285, 25, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.moveTo(LOGIC_W / 2 - 45, 295); ctx.lineTo(LOGIC_W / 2, 355); ctx.lineTo(LOGIC_W / 2 + 45, 295); ctx.closePath(); ctx.fill();
            }
            for (const s of giftSparkles) {
                ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, s.life)); ctx.fillStyle = s.color;
                ctx.beginPath(); ctx.arc(LOGIC_W / 2 + Math.cos(s.ang) * s.rad, 290 + Math.sin(s.ang) * s.rad, s.size, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
            ctx.fillStyle = INK; ctx.font = 'bold 24px Courier New'; ctx.textAlign = 'center'; ctx.fillText(safeAnim.name, LOGIC_W / 2, 450);
            ctx.fillStyle = PURPLE; ctx.font = '16px Courier New'; ctx.fillText('Нажми на экран или Enter, чтобы продолжить', LOGIC_W / 2, 515); ctx.textAlign = 'left';
        }
    }

    if (scene === 'house' && currentHouse && currentHouse.task.stage === 'safe' && !safeAnim && !finalScreen && !showTitle) {
        const bx = LOGIC_W - 310, by = 8, bw = 224, bh = 46;
        ctx.fillStyle = 'rgba(35,49,77,0.92)'; ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = GOLD; ctx.font = 'bold 18px Courier New'; ctx.textAlign = 'center';
        ctx.fillText(`Код от сейфа: ${currentHouse.task.code}`, bx + bw / 2, by + 29); ctx.textAlign = 'left';
    }

    if (roomNearPrompt && !activeHouse && !minigameActive && !safeAnim && !finalScreen && !showTitle) {
        ctx.fillStyle = 'rgba(35,49,77,0.92)'; roundRect(ctx, LOGIC_W / 2 - 190, LOGIC_H - 62, 380, 38, 10); ctx.fill();
        ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = GOLD; ctx.font = 'bold 18px Courier New'; ctx.textAlign = 'center';
        ctx.fillText(roomNearPrompt, LOGIC_W / 2, LOGIC_H - 37); ctx.textAlign = 'left';
    }

    if (messageText && messageTimer > 0) {
        ctx.fillStyle = 'rgba(35,49,77,0.92)'; ctx.fillRect(LOGIC_W / 2 - 290, LOGIC_H - 96, 580, 44);
        ctx.fillStyle = SNOW; ctx.font = 'bold 20px Courier New'; ctx.textAlign = 'center'; ctx.fillText(messageText, LOGIC_W / 2, LOGIC_H - 67); ctx.textAlign = 'left';
    }

    if (finalScreen) {
        ctx.fillStyle = 'rgba(19,28,51,0.88)'; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
        ctx.fillStyle = '#f8fafd'; roundRect(ctx, 80, 60, 800, 520, 20); ctx.fill();
        ctx.strokeStyle = '#d7e3ee'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#4d5b8f'; ctx.font = 'bold 36px Courier New'; ctx.textAlign = 'center';
        ctx.fillText('С Новым годом!', LOGIC_W / 2, 120);

        ctx.fillStyle = INK; ctx.font = 'bold 20px Courier New';
        const typed = FINAL_MSG.slice(0, Math.floor(finalChars));
        const cursor = finalChars < FINAL_MSG.length ? (Math.floor(performance.now() / 350) % 2 === 0 ? '_' : ' ') : '';
        const words = (typed + cursor).split(' ');
        let line = '', y = 175;
        for (const w of words) {
            const test = line + w + ' ';
            if (ctx.measureText(test).width > 660) { ctx.fillText(line, LOGIC_W / 2, y); line = w + ' '; y += 28; }
            else line = test;
        }
        ctx.fillText(line, LOGIC_W / 2, y);

        // Витрина подарков в финале
        GIFTS.forEach((g, i) => {
            const img = giftImages[g.file];
            const bx = LOGIC_W / 2 - 240 + i * 160, by = 325;
            ctx.fillStyle = '#e1edf6'; roundRect(ctx, bx, by, 150, 115, 12); ctx.fill();
            ctx.strokeStyle = '#c3d5e4'; ctx.lineWidth = 2; ctx.stroke();
            if (img && img.complete && img.naturalWidth > 0) {
                const ratio = Math.min(120 / img.naturalWidth, 72 / img.naturalHeight);
                const dw = img.naturalWidth * ratio, dh = img.naturalHeight * ratio;
                ctx.drawImage(img, bx + 75 - dw / 2, by + 40 - dh / 2, dw, dh);
            } else {
                ctx.fillStyle = 'rgb(231,119,159)';
                ctx.beginPath(); ctx.arc(bx + 75, by + 40, 18, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = INK; ctx.font = 'bold 13px Courier New'; ctx.textAlign = 'center';
            ctx.fillText(g.name, bx + 75, by + 100);
        });

        ctx.fillStyle = PURPLE; ctx.font = '16px Courier New'; ctx.textAlign = 'center';
        ctx.fillText(finalChars < FINAL_MSG.length ? 'Нажми, чтобы показать весь текст...' : 'Нажми на экран или Enter, чтобы закончить', LOGIC_W / 2, 520);
        for (const fw of fireworks) { ctx.fillStyle = fw.color; ctx.beginPath(); ctx.arc(fw.x, fw.y, 3, 0, Math.PI * 2); ctx.fill(); }
        for (let i = 0; i < 60; i++) {
            const sx = (i * 97 + timeNow * 26) % LOGIC_W, sy = (i * 53 + timeNow * 42) % LOGIC_H;
            ctx.fillStyle = 'rgba(247,251,255,0.65)'; ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.textAlign = 'left';
    }

    const showHud = !showTitle && (scene === 'world' || scene === 'house') && !activeHouse && !minigameActive && !safeAnim && !finalScreen;
    if (showHud) {
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, joystick.baseR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = joystick.active ? 'rgba(255,220,126,0.7)' : 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(joystick.knobX, joystick.knobY, joystick.knobR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,126,0.5)'; ctx.beginPath(); ctx.arc(enterBtn.x, enterBtn.y, enterBtn.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Courier New'; ctx.textAlign = 'center'; ctx.fillText('Enter', enterBtn.x, enterBtn.y + 6); ctx.textAlign = 'left';
    }

    if (!showTitle) {
        if (activeHouse || minigameActive || safeAnim) drawCloseBtn();
        drawMuteBtn();
    } else {
        drawTitleScreen(timeNow);
    }

    if (fadeAlpha > 0) { ctx.fillStyle = `rgba(0,0,0,${fadeAlpha / 255})`; ctx.fillRect(0, 0, LOGIC_W, LOGIC_H); }
    ctx.restore();
}

function gameLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (!paused) {
        update(dt);
        draw();
    }
    requestAnimationFrame(gameLoop);
}

initGame();
requestAnimationFrame(gameLoop);
