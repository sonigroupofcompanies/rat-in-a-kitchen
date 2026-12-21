import React, { useEffect, useState } from 'react';
import Menu from './components/Menu';
import LevelSelect from './components/LevelSelect';
import GameScreen from './components/GameScreen';
import Leaderboard from './components/Leaderboard';
import HowTo from './components/HowTo';
import PaperIntro from './components/PaperIntro';
import Lobby from './components/Lobby';
import { subscribe, send, leave } from './net/online';
import { toggleFullscreen } from './components/GameScreen';
import { savedPlayer, refresh, saveRun, logout } from './api';

export default function App() {
  const [player, setPlayer] = useState(savedPlayer);
  const introSeen = (() => { try { return localStorage.getItem('rik-intro-seen') === '1'; } catch { return true; } })();
  const [screen, setScreen] = useState(introSeen ? 'menu' : 'intro');
  const [mode, setMode] = useState('solo');
  const [levelNum, setLevelNum] = useState(1);
  const [runKey, setRunKey] = useState(0);
  const [onlineStart, setOnlineStart] = useState(null); // the server's 'start' message: who sits where
  const modeRef = React.useRef(mode);
  modeRef.current = mode;

  useEffect(() => { window.PerlevelLoader?.hide(); }, []);

  useEffect(() => {
    if (player) refresh(player).then(setPlayer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the host (or a late joiner) started a night: everyone in the room goes to the game screen
  useEffect(() => subscribe((m) => {
    if (m.t !== 'start' || modeRef.current !== 'online') return;
    if (!document.fullscreenElement) toggleFullscreen();
    setLevelNum(m.level);
    setOnlineStart(m);
    setRunKey((k) => k + 1);
    setScreen('game');
  }), []);

  const start = (n) => {
    if (!document.fullscreenElement) toggleFullscreen(); // immersive: go fullscreen when a night starts
    setLevelNum(n);
    setRunKey((k) => k + 1);
    setScreen('game');
  };

  const onFinish = async (result) => {
    if (!player) return;
    const updated = await saveRun(player, {
      level: levelNum, mode, score: result.score, stars: result.stars, won: result.won, stolen: result.stolen, caught: result.caught,
    });
    setPlayer(updated);
  };

  return (
    <div className="app">
      {screen === 'intro' && (
        <PaperIntro
          onDone={() => {
            try { localStorage.setItem('rik-intro-seen', '1'); } catch { /* ignore */ }
            setScreen('menu');
          }}
        />
      )}
      {screen === 'menu' && (
        <Menu
          player={player}
          setPlayer={setPlayer}
          mode={mode}
          setMode={setMode}
          onPlay={() => setScreen(mode === 'online' ? 'lobby' : 'levels')}
          onHowTo={() => setScreen('howto')}
          onIntro={() => setScreen('intro')}
          onBoard={() => setScreen('leaderboard')}
          onLogout={() => { logout(); setPlayer(null); }}
        />
      )}
      {screen === 'lobby' && <Lobby player={player} onBack={() => setScreen('menu')} />}
      {screen === 'levels' && <LevelSelect player={player} mode={mode} onPick={start} onBack={() => setScreen('menu')} />}
      {screen === 'game' && (
        <GameScreen
          key={runKey}
          levelNum={levelNum}
          mode={mode}
          onFinish={onFinish}
          online={mode === 'online' ? onlineStart : null}
          onRetry={() => (mode === 'online' ? send({ t: 'start', level: levelNum }) : start(levelNum))}
          onNext={() => (mode === 'online' ? send({ t: 'start', level: levelNum + 1 }) : start(levelNum + 1))}
          onQuit={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            if (mode === 'online') { leave(); setScreen('menu'); } else setScreen('levels');
          }}
        />
      )}
      {screen === 'leaderboard' && <Leaderboard onBack={() => setScreen('menu')} />}
      {screen === 'howto' && <HowTo onBack={() => setScreen('menu')} />}
    </div>
  );
}
