import { request } from '../net/socket.js';
import { Bird } from './Bird.jsx';
import { BASE_RADIUS } from '../../../shared/constants.js';

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function Result({ room, selfId, onLeave, onError }) {
  const results = room.results ?? [];
  const isHost = room.hostId === selfId;
  const mine = results.find((r) => r.id === selfId);
  const canRematch = room.players.length >= room.minPlayers;

  const rematch = async () => {
    try {
      await request('game:rematch');
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <main className="screen result">
      <div className="card">
        <h2>게임 끝!</h2>
        {mine && (
          <p className="my-title">
            당신은 <strong>{mine.title}</strong>
          </p>
        )}

        <ol className="rank-list">
          {results.map((r, i) => {
            // 최종 캐릭터 크기를 그대로 반영한다 (몸집이 큰 새는 크게 보인다)
            const size = Math.round(46 + (r.radius - BASE_RADIUS) * 1.6);
            return (
              <li key={r.id} className={`row ${r.id === selfId ? 'me' : ''} r${Math.min(r.rank, 4)}`} style={{ animationDelay: `${i * 90}ms` }}>
                <span className="medal">{MEDAL[r.rank] ?? r.rank}</span>
                <span className="avatar-cell">
                  <Bird id={r.character} size={size} />
                </span>
                <span className="who">
                  <strong>{r.name}</strong>
                  <em>{r.title}</em>
                </span>
                <span className="pts">
                  {r.score}
                  <small>점</small>
                </span>
              </li>
            );
          })}
        </ol>

        <div className="actions row">
          {isHost ? (
            <button className="btn primary big" onClick={rematch} disabled={!canRematch}>
              {canRematch ? '다시 플레이하기' : '친구가 모두 나갔어요'}
            </button>
          ) : (
            <p className="hint">방장이 다시 시작하면 바로 이어져요</p>
          )}
          <button className="btn ghost" onClick={onLeave}>
            로비로 돌아가기
          </button>
        </div>
      </div>
    </main>
  );
}
