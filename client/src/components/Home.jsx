import { useState } from 'react';
import { CHARACTERS, NAME_MAX_LENGTH, ROOM_CODE_LENGTH } from '../../../shared/constants.js';
import { request } from '../net/socket.js';
import { Bird, CharacterPicker } from './Bird.jsx';

const STORE_KEY = 'bird-buffet-profile';

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
    const name = typeof saved.name === 'string' ? saved.name.slice(0, NAME_MAX_LENGTH) : '';
    const character = CHARACTERS.some((c) => c.id === saved.character) ? saved.character : CHARACTERS[0].id;
    return { name, character };
  } catch {
    return { name: '', character: CHARACTERS[0].id };
  }
}

function inviteCode() {
  const raw = new URLSearchParams(window.location.search).get('room') ?? '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export default function Home({ onEntered, onError }) {
  const [profile, setProfile] = useState(loadProfile);
  const [code, setCode] = useState(inviteCode);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(() => (inviteCode() ? 'setup' : 'title')); // title | setup

  const name = profile.name.trim();
  const nameOk = Array.from(name).length >= 1;

  const update = (patch) => {
    const next = { ...profile, ...patch };
    setProfile(next);
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  };

  const enter = async (event, payload) => {
    if (busy) return;
    if (!nameOk) {
      onError('닉네임을 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      const res = await request(event, { name, character: profile.character, ...payload });
      window.history.replaceState(null, '', window.location.pathname);
      onEntered(res.playerId);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const join = (e) => {
    e.preventDefault();
    if (code.length !== ROOM_CODE_LENGTH) {
      onError(`방 코드는 ${ROOM_CODE_LENGTH}자리예요.`);
      return;
    }
    enter('room:join', { code });
  };

  if (step === 'title') {
    return (
      <main className="screen home">
        <div className="title-card">
          <div className="title-birds" aria-hidden="true">
            {CHARACTERS.map((c, i) => (
              <Bird key={c.id} id={c.id} size={72} className={`float f${i % 3}`} />
            ))}
          </div>
          <h1>
            <span>Bird</span> <span>Buffet</span>
          </h1>
          <p className="subtitle">새들의 뷔페</p>
          <p className="tagline">60초 동안 먹이를 가장 많이 먹은 새가 오늘의 먹짱!</p>
          <button className="btn primary big" onClick={() => setStep('setup')}>
            시작하기
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="screen home">
      <div className="card setup">
        <button className="link-back" onClick={() => setStep('title')} aria-label="처음 화면으로">
          ←
        </button>
        <h2>누구로 먹어볼까요?</h2>

        <CharacterPicker value={profile.character} onChange={(character) => update({ character })} />

        <label className="field">
          <span>닉네임</span>
          <input
            value={profile.name}
            maxLength={NAME_MAX_LENGTH}
            placeholder={`${NAME_MAX_LENGTH}자 이내`}
            onChange={(e) => update({ name: e.target.value })}
            autoComplete="off"
          />
        </label>

        <div className="actions">
          <button className="btn primary" disabled={busy || !nameOk} onClick={() => enter('room:create', {})}>
            새 방 만들기
          </button>
          <form className="join" onSubmit={join}>
            <input
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH))
              }
              placeholder="방 코드"
              aria-label="방 코드"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
            />
            <button className="btn" type="submit" disabled={busy || !nameOk || code.length !== ROOM_CODE_LENGTH}>
              입장
            </button>
          </form>
          <button className="btn ghost" disabled={busy || !nameOk} onClick={() => enter('room:create', { practice: true })}>
            혼자 연습하기
          </button>
        </div>
      </div>
    </main>
  );
}
