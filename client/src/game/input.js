// 입력 처리: 키보드/가상 조이스틱 → 이동 벡터(크기 0~1)

const KEY_MAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

/** 눌린 키 집합 → 정규화된 방향 벡터 (대각선도 속도 동일) */
export function keysToVector(keys) {
  let x = 0;
  let y = 0;
  if (keys.has('left')) x -= 1;
  if (keys.has('right')) x += 1;
  if (keys.has('up')) y -= 1;
  if (keys.has('down')) y += 1;
  if (x !== 0 && y !== 0) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  return { x, y };
}

/**
 * 조이스틱 이동량(dx, dy 픽셀) → 벡터. 중앙 데드존 안에서는 0,
 * 반경 밖으로 드래그해도 크기는 1로 제한된다.
 */
export function joystickVector(dx, dy, maxRadius, deadZone = 0.12) {
  const len = Math.hypot(dx, dy);
  if (!(maxRadius > 0) || len < maxRadius * deadZone) return { x: 0, y: 0 };
  const mag = Math.min(len / maxRadius, 1);
  return { x: (dx / len) * mag, y: (dy / len) * mag };
}

export function sameVector(a, b, eps = 0.02) {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

const round2 = (n) => Math.round(n * 100) / 100;

/** 키보드 + 조이스틱 입력을 합쳐 변화가 있을 때만 서버로 보낸다. */
export class InputController {
  constructor(send) {
    this.send = send;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.last = { x: 0, y: 0 };
    this.lastSentAt = 0;
    this.timer = null;
    this.target = null;
    this.onKeyDown = (e) => {
      const dir = KEY_MAP[e.code];
      if (!dir) return;
      e.preventDefault(); // 방향키로 화면이 스크롤되지 않도록
      this.keys.add(dir);
      this.flush();
    };
    this.onKeyUp = (e) => {
      const dir = KEY_MAP[e.code];
      if (!dir) return;
      this.keys.delete(dir);
      this.flush(true);
    };
    this.onBlur = () => this.reset();
    this.onVisibility = () => document.hidden && this.reset();
  }

  attach(target = window) {
    this.target = target;
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.timer = setInterval(() => this.flush(), 33);
  }

  detach() {
    const t = this.target;
    if (t) {
      t.removeEventListener('keydown', this.onKeyDown);
      t.removeEventListener('keyup', this.onKeyUp);
      t.removeEventListener('blur', this.onBlur);
    }
    document.removeEventListener('visibilitychange', this.onVisibility);
    clearInterval(this.timer);
    this.reset();
  }

  reset() {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.flush(true);
  }

  setStick(vector) {
    this.stick = vector;
    this.flush();
  }

  vector() {
    const k = keysToVector(this.keys);
    return k.x !== 0 || k.y !== 0 ? k : this.stick;
  }

  flush(force = false) {
    const now = performance.now();
    if (!force && now - this.lastSentAt < 30) return;
    const v = this.vector();
    const next = { x: round2(v.x), y: round2(v.y) };
    if (sameVector(next, this.last, 0.001)) return;
    this.last = next;
    this.lastSentAt = now;
    this.send(next);
  }
}
