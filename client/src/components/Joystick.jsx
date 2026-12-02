import { useRef } from 'react';
import { joystickVector } from '../game/input.js';

const MAX_RADIUS = 56;

/**
 * 화면 하단 터치 영역에서 손가락을 둔 곳을 중심으로 나타나는 가상 조이스틱.
 * 포인터 이벤트로 멀티터치/마우스를 모두 지원하고, 기본 스크롤 제스처는 막는다.
 */
export default function Joystick({ onChange }) {
  const zoneRef = useRef(null);
  const baseRef = useRef(null);
  const knobRef = useRef(null);
  const state = useRef({ id: null, ox: 0, oy: 0 });

  const place = (x, y, kx = 0, ky = 0) => {
    baseRef.current.style.transform = `translate(${x}px, ${y}px)`;
    knobRef.current.style.transform = `translate(${kx}px, ${ky}px)`;
  };

  const down = (e) => {
    if (state.current.id !== null) return;
    const rect = zoneRef.current.getBoundingClientRect();
    const s = state.current;
    s.id = e.pointerId;
    s.ox = e.clientX - rect.left;
    s.oy = e.clientY - rect.top;
    zoneRef.current.setPointerCapture(e.pointerId);
    baseRef.current.classList.add('active');
    place(s.ox, s.oy);
  };

  const move = (e) => {
    const s = state.current;
    if (e.pointerId !== s.id) return;
    const rect = zoneRef.current.getBoundingClientRect();
    const dx = e.clientX - rect.left - s.ox;
    const dy = e.clientY - rect.top - s.oy;
    const v = joystickVector(dx, dy, MAX_RADIUS);
    place(s.ox, s.oy, v.x * MAX_RADIUS, v.y * MAX_RADIUS);
    onChange(v);
  };

  const up = (e) => {
    const s = state.current;
    if (e.pointerId !== s.id) return;
    s.id = null;
    baseRef.current.classList.remove('active');
    place(s.ox, s.oy);
    onChange({ x: 0, y: 0 });
  };

  return (
    <div
      ref={zoneRef}
      className="joystick-zone"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={baseRef} className="joystick-base">
        <div ref={knobRef} className="joystick-knob" />
      </div>
      <span className="joystick-hint">여기를 누르고 끌어서 이동</span>
    </div>
  );
}
