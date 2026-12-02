import { useState } from 'react';
import { request } from '../net/socket.js';
import { Bird, CharacterPicker } from './Bird.jsx';
import { CHARACTERS } from '../../../shared/constants.js';

const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name ?? '';

export default function Lobby({ room, selfId, onLeave, onError }) {
  const [copied, setCopied] = useState('');
  const isHost = room.hostId === selfId;
  const me = room.players.find((p) => p.id === selfId);
  const canStart = room.players.length >= room.minPlayers;
  const inviteUrl = `${window.location.origin}/?room=${room.code}`;

  const run = async (event, payload) => {
    try {
      await request(event, payload);
    } catch (err) {
      onError(err.message);
    }
  };

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(label);
    setTimeout(() => setCopied(''), 1500);
  };

  const slots = Array.from({ length: room.maxPlayers }, (_, i) => room.players[i] ?? null);

  return (
    <main className="screen lobby">
      <div className="card">
        <header className="lobby-head">
          <h2>{room.practice ? '연습 모드' : '대기실'}</h2>
          {!room.practice && (
            <div className="code-box">
              <span className="code-label">방 코드</span>
              <strong className="code">{room.code}</strong>
              <div className="code-actions">
                <button className="btn small" onClick={() => copy(room.code, 'code')}>
                  {copied === 'code' ? '복사됨!' : '코드 복사'}
                </button>
                <button className="btn small" onClick={() => copy(inviteUrl, 'url')}>
                  {copied === 'url' ? '복사됨!' : '초대 링크 복사'}
                </button>
              </div>
            </div>
          )}
        </header>

        <p className="count">
          {room.practice ? '혼자서 조작을 연습해 보세요.' : `${room.players.length} / ${room.maxPlayers}명`}
        </p>

        <ul className="slots">
          {slots.map((p, i) => (
            <li key={p?.id ?? `empty-${i}`} className={`slot ${p ? '' : 'empty'} ${p?.id === selfId ? 'me' : ''}`}>
              {p ? (
                <>
                  <Bird id={p.character} size={58} />
                  <span className="slot-name">
                    {p.id === room.hostId && <i className="crown" title="방장">★</i>}
                    {p.name}
                  </span>
                  <span className="slot-sub">{nameOf(p.character)}</span>
                </>
              ) : (
                <span className="slot-wait">기다리는 중…</span>
              )}
            </li>
          ))}
        </ul>

        {me && (
          <details className="change">
            <summary>캐릭터 바꾸기</summary>
            <CharacterPicker compact value={me.character} onChange={(character) => run('player:character', { character })} />
          </details>
        )}

        <div className="actions row">
          {isHost ? (
            <button className="btn primary big" disabled={!canStart} onClick={() => run('game:start')}>
              {canStart ? '게임 시작!' : `${room.minPlayers}명부터 시작할 수 있어요`}
            </button>
          ) : (
            <p className="hint">방장이 시작하길 기다리는 중이에요…</p>
          )}
          <button className="btn ghost" onClick={onLeave}>
            나가기
          </button>
        </div>
      </div>
    </main>
  );
}
