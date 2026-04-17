// ============================================================
//  SERPENT POMODORO  –  Ramon Perez · PEC 3
//  Extension Firefox: Pomodoro con digitos serpiente + frases
//  Reutiliza la estetica de Serpent Clock (PEC 1)
// ============================================================


// ── COLORES (heredados de Serpent Clock) ────────────────────
const C = {
  BG:     [14,  83,  74],
  COLON:  [183, 199, 163],
  ACCENT: [242, 169,  59],
  BODY:   [27,  106,  89],
  LIGHT:  [183, 199, 163],
  DIGITS: [
    [27,  106,  89],   // 0
    [242, 169,  59],   // 1
    [224, 122,  47],   // 2
    [183, 199, 163],   // 3
    [242, 169,  59],   // 4
    [224, 122,  47],   // 5
    [27,  106,  89],   // 6
    [242, 169,  59],   // 7
    [224, 122,  47],   // 8
    [183, 199, 163],   // 9
  ]
};


// ── FORMA DE CADA DIGITO (waypoints normalizados 0-1) ───────
const PATHS = {
  0:[{w:[[.5,.02],[.88,.14],[.92,.5],[.88,.86],[.5,.98],[.12,.86],[.08,.5],[.12,.14],[.5,.02]],n:320}],
  1:[{w:[[.28,.1],[.5,.02],[.5,.98]],n:130}],
  2:[{w:[[.12,.28],[.18,.06],[.5,0],[.82,.06],[.9,.26],[.9,.46],[.55,.56],[.2,.78],[.1,.92],[.1,1],[.9,1]],n:320}],
  3:[{w:[[.12,.18],[.32,.02],[.7,.02],[.9,.18],[.9,.43],[.52,.5],[.9,.57],[.9,.82],[.7,.98],[.32,.98],[.12,.82]],n:320}],
  4:[{w:[[.14,.02],[.14,.57],[.92,.57]],n:190},{w:[[.74,.02],[.74,.98]],n:130}],
  5:[{w:[[.9,.02],[.12,.02],[.12,.5]],n:160},{w:[[.12,.5],[.9,.5],[.9,.82],[.65,.98],[.35,.98],[.12,.82]],n:210}],
  6:[{w:[[.88,.14],[.5,0],[.12,.14],[.08,.5],[.08,.82],[.3,.98],[.7,.98],[.92,.82],[.92,.58],[.5,.48],[.1,.58]],n:340}],
  7:[{w:[[.1,.02],[.9,.02],[.48,.98]],n:160}],
  8:[{w:[[.5,.5],[.14,.36],[.1,.18],[.34,.02],[.66,.02],[.9,.18],[.86,.36],[.5,.5]],n:230},
     {w:[[.5,.5],[.86,.64],[.9,.82],[.66,.98],[.34,.98],[.1,.82],[.14,.64],[.5,.5]],n:230}],
  9:[{w:[[.12,.86],[.5,1],[.88,.86],[.92,.5],[.88,.14],[.5,0],[.12,.14],[.08,.42],[.5,.52],[.9,.42]],n:340}]
};


// ── FRASES MOTIVACIONALES ──────────────────────────────────
const FRASES_ESTUDIO = [
  "Ssssigue asi, vas genial!",
  "Cada minuto cuenta, no parezzz!",
  "Tu cerebro esssta creciendo!",
  "Concentracion de sssserpiente!",
  "Esssstudiar es tu superpoder!",
  "Ssssigue adelante, campeon!",
  "La constancia essss la clave!",
  "Mente afilada como colmillosss!",
  "Un paso massss cerca del exito!",
  "No te rindassss ahora!",
];

const FRASES_DESCANSO = [
  "Desssscansa, te lo merecezzz!",
  "Relaja esssas escamassss...",
  "Buen trabajo! Toma aire...",
  "Recarga energiasss!",
  "Esssstira el cuerpo!",
  "Respira hondo, sssserpiente!",
  "Tu mente necesita pausassss!",
];

const FRASES_FIN = [
  "Sssssesion completada! BRAVO!",
  "Lo lograste! Eressss increible!",
  "Mision cumplida!",
  "Excelente ssssesion!",
];


// ── ESTADO DEL POMODORO ────────────────────────────────────
// El background.js es la fuente de verdad (usa browser.alarms con
// endTime absoluto para que el timer siga corriendo con el popup
// cerrado). Este objeto es solo un "mirror" local para renderizar.
let pomodoroState = {
  mode: 'study',
  running: false,
  studyMinutes: 25,
  breakMinutes: 5,
  totalSessions: 3,
  currentSession: 1,
  timeLeft: 25 * 60,
  endTime: null,       // timestamp absoluto (ms) cuando termina, si running
  sessionStart: null,
  history: []
};


// ── MENSAJERIA CON EL BACKGROUND ───────────────────────────
async function sendBg(msg) {
  if (typeof browser === 'undefined' || !browser.runtime) return null;
  try {
    return await browser.runtime.sendMessage(msg);
  } catch (e) {
    console.warn('[popup] background no disponible:', e);
    return null;
  }
}

function applyState(s) {
  if (!s || s.error) return;
  pomodoroState.mode           = s.mode;
  pomodoroState.running        = s.running;
  pomodoroState.studyMinutes   = s.studyMinutes;
  pomodoroState.breakMinutes   = s.breakMinutes;
  pomodoroState.totalSessions  = s.totalSessions;
  pomodoroState.currentSession = s.currentSession;
  pomodoroState.timeLeft       = s.timeLeft;
  pomodoroState.endTime        = s.endTime ?? null;
  pomodoroState.sessionStart   = s.sessionStart ?? null;
  pomodoroState.history        = Array.isArray(s.history) ? s.history : [];
}


// ── VARIABLES DEL CANVAS ───────────────────────────────────
const CANVAS_W = 300;
const CANVAS_H = 120;
let CW, CH;
let slots = [];
let lastDisplay = '';
let phraseTimer = 0;


// ════════════════════════════════════════════════════════════
//  SETUP
// ════════════════════════════════════════════════════════════
function setup() {
  let cnv = createCanvas(CANVAS_W, CANVAS_H);
  cnv.parent('canvas-container');
  colorMode(RGB, 255);
  frameRate(60);

  initDigits();
  bindUI();
  bindGoalsUI();
  bindAmbientUI();
  bindTasksUI();
  refreshUI();
  showRandomPhrase();

  // Sincronizar con el estado autoritativo del background (async)
  syncFromBackground();
}

async function syncFromBackground() {
  let [state, goals, tasks, audio] = await Promise.all([
    sendBg({ action: 'getState' }),
    sendBg({ action: 'getGoals' }),
    sendBg({ action: 'getTasks' }),
    sendBg({ action: 'audioState' })
  ]);
  if (state) { applyState(state); refreshUI(); refreshDigits(); showRandomPhrase(); }
  if (goals) { Object.assign(goalsState, goals); renderGoals(); }
  if (tasks) { Object.assign(tasksState, tasks); renderTasks(); }
  if (audio) { Object.assign(audioStateLocal, audio); renderAmbient(); }
}


// ── INICIALIZAR DIGITOS ────────────────────────────────────
function initDigits() {
  CH = CANVAS_H * 0.82;
  CW = CH * 0.42;

  let mmss = formatMMSS(pomodoroState.timeLeft);
  slots = Array.from({length: 4}, (_, d) => new Slot(d));
  slots.forEach((s, d) => s.snap(int(mmss[d])));
  lastDisplay = mmss;
}


// ════════════════════════════════════════════════════════════
//  DRAW — 60 fps
// ════════════════════════════════════════════════════════════
function draw() {
  background(C.BG[0], C.BG[1], C.BG[2]);

  // ── Recalcular timeLeft desde endTime (background es autoridad) ─
  if (pomodoroState.running && pomodoroState.endTime) {
    let remaining = Math.max(0, Math.round((pomodoroState.endTime - Date.now()) / 1000));
    if (remaining !== pomodoroState.timeLeft) {
      let prev = pomodoroState.timeLeft;
      pomodoroState.timeLeft = remaining;

      // Aviso: justo al cruzar los 5:00 en modo estudio (fallback local)
      if (prev > 300 && remaining <= 300 && pomodoroState.mode === 'study') {
        showSnakeAlert('warning5min');
      }

      updateTimerDOM();
      // Si llega a 0, el background dispara el alarm y nos enviará stateUpdate;
      // no tocamos el estado aquí para evitar conflictos.
    }
  }

  // ── Actualizar digitos serpiente ───────────────────────
  let mmss = formatMMSS(pomodoroState.timeLeft);
  if (mmss !== lastDisplay) {
    mmss.split('').forEach((ch, d) => {
      if (ch !== lastDisplay[d]) slots[d].morph(int(ch));
    });
    lastDisplay = mmss;
  }

  slots.forEach(s => s.update());
  slots.forEach(s => s.draw());

  // ── Separador ':' ──────────────────────────────────────
  drawColon();

  // ── Barra de progreso ──────────────────────────────────
  drawProgressBar();

  // ── Rotar frase cada ~8 segundos ──────────────────────
  phraseTimer++;
  if (phraseTimer > 480 && pomodoroState.running) {
    phraseTimer = 0;
    showRandomPhrase();
  }
}


// ════════════════════════════════════════════════════════════
//  FORMATO DE TIEMPO
// ════════════════════════════════════════════════════════════

function formatMMSS(totalSec) {
  let m = floor(totalSec / 60);
  let s = totalSec % 60;
  return nf(m, 2) + nf(s, 2);   // "2500"
}

function formatDisplay(totalSec) {
  let m = floor(totalSec / 60);
  let s = totalSec % 60;
  return nf(m, 2) + ':' + nf(s, 2);  // "25:00"
}


// ════════════════════════════════════════════════════════════
//  POSICIONAMIENTO DE DIGITOS
// ════════════════════════════════════════════════════════════

function totalW() {
  return 4 * CW + 3 * CW * 0.22 + CW * 0.45;
}

function slotX(d) {
  let ox = (CANVAS_W - totalW()) / 2;
  return ox + d * (CW + CW * 0.22) + (d >= 2 ? CW * 0.45 : 0);
}


// ════════════════════════════════════════════════════════════
//  SEPARADOR ':'
// ════════════════════════════════════════════════════════════
function drawColon() {
  let ox = (CANVAS_W - totalW()) / 2;
  let x  = ox + 2 * (CW + CW * 0.22) - CW * 0.12;
  let oy = (CANVAS_H - CH) / 2;

  let alpha = pomodoroState.running
    ? (floor(frameCount / 30) % 2 === 0 ? 220 : 50)
    : 160;

  let c  = C.COLON;
  let cx = x + CW * 0.22;
  noStroke();

  for (let i = 0; i < 2; i++) {
    let cy = oy + CH / 3 * (i + 0.85);
    fill(c[0], c[1], c[2], 18);         circle(cx, cy, 14);
    fill(c[0], c[1], c[2], 42);         circle(cx, cy, 9);
    fill(c[0], c[1], c[2], alpha);      circle(cx, cy, 5);
    fill(255, 255, 255, alpha * 0.4);   circle(cx - 1, cy - 1, 2);
  }
}


// ════════════════════════════════════════════════════════════
//  BARRA DE PROGRESO
// ════════════════════════════════════════════════════════════
function drawProgressBar() {
  let totalTime = pomodoroState.mode === 'study'
    ? pomodoroState.studyMinutes * 60
    : pomodoroState.breakMinutes * 60;

  let progress = constrain(1 - (pomodoroState.timeLeft / totalTime), 0, 1);

  let barY = CANVAS_H - 6;
  let margin = 10;
  let barW = CANVAS_W - margin * 2;

  noStroke();
  fill(10, 60, 52);
  rect(margin, barY, barW, 3, 2);

  let col = pomodoroState.mode === 'study' ? C.ACCENT : C.LIGHT;
  fill(col[0], col[1], col[2]);
  rect(margin, barY, barW * progress, 3, 2);
}


// ════════════════════════════════════════════════════════════
//  CLASE Slot
// ════════════════════════════════════════════════════════════
class Slot {
  constructor(d) {
    this.d      = d;
    this.oy     = (CANVAS_H - CH) / 2;
    this.snakes = [];
    this.old    = null;
    this.neu    = null;
    this.t      = 1;
    this.dur    = 50;
  }

  snap(digit) {
    this.snakes = this._make(digit);
    this.t = 1;
  }

  morph(digit) {
    this.old    = this.snakes.map(s => s.clone());
    this.neu    = this._make(digit);
    this.snakes = this.neu.map(s => s.clone());
    this.t      = 0;
  }

  update() {
    if (this.t < 1) {
      this.t = min(1, this.t + 1 / this.dur);
      let e = ease(this.t);
      this.snakes.forEach((s, i) => s.blend(this.old[i] ?? s, this.neu[i], e));
    }
    this.snakes.forEach(s => s.update());
  }

  draw() {
    this.snakes.forEach(s => s.draw());
  }

  _make(digit) {
    return PATHS[digit].map((def, di) => {
      let pts   = def.w.map(p => ({x: slotX(this.d) + p[0] * CW, y: this.oy + p[1] * CH}));
      let spine = catmull(pts, def.n);
      let col   = C.DIGITS[digit];
      if (digit === 4 && di === 1) col = C.DIGITS[6];
      if ((digit === 5 || digit === 8) && di === 1) col = C.DIGITS[3];
      return new Snake(spine, col, random(TWO_PI));
    });
  }
}

function ease(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}


// ════════════════════════════════════════════════════════════
//  CLASE Snake
// ════════════════════════════════════════════════════════════
class Snake {
  constructor(spine, col, phase) {
    this.base  = spine;
    this.col   = col;
    this.phase = phase;
    this.pts   = [];
    this.boost = 0;
  }

  clone() {
    let s = new Snake(this.base.slice(), this.col, this.phase);
    s.pts = this.pts.slice();
    return s;
  }

  blend(old, neu, t) {
    let os = old.base, ns = neu.base;
    this.base = ns.map((np, i) => {
      let oi = floor(map(i, 0, ns.length - 1, 0, os.length - 1));
      return {
        x:  lerp(os[oi].x,  np.x,  t),
        y:  lerp(os[oi].y,  np.y,  t),
        px: lerp(os[oi].px, np.px, t),
        py: lerp(os[oi].py, np.py, t)
      };
    });
    this.boost = sin(t * PI) * 1.6;
  }

  update() {
    let n   = this.base.length;
    let R   = CW / 9;
    let amp = CW * 0.04 * (1 + this.boost);
    let ta  = frameCount * 0.016 + this.phase;

    this.pts = this.base.map((p, i) => {
      let pct = i / (n - 1);
      let w   = sin(pct * PI * 3.5 - ta) * amp * sin(pct * PI);
      let r   = R * (pct < 0.08 ? map(pct, 0, 0.08, 1.22, 1)
                    : pct > 0.9  ? map(pct, 0.9, 1, 1, 0.12)
                    : 1);
      return { x: p.x + p.px * w, y: p.y + p.py * w, px: p.px, py: p.py, r, pct };
    });

    this.boost = max(0, this.boost - 0.025);
  }

  draw() {
    let { pts, col } = this;
    if (pts.length < 4) return;
    noStroke();

    for (let g = 2; g >= 1; g--) {
      fill(col[0], col[1], col[2], 10);
      ribbon(pts, g * 5);
    }
    fill(0, 0, 0, 45);
    ribbon(pts, 0, 2, 3);
    fill(col[0] * 0.3, col[1] * 0.3, col[2] * 0.3);
    ribbon(pts, 0);
    gradient(pts, col);
    drawHead(pts, col);
  }
}


// ════════════════════════════════════════════════════════════
//  FUNCIONES DE DIBUJO
// ════════════════════════════════════════════════════════════

function ribbon(pts, xr = 0, sx = 0, sy = 0) {
  let L = [], R = [];
  for (let p of pts) {
    L.push([p.x + p.px * (p.r + xr) + sx, p.y + p.py * (p.r + xr) + sy]);
    R.push([p.x - p.px * (p.r + xr) + sx, p.y - p.py * (p.r + xr) + sy]);
  }

  beginShape();
  for (let p of L) curveVertex(p[0], p[1]);

  let t  = pts[pts.length - 1];
  let tx = t.x - pts[pts.length - 4].x, ty = t.y - pts[pts.length - 4].y;
  let tl = sqrt(tx * tx + ty * ty) || 1; tx /= tl; ty /= tl;
  for (let a = 0; a <= 8; a++) {
    let ang = atan2(ty, tx) + map(a, 0, 8, -HALF_PI, HALF_PI);
    curveVertex(t.x + cos(ang) * (t.r + xr) + sx, t.y + sin(ang) * (t.r + xr) + sy);
  }

  for (let i = R.length - 1; i >= 0; i--) curveVertex(R[i][0], R[i][1]);

  let h  = pts[0];
  let hx = h.x - pts[3].x, hy = h.y - pts[3].y;
  let hl = sqrt(hx * hx + hy * hy) || 1; hx /= hl; hy /= hl;
  for (let a = 0; a <= 8; a++) {
    let ang = atan2(hy, hx) - map(a, 0, 8, -HALF_PI, HALF_PI);
    curveVertex(h.x + cos(ang) * (h.r + xr) + sx, h.y + sin(ang) * (h.r + xr) + sy);
  }

  endShape(CLOSE);
}

function gradient(pts, col) {
  noStroke();
  for (let i = 0; i < pts.length - 1; i++) {
    let br = map(i, 0, pts.length - 1, 1, 0.5);
    let p0 = pts[i], p1 = pts[i + 1];
    fill(col[0] * br, col[1] * br, col[2] * br, 250);
    beginShape();
    vertex(p0.x + p0.px * p0.r, p0.y + p0.py * p0.r);
    vertex(p1.x + p1.px * p1.r, p1.y + p1.py * p1.r);
    vertex(p1.x - p1.px * p1.r, p1.y - p1.py * p1.r);
    vertex(p0.x - p0.px * p0.r, p0.y - p0.py * p0.r);
    endShape(CLOSE);
  }
}

function drawHead(pts, col) {
  let h   = pts[0];
  let ref = pts[min(6, pts.length - 1)];

  let dx = h.x - ref.x, dy = h.y - ref.y;
  let l  = sqrt(dx * dx + dy * dy) || 1;
  dx /= l; dy /= l;

  let px = -dy, py = dx, R = h.r;

  for (let f of [-1, 1]) {
    let ex = h.x + dx * R * 0.14 + px * R * 0.52 * f;
    let ey = h.y + dy * R * 0.14 + py * R * 0.52 * f;
    let er = R * 0.44;

    fill(0, 0, 0, 90); noStroke();
    circle(ex + 1, ey + 1, er * 2.2);
    fill(228, 250, 215);
    circle(ex, ey, er * 2.2);
    fill(col[0] * 0.4, col[1] * 0.4, col[2] * 0.4);
    circle(ex, ey, er * 1.4);
    fill(8, 8, 8);
    circle(ex, ey, er * 0.9);
    push();
    translate(ex, ey);
    rotate(atan2(dy, dx));
    fill(5, 5, 5);
    ellipse(0, 0, er * 0.2, er);
    pop();
    fill(255, 255, 255, 230);
    circle(ex + er * 0.2, ey - er * 0.25, er * 0.35);
  }

  // Lengua bifida
  let tp = (frameCount * 0.65 + h.x * 0.04) % 115;
  if (tp < 48) {
    let ext  = sin(map(tp, 0, 48, 0, PI));
    let bx   = h.x + dx * R * 1.06 + sin(frameCount * 0.85) * 2 * ext;
    let by   = h.y + dy * R * 1.06;
    let tLen = R * (1.5 + ext * 0.9);
    let fLen = R * 0.55;
    let fa   = atan2(dy, dx);
    let ttx  = bx + dx * tLen, tty = by + dy * tLen;

    stroke(215, 42, 72, 240); strokeWeight(1.5); strokeCap(ROUND);
    line(bx, by, ttx, tty);
    for (let a of [-0.45, 0.45]) {
      line(ttx, tty, ttx + cos(fa + a) * fLen, tty + sin(fa + a) * fLen);
    }
    noStroke();
  }
}


// ════════════════════════════════════════════════════════════
//  CATMULL-ROM
// ════════════════════════════════════════════════════════════
function catmull(pts, total) {
  let out = [], n = pts.length;
  let sps = max(8, floor(total / (n - 1)));

  for (let i = 0; i < n - 1; i++) {
    let p0 = pts[max(0, i - 1)];
    let p1 = pts[i];
    let p2 = pts[i + 1];
    let p3 = pts[min(n - 1, i + 2)];

    for (let j = (i ? 1 : 0); j <= sps; j++) {
      let t = j / sps;
      out.push({
        x: cmr(p0.x, p1.x, p2.x, p3.x, t),
        y: cmr(p0.y, p1.y, p2.y, p3.y, t)
      });
    }
  }

  for (let i = 0; i < out.length; i++) {
    let a  = out[max(0, i - 1)];
    let b  = out[min(out.length - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y;
    let l  = sqrt(dx * dx + dy * dy) || 1;
    out[i].px = -dy / l;
    out[i].py =  dx / l;
  }

  return out;
}

function cmr(a, b, c, d, t) {
  return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
}


// ════════════════════════════════════════════════════════════
//  FRASES MOTIVACIONALES
// ════════════════════════════════════════════════════════════

function showPhrase(list) {
  let el = document.getElementById('phrase-text');
  if (el) el.textContent = list[floor(random(list.length))];
}

function showRandomPhrase() {
  showPhrase(pomodoroState.mode === 'study' ? FRASES_ESTUDIO : FRASES_DESCANSO);
}


// ════════════════════════════════════════════════════════════
//  UI — Conectar elementos del DOM
// ════════════════════════════════════════════════════════════

function bindUI() {

  // ── Tabs de navegación principal ──────────────────────
  document.getElementById('main-tab-bar').addEventListener('click', (e) => {
    let tab = e.target.closest('.main-tab');
    if (!tab) return;
    let panelId = tab.dataset.panel;
    // Actualizar tabs
    document.querySelectorAll('.main-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    // Actualizar panels
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.getElementById(panelId).classList.add('active');
  });

  // ── Boton Iniciar ──────────────────────────────────────
  document.getElementById('btn-start').addEventListener('click', async () => {
    if (pomodoroState.mode === 'break') {
      let st = await sendBg({ action: 'setMode', mode: 'study' });
      if (st) applyState(st);
      showRandomPhrase();
      refreshUI();
      refreshDigits();
      let phraseEl = document.getElementById('phrase-text');
      if (phraseEl) {
        phraseEl.textContent = '\u26a0\ufe0f Iniciando siempre con sessión de estudio…';
        setTimeout(() => showRandomPhrase(), 2500);
      }
      return;
    }
    let st = await sendBg({ action: 'start' });
    if (st) applyState(st);
    showRandomPhrase();
    refreshUI();
  });

  // ── Boton Pausa ────────────────────────────────────────
  document.getElementById('btn-pause').addEventListener('click', async () => {
    let st = await sendBg({ action: 'pause' });
    if (st) applyState(st);
    showPhrase(["En pausa... ssssigue cuando quierassss!"]);
    refreshUI();
  });

  // ── Boton Reset ────────────────────────────────────────
  document.getElementById('btn-reset').addEventListener('click', async () => {
    let st = await sendBg({ action: 'reset' });
    if (st) applyState(st);
    showPhrase(["Listo para empezar!"]);
    refreshUI();
    refreshDigits();
  });

  // ── Botones de modo ────────────────────────────────────
  document.getElementById('btn-study').addEventListener('click', async () => {
    if (pomodoroState.running) return;
    let st = await sendBg({ action: 'setMode', mode: 'study' });
    if (st) applyState(st);
    showRandomPhrase();
    refreshUI();
    refreshDigits();
  });

  document.getElementById('btn-break').addEventListener('click', async () => {
    if (pomodoroState.running) return;
    let st = await sendBg({ action: 'setMode', mode: 'break' });
    if (st) applyState(st);
    showPhrase(FRASES_DESCANSO);
    refreshUI();
    refreshDigits();
  });

  // ── Input duración estudio ─────────────────────────────
  document.getElementById('input-duration').addEventListener('input', async function () {
    let mins = parseInt(this.value) || 1;
    let st = await sendBg({ action: 'updateConfig', studyMinutes: mins });
    if (st) applyState(st);
    if (pomodoroState.mode === 'study' && !pomodoroState.running) {
      updateTimerDOM();
      refreshDigits();
    }
  });

  // ── Input duración descanso ────────────────────────────
  document.getElementById('input-break').addEventListener('input', async function () {
    let mins = parseInt(this.value) || 1;
    let st = await sendBg({ action: 'updateConfig', breakMinutes: mins });
    if (st) applyState(st);
    if (pomodoroState.mode === 'break' && !pomodoroState.running) {
      updateTimerDOM();
      refreshDigits();
    }
  });

  // ── Input número de sesiones ───────────────────────────
  document.getElementById('input-sessions').addEventListener('input', async function () {
    let n = parseInt(this.value) || 1;
    let st = await sendBg({ action: 'updateConfig', totalSessions: n });
    if (st) applyState(st);
    updateSessionTracker();
  });

  // ── Limpiar historial ──────────────────────────────────
  document.getElementById('btn-clear-history').addEventListener('click', async () => {
    let st = await sendBg({ action: 'clearHistory' });
    if (st) applyState(st);
    renderHistory();
  });

  // ── Click en el aviso serpiente: cerrar ────────────────
  let alertEl = document.getElementById('snake-alert');
  if (alertEl) alertEl.addEventListener('click', hideSnakeAlert);

  // ── Mensajes del background (stateUpdate + alertas) ────
  if (typeof browser !== 'undefined' && browser.runtime && browser.runtime.onMessage) {
    browser.runtime.onMessage.addListener(msg => {
      if (!msg) return;
      if (msg.state) {
        let prevMode = pomodoroState.mode;
        applyState(msg.state);
        refreshUI();
        refreshDigits();
        if (prevMode !== pomodoroState.mode) showRandomPhrase();
      }
      if (msg.showWarning) showSnakeAlert('warning5min');
      if (msg.alertType)   showSnakeAlert(msg.alertType);
      if (msg.goalsUpdate) { Object.assign(goalsState, msg.goalsUpdate); renderGoals(); }
    });
  }

  // ── Spinner buttons (+/−) — delegación GLOBAL ──────────
  document.addEventListener('click', function (e) {
    let btn = e.target.closest('.spinner-btn');
    if (!btn) return;
    let targetId = btn.dataset.target;
    let step     = parseInt(btn.dataset.step, 10);
    if (!targetId || isNaN(step)) return;
    let input = document.getElementById(targetId);
    if (!input) return;
    let min = parseInt(input.min, 10);
    let max = parseInt(input.max, 10);
    let val = (parseInt(input.value, 10) || 0) + step;
    val = Math.max(isNaN(min) ? -Infinity : min, Math.min(isNaN(max) ? Infinity : max, val));
    input.value = val;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

}


// ════════════════════════════════════════════════════════════
//  🎯  OBJETIVOS DEL DÍA
// ════════════════════════════════════════════════════════════
function bindGoalsUI() {
  // Spinner de meta diaria
  document.getElementById('input-goal-target').addEventListener('input', async function () {
    let val = parseInt(this.value) || 1;
    let g = await sendBg({ action: 'setGoalTarget', target: val });
    if (g) { Object.assign(goalsState, g); renderGoals(); }
  });
}

function renderGoals() {
  let completed = goalsState.completedToday || 0;
  let target    = goalsState.targetPomodoros || 6;
  let streak    = goalsState.streak || 0;

  // Barra de progreso
  let pct = Math.min(100, Math.round((completed / target) * 100));
  let bar = document.getElementById('goals-progress-bar');
  if (bar) {
    bar.style.width = pct + '%';
    bar.classList.toggle('goal-reached', completed >= target);
  }

  // Contador
  let counter = document.getElementById('goals-counter');
  if (counter) counter.textContent = completed + ' / ' + target + ' sesiones';

  // Spinner de meta
  let inp = document.getElementById('input-goal-target');
  if (inp) inp.value = target;

  // Badge de racha
  let badge = document.getElementById('goals-streak-badge');
  if (badge) badge.textContent = '🔥 ' + streak + (streak === 1 ? ' día' : ' días');
}


// ════════════════════════════════════════════════════════════
//  🎵  SONIDOS AMBIENTALES
// ════════════════════════════════════════════════════════════
function bindAmbientUI() {
  // Botones de sonido — toggle en background
  document.getElementById('ambient-buttons').addEventListener('click', async (e) => {
    let btn = e.target.closest('.ambient-btn');
    if (!btn) return;
    let sound = btn.dataset.sound;
    let result = await sendBg({ action: 'audioPlay', sound });
    if (result) { Object.assign(audioStateLocal, result); renderAmbient(); }
  });

  // Slider de volumen (debounced)
  let volTimer = null;
  document.getElementById('ambient-volume').addEventListener('input', function () {
    clearTimeout(volTimer);
    let v = parseFloat(this.value);
    volTimer = setTimeout(async () => {
      let result = await sendBg({ action: 'audioVolume', volume: v });
      if (result) Object.assign(audioStateLocal, result);
    }, 80);
  });
}

function renderAmbient() {
  // Actualizar clases active en botones
  document.querySelectorAll('.ambient-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sound === audioStateLocal.current);
  });

  // Estado en la cabecera
  let status = document.getElementById('ambient-status');
  if (status) {
    const NAMES = { rain: 'Lluvia', fire: 'Chimenea', forest: 'Bosque', cafe: 'Café' };
    status.textContent = audioStateLocal.current ? '▶ ' + (NAMES[audioStateLocal.current] || '') : '';
  }

  // Volumen
  let vol = document.getElementById('ambient-volume');
  if (vol) vol.value = audioStateLocal.volume;
}


// ════════════════════════════════════════════════════════════
//  📋  LISTA DE TAREAS
// ════════════════════════════════════════════════════════════
// Color de badge determinista por nombre de categoría
function categoryColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xFFFF;
  const hue = hash % 360;
  return { bg: 'hsla(' + hue + ',50%,35%,0.7)', text: 'hsl(' + hue + ',80%,82%)' };
}

function bindTasksUI() {
  // Toggle colapsar/expandir
  document.getElementById('tasks-toggle').addEventListener('click', () => {
    tasksCollapsed = !tasksCollapsed;
    document.getElementById('tasks-body').classList.toggle('collapsed', tasksCollapsed);
    document.getElementById('tasks-toggle').textContent = tasksCollapsed ? '▼' : '▲';
  });

  // Añadir tarea con botón
  document.getElementById('task-add-btn').addEventListener('click', addTask);

  // Añadir tarea con Enter en el input
  document.getElementById('task-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addTask();
  });

  // Delegación en task-list: toggle y delete
  document.getElementById('task-list').addEventListener('click', async (e) => {
    let item = e.target.closest('.task-item');
    if (!item) return;
    let id = item.dataset.id;

    if (e.target.classList.contains('task-delete')) {
      let result = await sendBg({ action: 'removeTask', id });
      if (result) { Object.assign(tasksState, result); renderTasks(); }
    } else if (e.target.classList.contains('task-checkbox')) {
      let result = await sendBg({ action: 'toggleTask', id });
      if (result) { Object.assign(tasksState, result); renderTasks(); }
    }
  });

  // Tabs de filtro por categoría
  document.getElementById('category-tabs').addEventListener('click', (e) => {
    let tab = e.target.closest('.cat-tab');
    if (!tab) return;
    currentCategoryFilter = tab.dataset.cat;
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    renderTasks();
  });

  // Añadir categoría
  document.getElementById('add-cat-btn').addEventListener('click', addCategory);
  document.getElementById('new-cat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addCategory();
  });
}

async function addTask() {
  let input = document.getElementById('task-input');
  let select = document.getElementById('task-cat-select');
  let text = (input.value || '').trim();
  if (!text) return;
  let result = await sendBg({ action: 'addTask', text, category: select.value });
  if (result) {
    input.value = '';
    Object.assign(tasksState, result);
    renderTasks();
  }
}

async function addCategory() {
  let input = document.getElementById('new-cat-input');
  let name = (input.value || '').trim();
  if (!name) return;
  let result = await sendBg({ action: 'addCategory', name });
  if (result) {
    input.value = '';
    Object.assign(tasksState, result);
    renderTasks(); // actualiza tabs y select
  }
}

function renderTasks() {
  // — Actualizar tabs de categorías
  let tabsEl = document.getElementById('category-tabs');
  if (tabsEl) {
    tabsEl.innerHTML = '<button class="cat-tab' + (currentCategoryFilter === 'all' ? ' active' : '') + '" data-cat="all">Todas</button>';
    tasksState.categories.forEach(cat => {
      let active = (currentCategoryFilter === cat) ? ' active' : '';
      tabsEl.insertAdjacentHTML('beforeend',
        '<button class="cat-tab' + active + '" data-cat="' + _esc(cat) + '">' + _esc(cat) + '</button>');
    });
  }

  // — Actualizar select de nueva tarea
  let sel = document.getElementById('task-cat-select');
  if (sel) {
    let prev = sel.value;
    sel.innerHTML = '<option value="">Sin asignatura</option>';
    tasksState.categories.forEach(cat => {
      sel.insertAdjacentHTML('beforeend', '<option value="' + _esc(cat) + '">' + _esc(cat) + '</option>');
    });
    sel.value = prev;
  }

  // — Filtrar tareas
  let filtered = currentCategoryFilter === 'all'
    ? tasksState.tasks
    : tasksState.tasks.filter(t => t.category === currentCategoryFilter);

  // — Renderizar lista
  let listEl = document.getElementById('task-list');
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = '<p class="empty-msg">Sin tareas' + (currentCategoryFilter !== 'all' ? ' en esta asignatura' : ' todavía') + '</p>';
    return;
  }

  listEl.innerHTML = '';
  filtered.forEach(task => {
    let col   = task.category ? categoryColor(task.category) : null;
    let badge = task.category
      ? '<span class="task-cat-badge" style="background:' + col.bg + ';color:' + col.text + '">' + _esc(task.category) + '</span>'
      : '';
    let div = document.createElement('div');
    div.className  = 'task-item';
    div.dataset.id = task.id;
    div.innerHTML  =
      '<input type="checkbox" class="task-checkbox"' + (task.completed ? ' checked' : '') + '>' +
      '<span class="task-text' + (task.completed ? ' done' : '') + '">' + _esc(task.text) + '</span>' +
      badge +
      '<button class="task-delete" title="Eliminar">×</button>';
    listEl.appendChild(div);
  });
}

// Escape HTML básico para contenido dinámico
function _esc(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}



// ════════════════════════════════════════════════════════════
//  AVISO SERPIENTE (5 min, fin estudio, fin dia, vuelta al estudio)
// ════════════════════════════════════════════════════════════
let snakeAlertTimer = null;

const ALERT_VARIANTS = ['alert-warning', 'alert-success', 'alert-celebration', 'alert-action'];

const ALERT_CONFIGS = {
  warning5min: {
    title:   '¡Ya queda poco!',
    body:    () => 'Solo 5 minutos para terminar. ¡Ssssigue!',
    variant: 'alert-warning',
    duration: 8000
  },
  studyEnd: {
    title:   '¡Sesión completada!',
    body:    () => 'A descansar ' + pomodoroState.breakMinutes + ' min. ¡Te lo has ganado, ssserpiente!',
    variant: 'alert-success',
    duration: 10000
  },
  allDone: {
    title:   '¡Lo has conseguido!',
    body:    () => '¡Completaste las ' + pomodoroState.totalSessions + ' sesiones del día! Ssssuperfantástico 🎉',
    variant: 'alert-celebration',
    duration: 14000
  },
  breakEnd: {
    title:   '¡Manos a la obra!',
    body:    () => 'Sesión ' + pomodoroState.currentSession + ' de ' + pomodoroState.totalSessions + '. ¡A concentrarse!',
    variant: 'alert-action',
    duration: 10000
  }
};

function showSnakeAlert(type = 'warning5min') {
  let cfg = ALERT_CONFIGS[type] || ALERT_CONFIGS.warning5min;
  let el  = document.getElementById('snake-alert');
  if (!el) return;

  // Actualizar texto
  let titleEl = el.querySelector('.snake-alert-text strong');
  let bodyEl  = el.querySelector('.snake-alert-text span');
  if (titleEl) titleEl.textContent = cfg.title;
  if (bodyEl)  bodyEl.textContent  = cfg.body();

  // Limpiar variante anterior y aplicar la nueva
  ALERT_VARIANTS.forEach(c => el.classList.remove(c));
  el.classList.add(cfg.variant);

  // Re-disparar la animacion aunque ya estuviera visible
  el.classList.remove('hidden', 'visible');
  void el.offsetWidth;
  el.classList.add('visible');

  clearTimeout(snakeAlertTimer);
  snakeAlertTimer = setTimeout(hideSnakeAlert, cfg.duration);
}

function hideSnakeAlert() {
  let el = document.getElementById('snake-alert');
  if (!el || el.classList.contains('hidden')) return;

  clearTimeout(snakeAlertTimer);
  el.classList.remove('visible');
  setTimeout(() => {
    el.classList.add('hidden');
    ALERT_VARIANTS.forEach(c => el.classList.remove(c));
  }, 600);
}


// ── ACTUALIZAR UI ──────────────────────────────────────────

function refreshUI() {
  updateTimerDOM();

  document.getElementById('btn-start').disabled = pomodoroState.running;
  document.getElementById('btn-pause').disabled = !pomodoroState.running;

  document.getElementById('btn-study').classList.toggle('active', pomodoroState.mode === 'study');
  document.getElementById('btn-break').classList.toggle('active', pomodoroState.mode === 'break');

  document.getElementById('input-duration').value = pomodoroState.studyMinutes;
  document.getElementById('input-break').value    = pomodoroState.breakMinutes;
  document.getElementById('input-sessions').value = pomodoroState.totalSessions ?? 3;

  updateSettingsPanel();
  updateSessionTracker();
  renderHistory();
}

// Muestra el panel de configuración correspondiente al modo activo
function updateSettingsPanel() {
  let isStudy = pomodoroState.mode === 'study';
  let grpStudy = document.getElementById('grp-study');
  let grpBreak = document.getElementById('grp-break');
  if (grpStudy) grpStudy.style.display = isStudy ? '' : 'none';
  if (grpBreak) grpBreak.style.display = isStudy ? 'none' : '';
}

function updateTimerDOM() {
  let el = document.getElementById('timer-display');
  if (el) el.textContent = formatDisplay(pomodoroState.timeLeft);
}

function updateSessionTracker() {
  let el = document.getElementById('session-tracker');
  if (el) el.textContent = 'Sesión ' + pomodoroState.currentSession + ' de ' + pomodoroState.totalSessions;
}

function refreshDigits() {
  let mmss = formatMMSS(pomodoroState.timeLeft);
  slots.forEach((s, d) => s.snap(int(mmss[d])));
  lastDisplay = mmss;
}

function renderHistory() {
  let container = document.getElementById('history-list');
  if (!container) return;

  if (pomodoroState.history.length === 0) {
    container.innerHTML = '<p class="empty-msg">Sin sesiones todavia</p>';
    return;
  }

  container.innerHTML = '';
  pomodoroState.history.forEach(entry => {
    let div = document.createElement('div');
    div.className = 'history-item';
    div.innerHTML =
      '<span class="date">'     + entry.date + '</span>' +
      '<span class="duration">' + (entry.mode === 'study' ? 'Estudio' : 'Descanso') + ' ' + entry.duration + 'min</span>' +
      '<span class="'           + (entry.completed ? 'status-complete' : 'status-incomplete') + '">' +
                                  (entry.completed ? 'Completada' : 'Incompleta') + '</span>';
    container.appendChild(div);
  });
}
