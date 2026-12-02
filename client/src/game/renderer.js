import { MAP_SIZE, BONUS_RADIUS } from '../../../shared/constants.js';
import { characterMarkup, HEAD_ROOM } from './characters.js';
import { foodMarkup, FOOD_COLORS } from './foods.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BUMP_MS = 280;
const CHUBBY_SCORE = 30; // 이 점수에서 가장 동그란 모양이 된다

function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  parent?.appendChild(node);
  return node;
}

function backgroundMarkup() {
  let stripes = '';
  const band = MAP_SIZE / 10;
  for (let i = 0; i < 10; i++) {
    if (i % 2) stripes += `<rect x="${i * band}" y="0" width="${band}" height="${MAP_SIZE}" fill="#fff" opacity=".07"/>`;
  }
  // 고정된 위치의 작은 꽃들 (간단한 의사 난수)
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const palette = ['#fff', '#ffe28a', '#ffb3c7', '#d9c2ff'];
  let flowers = '';
  for (let i = 0; i < 30; i++) {
    const x = 40 + rnd() * (MAP_SIZE - 80);
    const y = 40 + rnd() * (MAP_SIZE - 80);
    const c = palette[Math.floor(rnd() * palette.length)];
    flowers +=
      `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" opacity=".8">` +
      `<circle cx="-4" cy="0" r="3.2" fill="${c}"/><circle cx="4" cy="0" r="3.2" fill="${c}"/>` +
      `<circle cx="0" cy="-4" r="3.2" fill="${c}"/><circle cx="0" cy="4" r="3.2" fill="${c}"/>` +
      `<circle r="2.4" fill="#f4a62a"/></g>`;
  }
  return (
    `<rect width="${MAP_SIZE}" height="${MAP_SIZE}" fill="#bfe5a1"/>` +
    stripes +
    flowers +
    `<rect x="6" y="6" width="${MAP_SIZE - 12}" height="${MAP_SIZE - 12}" rx="26" fill="none" stroke="#86bd74" stroke-width="12"/>`
  );
}

/**
 * 서버가 보낸 상태를 SVG로 그린다. React를 거치지 않고 DOM을 직접 갱신해
 * 초당 수십 번 그려도 불필요한 리렌더가 생기지 않는다.
 * 서버 상태는 약 20Hz로 오므로 화면에서는 부드럽게 보간한다.
 */
export class GameRenderer {
  constructor(svg, selfId) {
    this.svg = svg;
    this.selfId = selfId;
    this.info = new Map();
    this.players = new Map();
    this.foods = new Map();
    this.particles = [];
    this.bonusEl = null;
    this.raf = 0;
    this.lastT = 0;

    svg.setAttribute('viewBox', `0 0 ${MAP_SIZE} ${MAP_SIZE}`);
    svg.innerHTML =
      backgroundMarkup() +
      '<g class="layer-bonus"></g><g class="layer-foods"></g><g class="layer-players"></g><g class="layer-fx"></g>';
    this.layers = {
      bonus: svg.querySelector('.layer-bonus'),
      foods: svg.querySelector('.layer-foods'),
      players: svg.querySelector('.layer-players'),
      fx: svg.querySelector('.layer-fx'),
    };
  }

  start() {
    this.lastT = performance.now();
    const loop = (t) => {
      this.#frame(t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  /** 이름/캐릭터 정보 (로비에서 받은 정보) */
  setPlayerInfo(infoMap) {
    this.info = infoMap;
    for (const entry of this.players.values()) this.#applyInfo(entry);
  }

  pushSnapshot(snap) {
    this.#syncPlayers(snap.players);
    this.#syncFoods(snap.foods);
    this.#syncBonus(snap.bonus);
  }

  // ------------------------------------------------------------ 플레이어

  #syncPlayers(list) {
    const seen = new Set();
    for (const sp of list) {
      seen.add(sp.id);
      let entry = this.players.get(sp.id);
      if (!entry) {
        entry = this.#createPlayer(sp);
        this.players.set(sp.id, entry);
      }
      if (sp.s > entry.score) entry.bumpAt = performance.now();
      entry.score = sp.s;
      entry.tx = sp.x;
      entry.ty = sp.y;
      entry.tr = sp.r;
      entry.face = sp.f;
    }
    for (const [id, entry] of this.players) {
      if (!seen.has(id)) {
        entry.group.remove();
        this.players.delete(id);
      }
    }
  }

  #createPlayer(sp) {
    const group = el('g', { class: 'player' }, this.layers.players);
    const shadow = el('ellipse', { fill: 'rgba(53,86,40,.28)' }, group);
    const ring = el('ellipse', { class: 'self-ring', fill: 'none' }, group);
    const body = el('g', {}, group);
    const label = el('g', {}, group);
    const text = el('text', { class: 'name-label', 'text-anchor': 'middle' }, label);
    const entry = {
      id: sp.id,
      group,
      shadow,
      ring,
      body,
      label,
      text,
      x: sp.x,
      y: sp.y,
      r: sp.r,
      tx: sp.x,
      ty: sp.y,
      tr: sp.r,
      face: sp.f,
      score: sp.s,
      bumpAt: 0,
      wobble: Math.random() * 6,
      character: null,
    };
    if (sp.id === this.selfId) {
      text.classList.add('me');
      ring.classList.add('on');
    }
    this.#applyInfo(entry);
    return entry;
  }

  #applyInfo(entry) {
    const info = this.info.get(entry.id);
    const character = info?.character ?? 'sparrow';
    if (entry.character !== character) {
      entry.character = character;
      entry.body.innerHTML = characterMarkup(character);
    }
    entry.text.textContent = info?.name ?? '';
  }

  // ------------------------------------------------------------ 먹이

  #syncFoods(list) {
    const seen = new Set();
    for (const [id, x, y, kind, bonus] of list) {
      seen.add(id);
      if (this.foods.has(id)) continue;
      const g = el('g', { transform: `translate(${x} ${y})` }, this.layers.foods);
      const inner = el('g', { class: bonus ? 'food-pop bonus' : 'food-pop' }, g);
      inner.innerHTML = foodMarkup(kind, bonus);
      this.foods.set(id, { g, x, y, kind });
    }
    for (const [id, food] of this.foods) {
      if (seen.has(id)) continue;
      this.#burst(food.x, food.y, FOOD_COLORS[food.kind] ?? '#fff');
      food.g.remove();
      this.foods.delete(id);
    }
  }

  #syncBonus(bonus) {
    if (!bonus) {
      this.bonusEl?.remove();
      this.bonusEl = null;
      return;
    }
    if (!this.bonusEl) {
      const g = el('g', { class: 'bonus-zone' }, this.layers.bonus);
      el('circle', { r: BONUS_RADIUS, class: 'bonus-ring' }, g);
      const t = el('text', { class: 'bonus-text', 'text-anchor': 'middle', y: 9 }, g);
      t.textContent = '보너스!';
      this.bonusEl = g;
    }
    this.bonusEl.setAttribute('transform', `translate(${bonus.x} ${bonus.y})`);
  }

  // ------------------------------------------------------------ 효과

  #burst(x, y, color) {
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.random();
      const speed = 60 + Math.random() * 70;
      const node = el('circle', { r: 3 + Math.random() * 2, fill: color, cx: x, cy: y }, this.layers.fx);
      this.particles.push({ node, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.45 });
    }
  }

  // ------------------------------------------------------------ 프레임

  #frame(t) {
    const dt = Math.min((t - this.lastT) / 1000, 0.1);
    this.lastT = t;
    const follow = 1 - Math.exp(-dt * 16);

    for (const e of this.players.values()) {
      const px = e.x;
      const py = e.y;
      e.x += (e.tx - e.x) * follow;
      e.y += (e.ty - e.y) * follow;
      e.r += (e.tr - e.r) * follow;

      const speed = dt > 0 ? Math.hypot(e.x - px, e.y - py) / dt : 0;
      const moving = Math.min(speed / 200, 1);
      e.wobble += dt * 14 * (0.3 + moving);

      // 점수가 오를수록 동그랗고 통통하게
      const chubby = Math.min(e.score / CHUBBY_SCORE, 1);
      const sx = 0.9 + 0.1 * chubby + 0.06 * chubby;
      const sy = 1.04 - 0.05 * chubby;

      // 먹을 때 통통 튀는 효과
      const bumpP = (t - e.bumpAt) / BUMP_MS;
      const bump = bumpP >= 0 && bumpP < 1 ? Math.sin(bumpP * Math.PI) : 0;
      const k = (e.r / 40) * (1 + bump * 0.2);
      const hop = bump * e.r * 0.25 + Math.abs(Math.sin(e.wobble)) * 4 * moving;
      const tilt = Math.sin(e.wobble) * 6 * moving;

      e.group.setAttribute('transform', `translate(${e.x.toFixed(1)} ${e.y.toFixed(1)})`);
      e.body.setAttribute(
        'transform',
        `translate(0 ${(-hop).toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${(e.face * sx * k).toFixed(3)} ${(sy * k).toFixed(3)})`,
      );
      e.shadow.setAttribute('cy', (e.r * 0.92).toFixed(1));
      e.shadow.setAttribute('rx', (e.r * (0.85 - bump * 0.1)).toFixed(1));
      e.shadow.setAttribute('ry', (e.r * 0.2).toFixed(1));
      e.ring.setAttribute('cy', (e.r * 0.92).toFixed(1));
      e.ring.setAttribute('rx', (e.r * 1.15).toFixed(1));
      e.ring.setAttribute('ry', (e.r * 0.36).toFixed(1));
      const headRoom = HEAD_ROOM[e.character] ?? 1.1;
      // 이름표는 맵 밖으로 잘리지 않게 가장자리에서 안쪽으로 밀어 넣고, 위쪽이 막히면 발밑에 둔다.
      const half = Math.max(28, Array.from(e.text.textContent).length * 13);
      const lx = Math.min(Math.max(e.x, half), MAP_SIZE - half) - e.x;
      const above = -(e.r * headRoom) - 12 - hop;
      const ly = e.y + above - 22 < 0 ? e.r + 26 : above;
      e.label.setAttribute('transform', `translate(${lx.toFixed(1)} ${ly.toFixed(1)})`);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.node.remove();
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.node.setAttribute('cx', p.x.toFixed(1));
      p.node.setAttribute('cy', p.y.toFixed(1));
      p.node.setAttribute('opacity', Math.min(1, p.life / 0.3).toFixed(2));
    }
  }
}
