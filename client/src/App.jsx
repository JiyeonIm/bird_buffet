import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from './net/socket.js';
import Home from './components/Home.jsx';
import Lobby from './components/Lobby.jsx';
import GameScreen from './components/GameScreen.jsx';
import Result from './components/Result.jsx';

export default function App() {
  const [room, setRoom] = useState(null);
  const [selfId, setSelfId] = useState(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(0);
  const inRoom = useRef(false); // 방에 들어와 있는 동안만 연결 끊김을 알린다

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  }, []);

  useEffect(() => {
    const onUpdate = (info) => {
      inRoom.current = true;
      setRoom(info);
    };
    const onDisconnect = () => {
      if (inRoom.current) showToast('서버와 연결이 끊어졌어요. 다시 입장해 주세요.');
      inRoom.current = false;
      setRoom(null);
      setSelfId(null);
    };
    socket.on('room:update', onUpdate);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('room:update', onUpdate);
      socket.off('disconnect', onDisconnect);
    };
  }, [showToast]);

  const leave = useCallback(() => {
    socket.emit('room:leave');
    inRoom.current = false;
    setRoom(null);
    setSelfId(null);
  }, []);

  let screen;
  if (!room || !selfId) {
    screen = <Home onEntered={setSelfId} onError={showToast} />;
  } else if (room.phase === 'lobby') {
    screen = <Lobby room={room} selfId={selfId} onLeave={leave} onError={showToast} />;
  } else if (room.phase === 'result') {
    screen = <Result room={room} selfId={selfId} onLeave={leave} onError={showToast} />;
  } else {
    screen = <GameScreen room={room} selfId={selfId} />;
  }

  return (
    <>
      <div className="sky" aria-hidden="true">
        <i className="cloud c1" />
        <i className="cloud c2" />
        <i className="cloud c3" />
      </div>
      {screen}
      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}
    </>
  );
}
