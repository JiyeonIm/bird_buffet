import { useEffect, useMemo, useRef, useState } from 'react';
import { socket } from '../net/socket.js';
import { GameRenderer } from '../game/renderer.js';
import { InputController } from '../game/input.js';
import Joystick from './Joystick.jsx';
import { Bird } from './Bird.jsx';

const isTouchDevice = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);

/** 점수 순 정렬 + 공동 순위 */
function buildRanking(players) {
  const sorted = [...players].sort((a, b) => b.s - a.s);
  return sorted.map((p, i) => ({
    id: p.id,
    score: p.s,
    rank: i > 0 && p.s === sorted[i - 1].s ? null : i + 1,
  }));
}

function fillRanks(list) {
  let last = 1;
  return list.map((r, i) => {
    if (r.rank === null) return { ...r, rank: last };
    last = i + 1;
    return { ...r, rank: last };
  });
}

export default function GameScreen({ room, selfId }) {
  const svgRef = useRef(null);
  const rendererRef = useRef(null);
  const inputRef = useRef(null);
  const latestRef = useRef(null);
  const [hud, setHud] = useState({ phase: room.phase, count: 3, timeLeft: 60, ranking: [], bonusLeft: null });
  const touch = useMemo(isTouchDevice, []);

  const infoMap = useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);

  // 렌더러/입력: React 렌더와 분리해 직접 DOM을 갱신한다.
  useEffect(() => {
    const renderer = new GameRenderer(svgRef.current, selfId);
    rendererRef.current = renderer;
    renderer.setPlayerInfo(infoMap);
    renderer.start();

    const onState = (snap) => {
      latestRef.current = snap;
      renderer.pushSnapshot(snap);
    };
    socket.on('game:state', onState);

    const input = new InputController((v) => socket.volatile.emit('game:input', v));
    input.attach(window);
    inputRef.current = input;

    // 게임 중 의도하지 않은 화면 스크롤/확대 방지
    const stop = (e) => e.preventDefault();
    const root = svgRef.current.closest('.game');
    root.addEventListener('touchmove', stop, { passive: false });

    return () => {
      socket.off('game:state', onState);
      input.detach();
      renderer.stop();
      root.removeEventListener('touchmove', stop);
    };
    // 이 효과는 게임 화면이 열려 있는 동안 한 번만 설정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfId]);

  useEffect(() => {
    rendererRef.current?.setPlayerInfo(infoMap);
  }, [infoMap]);

  // HUD는 화면 갱신이 필요한 만큼만 낮은 빈도로 갱신한다.
  useEffect(() => {
    const timer = setInterval(() => {
      const s = latestRef.current;
      if (!s) return;
      const ranking = fillRanks(buildRanking(s.players));
      const next = {
        phase: s.phase,
        count: s.count,
        timeLeft: Math.ceil(s.timeLeft),
        ranking,
        bonusLeft: s.bonus ? Math.ceil(s.bonus.left) : null,
      };
      setHud((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }, 120);
    return () => clearInterval(timer);
  }, []);

  const me = hud.ranking.find((r) => r.id === selfId);
  const top = hud.ranking.slice(0, 5);
  const shown = me && !top.some((r) => r.id === selfId) ? [...top, me] : top;
  const justStarted = hud.phase === 'playing' && hud.timeLeft >= 60;

  return (
    <main className="game">
      <header className="hud">
        <div className={`chip time ${hud.phase === 'playing' && hud.timeLeft <= 10 ? 'urgent' : ''}`}>
          <span className="chip-label">남은 시간</span>
          <strong>{hud.timeLeft}</strong>
        </div>
        <div className="chip score">
          <span className="chip-label">내 점수</span>
          <strong>{me?.score ?? 0}</strong>
        </div>
      </header>

      <aside className="ranking" aria-label="실시간 순위">
        <ol>
          {shown.map((r) => {
            const info = infoMap.get(r.id);
            return (
              <li key={r.id} className={r.id === selfId ? 'me' : ''}>
                <span className="rk">{r.rank}</span>
                {info && <Bird id={info.character} size={24} />}
                <span className="rn">{info?.name ?? '…'}</span>
                <span className="rs">{r.score}</span>
              </li>
            );
          })}
        </ol>
      </aside>

      <div className="stage">
        <svg ref={svgRef} className="map" preserveAspectRatio="xMidYMid meet" role="img" aria-label="게임 맵" />
      </div>

      {hud.bonusLeft !== null && <div className="banner">보너스 먹이가 곧 떨어져요! {hud.bonusLeft}</div>}

      {hud.phase === 'countdown' && (
        <div className="overlay">
          <div key={hud.count} className="count-num">
            {hud.count || ''}
          </div>
          <p>먹이를 향해 달려가요!</p>
        </div>
      )}
      {justStarted && (
        <div className="overlay go">
          <div className="count-num">시작!</div>
        </div>
      )}

      {touch && <Joystick onChange={(v) => inputRef.current?.setStick(v)} />}
      {!touch && <p className="keys-hint">방향키 / WASD 로 이동</p>}
    </main>
  );
}
