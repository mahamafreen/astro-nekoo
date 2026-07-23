import React, { useEffect, useState } from 'react';
import { loginWithEmail, registerWithEmail, logout, loadUserDataFromCloud, auth } from './firebase.js';
import { onAuthStateChanged } from 'firebase/auth';
import { STORAGE_KEY } from './game/constants.js';

function ControlsReference() {
  return (
    <div className="controls-reference" aria-label="Game controls">
      <div><kbd>A</kbd><kbd>D</kbd><span>Move</span></div>
      <div><kbd>W</kbd><kbd>↑</kbd><span>Jump / Double-jump</span></div>
      <div><kbd>Space</kbd><kbd>Shift</kbd><span>Dash</span></div>
      <div><kbd>P</kbd><kbd>Esc</kbd><span>Pause</span></div>
      <div><kbd>M</kbd><span>Mute</span></div>
      <div><kbd>R</kbd><span>Restart level</span></div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        // Sync cloud data to local storage before allowing the game to boot
        const cloudData = await loadUserDataFromCloud(currentUser.uid);
        if (cloudData) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudData));
        }
        setUser(currentUser);
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user || isGuest) {
      import('../game.js');
    }
  }, [user, isGuest]);

  const handleAuth = async (action) => {
    setErrorMsg('');
    try {
      if (action === 'login') await loginWithEmail(email, password);
      if (action === 'register') await registerWithEmail(email, password);
    } catch (e) {
      setErrorMsg(e.message.replace('Firebase:', '').trim());
    }
  };

  if (authLoading) return <div className="game-shell"><div className="loading-status">Authenticating...</div></div>;

  return (
    <main id="gameShell" className="game-shell">
      {!user && !isGuest && (
        <section id="loginScreen" className="screen active" aria-hidden="false" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="start-info-grid" style={{ zIndex: 10 }}>
            <article className="glass-card mission-card">
              <h3>PILOT LOGIN</h3>
              <p>Sign in to sync your AstroNeko progression across devices.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', margin: '20px 0' }}>
                <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={{ padding: '10px', background: 'rgba(0,0,0,0.5)', color: 'white', border: '1px solid #aebad8' }} />
                <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} style={{ padding: '10px', background: 'rgba(0,0,0,0.5)', color: 'white', border: '1px solid #aebad8' }} />
                {errorMsg && <p style={{ color: '#ff4f80', fontSize: '12px' }}>{errorMsg}</p>}
              </div>
              <div className="menu-actions">
                <button className="button button-primary" onClick={() => handleAuth('login')}>LOGIN</button>
                <button className="button button-secondary" onClick={() => handleAuth('register')}>REGISTER</button>
                <button className="button button-ghost" onClick={() => setIsGuest(true)}>PLAY AS GUEST</button>
              </div>
            </article>
          </div>
          <div className="intro-background" aria-hidden="true" />
          <div className="screen-shade" aria-hidden="true" />
        </section>
      )}

      {(user || isGuest) && (
        <>
          <canvas
            id="gameCanvas"
            width="1200"
            height="700"
            aria-label="AstroNeko platform game"
          />

          <button id="fullscreenButton" className="utility-button" type="button" aria-label="Toggle fullscreen">
            FULLSCREEN
          </button>

          <section id="startScreen" className="screen active" aria-hidden="false">
            <div className="intro-background" aria-hidden="true" />
            <div className="screen-shade" aria-hidden="true" />

            <div className="start-layout">
              <header className="game-title">
                <p className="eyebrow">A browser action platformer</p>
                <h1>ASTRONEKO</h1>
                <h2>NINJA OF THE STARS</h2>
              </header>

              <div className="start-info-grid">
                <article className="glass-card mission-card">
                  <h3>MISSION</h3>
                  <p>Collect every energy orb, rescue every captive, and enter the activated portal.</p>
                  <ul>
                    <li>Five progressively harder starship levels</li>
                    <li>Dash combat, double-jumps, wall movement, and checkpoints</li>
                    <li>Power-ups, hazards, enemy variants, high scores, and best times</li>
                  </ul>
                </article>

                <article className="glass-card controls-card">
                  <h3>CONTROLS</h3>
                  <ControlsReference />
                  <p className="microcopy">Gamepad and responsive touch controls are also supported. Landscape orientation is recommended on phones. Press F3 or Ctrl+D for debug view.</p>
                </article>
              </div>

              <div className="loading-status" aria-live="polite">
                <span id="loadingText">Preparing starship systems…</span>
                <div className="loading-track"><span id="loadingBar" /></div>
              </div>

              <div className="menu-actions">
                <button id="startButton" className="button button-primary" type="button">LOADING 0%</button>
                <button className="button button-secondary" data-open-level-select type="button">LEVEL SELECT</button>
                <button className="button button-ghost" data-open-settings type="button">SETTINGS</button>
              </div>
              <p id="progressSummary" className="progress-summary">1/5 levels unlocked</p>
            </div>
          </section>

          <section id="levelSelectScreen" className="screen hidden" aria-hidden="true">
            <div className="screen-panel wide-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Saved locally in this browser</p>
                  <h2>LEVEL SELECT</h2>
                  <p>Complete a level to unlock the next mission. Replays update your best score and fastest time.</p>
                </div>
                <button className="icon-button" data-back-to-start type="button" aria-label="Back to main menu">×</button>
              </div>
              <div id="levelGrid" className="level-grid" />

              <div className="records-layout">
                <section className="records-card" aria-labelledby="missionRecordsTitle">
                  <div className="records-heading">
                    <h3 id="missionRecordsTitle">MISSION RECORDS</h3>
                    <span id="statsSummary">No missions completed yet</span>
                  </div>
                  <p>Earn up to three stars per level: complete the mission, beat the target time, and finish without taking damage.</p>
                </section>

                <section className="records-card" aria-labelledby="achievementsTitle">
                  <div className="records-heading">
                    <h3 id="achievementsTitle">ACHIEVEMENTS</h3>
                    <span id="achievementSummary">0 unlocked</span>
                  </div>
                  <div id="achievementGrid" className="achievement-grid" />
                </section>
              </div>

              <div className="panel-actions">
                <button className="button button-secondary" data-back-to-start type="button">BACK</button>
                <button className="button button-ghost" data-open-settings type="button">SETTINGS</button>
              </div>
            </div>
          </section>

          <section id="settingsScreen" className="screen hidden" aria-hidden="true">
            <div className="screen-panel settings-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">Audio, accessibility, and controls</p>
                  <h2>SETTINGS</h2>
                </div>
                <button className="icon-button" data-close-settings type="button" aria-label="Close settings">×</button>
              </div>

              <div className="settings-list">
                <label className="setting-row range-row" htmlFor="volumeSlider">
                  <span><strong>Master volume</strong><small>Music and sound effects</small></span>
                  <input id="volumeSlider" type="range" min="0" max="100" defaultValue="35" />
                </label>

                <div className="setting-row">
                  <span><strong>Audio mute</strong><small>Shortcut: M</small></span>
                  <button id="muteButton" className="compact-button" type="button" aria-pressed="false">MUTE</button>
                </div>

                <label className="setting-row quality-row" htmlFor="effectsQualitySelect">
                  <span><strong>Effects quality</strong><small>Auto protects frame pacing and targets a smooth 60 FPS</small></span>
                  <select id="effectsQualitySelect" defaultValue="auto" aria-label="Effects quality">
                    <option value="auto">AUTO (60 FPS)</option>
                    <option value="high">HIGH</option>
                    <option value="balanced">BALANCED</option>
                    <option value="performance">PERFORMANCE</option>
                  </select>
                </label>

                <label className="setting-row">
                  <span><strong>Reduced motion</strong><small>Reduces particles, pulsing, shake, and decorative animation</small></span>
                  <input id="reducedMotionToggle" className="switch" type="checkbox" />
                </label>

                <label className="setting-row">
                  <span><strong>High contrast</strong><small>Improves HUD and world-element separation</small></span>
                  <input id="highContrastToggle" className="switch" type="checkbox" />
                </label>

                <label className="setting-row">
                  <span><strong>Assist mode</strong><small>Adds two health points, longer coyote time, and slower hazards</small></span>
                  <input id="assistModeToggle" className="switch" type="checkbox" />
                </label>

                <label className="setting-row">
                  <span><strong>Touch controls</strong><small>Shown automatically on compact or touch displays</small></span>
                  <input id="touchControlsToggle" className="switch" type="checkbox" defaultChecked />
                </label>

                <div className="setting-row danger-setting">
                  <span><strong>Reset saved progress</strong><small>Keeps your settings but clears unlocks, records, stars, and achievements</small></span>
                  <button id="resetProgressButton" className="compact-button danger-button" type="button">RESET</button>
                </div>

                <div className="setting-row danger-setting">
                  <span><strong>Sign out</strong><small>Sign out of your account or leave guest mode</small></span>
                  <button className="compact-button danger-button" type="button" onClick={async () => {
                    if (user) { await logout(); }
                    window.location.reload();
                  }}>SIGN OUT</button>
                </div>
              </div>

              <div className="panel-actions">
                <button className="button button-primary" data-close-settings type="button">DONE</button>
              </div>
            </div>
          </section>

          <section id="pauseScreen" className="screen hidden" aria-hidden="true">
            <div className="screen-panel compact-panel">
              <p className="eyebrow">Mission suspended</p>
              <h2>PAUSED</h2>
              <p>Press P or Escape to resume.</p>
              <div className="vertical-actions">
                <button className="button button-primary" data-resume-game type="button">RESUME</button>
                <button className="button button-secondary" data-restart-level type="button">RESTART LEVEL</button>
                <button className="button button-ghost" data-open-settings type="button">SETTINGS</button>
                <button className="button button-ghost" data-main-menu type="button">MAIN MENU</button>
              </div>
            </div>
          </section>

          <section id="gameOverScreen" className="screen hidden" aria-hidden="true">
            <div className="screen-panel compact-panel danger-panel">
              <p className="eyebrow">The mission can still be recovered</p>
              <h2 id="gameOverTitle">GAME OVER</h2>
              <p id="gameOverSummary" className="result-summary">Your latest score and checkpoint will appear here.</p>
              <div className="vertical-actions">
                <button id="restartButton" className="button button-primary" data-restart-level type="button">RESTART LEVEL</button>
                <button className="button button-secondary" data-open-level-select type="button">LEVEL SELECT</button>
                <button className="button button-ghost" data-main-menu type="button">MAIN MENU</button>
              </div>
            </div>
          </section>

          <section id="winScreen" className="screen hidden" aria-hidden="true">
            <div className="screen-panel compact-panel victory-panel">
              <p className="eyebrow">The starship is free</p>
              <h2>MISSION COMPLETE</h2>
              <p id="winSummary" className="result-summary">Final statistics will appear here.</p>
              <div className="vertical-actions">
                <button id="playAgainButton" className="button button-primary" type="button">PLAY AGAIN</button>
                <button className="button button-secondary" data-open-level-select type="button">LEVEL SELECT</button>
                <button className="button button-ghost" data-main-menu type="button">MAIN MENU</button>
              </div>
            </div>
          </section>

          <div id="touchControls" className="touch-controls" aria-hidden="true">
            <button className="touch-pause" type="button" data-control="pause" aria-label="Pause game">Ⅱ</button>
            <div className="touch-cluster movement-cluster">
              <button type="button" data-control="left" aria-label="Move left">←</button>
              <button type="button" data-control="right" aria-label="Move right">→</button>
            </div>
            <div className="touch-cluster action-cluster">
              <button type="button" data-control="jump" aria-label="Jump">↑</button>
              <button type="button" data-control="dash" aria-label="Dash">◆</button>
            </div>
          </div>

          <div id="toastContainer" className="toast-container" aria-live="polite" aria-atomic="false" />
        </>
      )}
    </main>
  );
}
