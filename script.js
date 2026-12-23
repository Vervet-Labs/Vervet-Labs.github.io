// Draws the pictures made of dots, and moves them unless the visitor asks for
// reduced motion. Pictures live in shapes.js.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const SAND = '#e8d9b5';
const TEAL = '#2dd4bf';
let paused = false;

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Reads a picture into dots placed on the page.
function read(rows, left, top, step) {
  const dots = [];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue;
      const code = row.charCodeAt(i);
      const teal = code < 97;
      dots.push({
        x: left + (i + 0.5 + (j % 2) / 2) * step,
        y: top + (j + 0.5) * step * 0.866,
        r: ((code - (teal ? 64 : 96)) / 9) * step * 0.52,
        teal,
        wait: random() * 0.5,
        ax: (random() - 0.5) * 2,
        ay: (random() - 0.5) * 2,
      });
    }
  });
  return dots;
}

function sized(canvas) {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  const pen = canvas.getContext('2d');
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { pen, w: box.width, h: box.height };
}

// Each picture gathers from scattered dots once, then answers the pointer.
class Picture {
  constructor(canvas, build) {
    this.canvas = canvas;
    this.build = build;
    this.age = motion ? 0 : 9;
    this.shown = false;
    this.pointer = null;
    this.layout();
    canvas.parentNode.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const box = canvas.getBoundingClientRect();
      this.pointer = [e.clientX - box.left, e.clientY - box.top];
      this.wake = 1;
    });
    canvas.parentNode.addEventListener('pointerleave', () => { this.pointer = null; this.wake = 1; });
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) this.shown = true;
      this.visible = entry.isIntersecting;
    }, { threshold: 0.05 }).observe(canvas);
  }

  layout() {
    Object.assign(this, sized(this.canvas));
    this.dots = this.build(this.w, this.h);
    this.push = this.push || 0;
    this.wake = 1;
  }

  step(dt) {
    if (!this.visible || !this.shown) return;
    if (this.age < 1.8) { this.age += dt; this.wake = 1; }
    this.push += ((this.pointer ? 1 : 0) - this.push) * Math.min(1, dt * 8);
    if (this.pointer) this.last = this.pointer;
    if (!this.pointer && this.push > 0.01) this.wake = 1;
    if (this.wake) { this.draw(); this.wake = 0; }
  }

  draw() {
    const { pen, w, h } = this;
    pen.clearRect(0, 0, w, h);
    const spread = Math.max(w, h) * 0.32;
    for (const teal of [false, true]) {
      pen.fillStyle = teal ? TEAL : SAND;
      pen.beginPath();
      for (const dot of this.dots) {
        if (dot.teal !== teal) continue;
        const t = clamp((this.age - dot.wait) / 1.1);
        if (t === 0) continue;
        const away = (1 - t) ** 3;
        let x = dot.x + dot.ax * spread * away;
        let y = dot.y + dot.ay * spread * away;
        if (this.push > 0.01 && this.last) {
          const dx = x - this.last[0];
          const dy = y - this.last[1];
          const d = Math.hypot(dx, dy) + 0.01;
          const reach = w * 0.2;
          if (d < reach) { const f = ((1 - d / reach) ** 2 * w * 0.09 * this.push) / d; x += dx * f; y += dy * f; }
        }
        const r = dot.r * t;
        if (r < 1.1) pen.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
        else { pen.moveTo(x + r, y); pen.arc(x, y, r, 0, 6.2832); }
      }
      pen.fill();
    }
  }
}

function fit(rows, part) {
  return (w, h) => {
    const wide = rows[0].length + 0.5;
    const tall = rows.length * 0.866;
    const step = Math.min((w * part) / wide, (h * part) / tall);
    return read(rows, (w - wide * step) / 2, (h - tall * step) / 2, step);
  };
}

function letter(char) { // the initial, sampled from the page's own typeface
  const size = 34;
  const paper = document.createElement('canvas');
  paper.width = size * 4;
  paper.height = size * 4;
  const pen = paper.getContext('2d', { willReadFrequently: true });
  pen.font = `300 ${size * 4.4}px "Inter Display", Inter, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  const box = pen.measureText(char);
  pen.lineWidth = 7;
  const y = size * 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
  pen.fillText(char, size * 2, y);
  pen.strokeText(char, size * 2, y);
  const data = pen.getImageData(0, 0, paper.width, paper.height).data;
  const rows = [];
  for (let j = 0; (j + 0.5) * 0.866 < size; j++) {
    let row = '';
    for (let i = 0; i < size; i++) {
      const px = Math.floor((i + 0.5 + (j % 2) / 2) * 4);
      const py = Math.floor((j + 0.5) * 0.866 * 4);
      row += data[(py * paper.width + Math.min(px, paper.width - 1)) * 4 + 3] > 120 ? 'h' : 'b';
    }
    rows.push(row);
  }
  return rows;
}

// -------------------------------------------------------------------- hero
const hero = $('.hero');
const call = $('#call');
const say = $('.say');
const heroArt = { clock: 0, visible: true, pointer: [-999, -999] };

function layoutHero() {
  Object.assign(heroArt, sized(call));
  const frame = call.getBoundingClientRect();
  const box = $('.stage').getBoundingClientRect();
  const left = box.left - frame.left;
  const top = box.top - frame.top;
  const rows = SHAPES.vervet;
  const wide = rows[0].length;
  const tall = rows.length * 0.866;
  const stacked = innerWidth <= 980;
  const step = stacked ? Math.min(box.width * 0.86 / wide, box.height * 0.95 / tall) : Math.min((box.width * 0.96) / wide, (box.height * 0.94) / tall);
  const x = stacked ? left + (box.width - wide * step) / 2 : left + (box.width - wide * step) * 0.4;
  const y = top + box.height - tall * step + step * 2;
  heroArt.dots = read(rows, x, y, step);
  heroArt.mouth = [x + wide * step * 0.93, y + tall * step * 0.51];
  const text = say.getBoundingClientRect();
  const hole = [text.left - frame.left + 14, text.top - frame.top + 34, text.right - frame.left - 10, text.bottom - frame.top - 34];
  // The ground: a regular grid that stays clear of the picture and the words.
  const gap = 24;
  const taken = new Set(heroArt.dots.map((d) => `${Math.round(d.x / gap)},${Math.round(d.y / gap)}`));
  heroArt.ground = [];
  for (let gy = gap / 2; gy < heroArt.h; gy += gap) {
    for (let gx = (heroArt.w / 2) % gap; gx < heroArt.w; gx += gap) {
      if (gx > hole[0] && gx < hole[2] && gy > hole[1] && gy < hole[3]) continue;
      if (taken.has(`${Math.round(gx / gap)},${Math.round(gy / gap)}`)) continue;
      heroArt.ground.push({ x: gx, y: gy, far: Math.hypot(gx - heroArt.mouth[0], gy - heroArt.mouth[1]) });
    }
  }
  for (const d of heroArt.dots) d.far = Math.hypot(d.x - heroArt.mouth[0], d.y - heroArt.mouth[1]);
}

function drawHero() {
  const { pen, w, h, dots, ground, mouth, clock, pointer } = heroArt;
  const age = motion ? clock : 9;
  const beat = motion ? ((clock - 1.7) % 4.6) : -1;
  const speed = Math.max(420, w * 0.42);
  const fronts = beat > 0 ? [0, 0.17, 0.34].map((lag) => (beat - lag) * speed) : [];
  const lit = (far, width) => {
    let v = 0;
    for (const f of fronts) if (f > 0) v = Math.max(v, 1 - Math.abs(f - far) / width);
    return v * clamp(1.5 - far / (w * 0.75));
  };
  pen.clearRect(0, 0, w, h);

  // quiet ground dots in one pass, the ones the call reaches in another
  const loud = [];
  pen.fillStyle = '#3d4650';
  pen.beginPath();
  for (const d of ground) {
    const v = Math.max(lit(d.far, 34), clamp(1 - Math.hypot(d.x - pointer[0], d.y - pointer[1]) / 130) * 0.9);
    if (v > 0.04) loud.push([d, v]);
    else pen.rect(d.x - 1, d.y - 1, 2, 2);
  }
  pen.fill();
  pen.fillStyle = TEAL;
  for (const [d, v] of loud) {
    pen.globalAlpha = 0.25 + v * 0.75;
    pen.beginPath();
    pen.arc(d.x, d.y, 1.2 + v * 4.6, 0, 6.2832);
    pen.fill();
  }
  pen.globalAlpha = 1;

  const spread = Math.max(w, h) * 0.3;
  for (const teal of [false, true]) {
    pen.fillStyle = teal ? TEAL : SAND;
    pen.beginPath();
    for (const d of dots) {
      if (d.teal !== teal) continue;
      const t = clamp((age - d.wait) / 1.2);
      if (t === 0) continue;
      const loose = (1 - t) ** 3;
      let x = d.x + d.ax * spread * loose;
      let y = d.y + d.ay * spread * loose;
      const shake = fronts.length ? lit(d.far, 60) : 0;
      if (shake > 0) { const f = (shake * 9) / (d.far + 1); x += (d.x - mouth[0]) * f; y += (d.y - mouth[1]) * f; }
      const dx = x - pointer[0];
      const dy = y - pointer[1];
      const near = dx * dx + dy * dy;
      if (near < 10000) { const m = Math.sqrt(near) + 0.01; const f = ((1 - m / 100) ** 2 * 34) / m; x += dx * f; y += dy * f; }
      const r = d.r * t;
      if (r < 1.3) pen.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
      else { pen.moveTo(x + r, y); pen.arc(x, y, r, 0, 6.2832); }
    }
    pen.fill();
  }
}

// ---------------------------------------------------------------- statement
const why = $('#why');
let words = [];
if (motion) {
  document.documentElement.classList.add('motion');
  const text = why.textContent.split(' ');
  why.textContent = '';
  words = text.map((word, i) => {
    const span = document.createElement('span');
    span.textContent = word;
    why.append(span, i < text.length - 1 ? ' ' : '');
    return span;
  });
}
function light() {
  const box = why.getBoundingClientRect();
  if (box.bottom < 0 || box.top > innerHeight) return;
  const done = clamp((innerHeight * 0.78 - box.top) / (box.height * 0.82));
  words.forEach((span, i) => span.classList.toggle('lit', i / words.length < done));
}
addEventListener('scroll', light, { passive: true });

// -------------------------------------------------------------------- graph
function playGraph() {
  const graph = $('.graph');
  const holder = $('.canvas');
  const hops = $$('.hop', graph);
  const nodes = $$('.node.on', graph).sort((a, b) => a.dataset.node - b.dataset.node);
  const runner = $('.runner', graph);
  const show = (step, fixed = false) => {
    holder.classList.toggle('fixed', fixed);
    hops.forEach((el, i) => el.classList.toggle('off', i >= step || (fixed && i === hops.length - 1)));
    nodes.forEach((el, i) => {
      el.classList.toggle('hot', step > 0 && i <= step && !(fixed && i === hops.length));
      el.classList.toggle('safe', fixed && i === hops.length);
    });
    if (holder.scrollWidth > holder.clientWidth) {
      const box = nodes[step].getBoundingClientRect();
      holder.scrollTo({ left: holder.scrollLeft + box.left - holder.getBoundingClientRect().left - holder.clientWidth / 2, behavior: 'smooth' });
    }
  };
  const run = (index) => {
    const path = hops[index];
    const total = path.getTotalLength();
    const begin = performance.now();
    const move = (now) => {
      const t = clamp((now - begin) / 600);
      const p = path.getPointAtLength(total * (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2));
      runner.setAttribute('cx', p.x);
      runner.setAttribute('cy', p.y);
      runner.style.opacity = t < 1 ? 1 : 0;
      if (t < 1) requestAnimationFrame(move);
    };
    requestAnimationFrame(move);
  };
  const plan = [
    [700, () => show(0)],
    ...hops.map((_, i) => [i === hops.length - 1 ? 2800 : 850, () => { show(i + 1); run(i); }]),
    [3200, () => show(hops.length, true)],
  ];
  let index = 0;
  let timer = 0;
  let shown = false;
  const next = () => {
    const [delay, action] = plan[index];
    action();
    index = (index + 1) % plan.length;
    timer = setTimeout(next, delay);
  };
  const update = () => { clearTimeout(timer); if (shown && !paused) timer = setTimeout(next, 400); };
  new IntersectionObserver(([entry]) => { shown = entry.isIntersecting; update(); }, { threshold: 0.35 }).observe(holder);
  return update;
}

// ---------------------------------------------------------------------- run
document.fonts.load('300 40px "Inter Display"').catch(() => {}).then(() => {
  const pictures = $$('.art').map((el) => {
    const rows = el.dataset.shape ? SHAPES[el.dataset.shape] : letter(el.dataset.letter);
    return new Picture(el, fit(rows, el.dataset.shape === 'eagle' ? 0.94 : el.dataset.shape ? 0.84 : 0.78));
  });
  layoutHero();
  drawHero();
  light();
  if (!motion) for (const picture of pictures) picture.draw();

  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === width && Math.abs(heroArt.h - hero.clientHeight) < 2) return;
    width = innerWidth;
    layoutHero();
    drawHero();
    for (const picture of pictures) { picture.layout(); if (!motion || paused) picture.draw(); }
    light();
  });
  if (!motion) return;

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const box = call.getBoundingClientRect();
    heroArt.pointer = [e.clientX - box.left, e.clientY - box.top];
  });
  hero.addEventListener('pointerleave', () => { heroArt.pointer = [-999, -999]; });
  new IntersectionObserver(([entry]) => { heroArt.visible = entry.isIntersecting; }).observe(hero);

  const updateGraph = playGraph();
  const play = $('.play');
  play.hidden = false;
  play.addEventListener('click', () => {
    paused = !paused;
    play.textContent = paused ? 'Play motion' : 'Pause motion';
    updateGraph();
  });

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      if (heroArt.visible) { heroArt.clock += dt; drawHero(); }
      for (const picture of pictures) picture.step(dt);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
});
