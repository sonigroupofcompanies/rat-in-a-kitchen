import React, { useEffect, useState } from 'react';
import Menu from './components/Menu';
import LevelSelect from './components/LevelSelect';
import GameScreen from './components/GameScreen';
import Leaderboard from './components/Leaderboard';
import HowTo from './components/HowTo';
import PaperIntro from './components/PaperIntro';
import { toggleFullscreen } from './components/GameScreen';
import { savedPlayer, refresh, saveRun, logout } from './api';

export default function App() {
  const [player, setPlayer] = useState(savedPlayer);
  const introSeen = (() => { try { return localStorage.getItem('rik-intro-seen') === '1'; } catch { return true; } })();
  const [screen, setScreen] = useState(introSeen ? 'menu' : 'intro');
  const [mode, setMode] = useState('solo');
  const [levelNum, setLevelNum] = useState(1);
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    if (player) refresh(player).then(setPlayer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          onPlay={() => setScreen('levels')}
          onHowTo={() => setScreen('howto')}
          onIntro={() => setScreen('intro')}
          onBoard={() => setScreen('leaderboard')}
          onLogout={() => { logout(); setPlayer(null); }}
        />
      )}
      {screen === 'levels' && <LevelSelect player={player} mode={mode} onPick={start} onBack={() => setScreen('menu')} />}
      {screen === 'game' && (
        <GameScreen
          key={runKey}
          levelNum={levelNum}
          mode={mode}
          onFinish={onFinish}
          onRetry={() => start(levelNum)}
          onNext={() => start(levelNum + 1)}
          onQuit={() => { if (document.fullscreenElement) document.exitFullscreen(); setScreen('levels'); }}
        />
      )}
      {screen === 'leaderboard' && <Leaderboard onBack={() => setScreen('menu')} />}
      {screen === 'howto' && <HowTo onBack={() => setScreen('menu')} />}
    </div>
  );
}
