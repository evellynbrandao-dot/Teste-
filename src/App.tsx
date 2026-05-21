/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Heart, Play, RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { Direction, Position, CellType, GameState, Entity } from './types';
import { INITIAL_MAZE, GRID_SIZE, MOVE_SPEED, GHOST_SPEED, POWER_DURATION } from './constants';

// Sprites (paths from generation tools)
import donkeySprite from './assets/images/donkey_sprite_1779213169801.png';
import dragonSprite from './assets/images/dragon_sprite_1779213184869.png';

export default function App() {
  const [maze, setMaze] = useState<number[][]>(INITIAL_MAZE.map(row => [...row]));
  const [gameState, setGameState] = useState<GameState>({
    score: 0,
    lives: 3,
    gameOver: false,
    gameStatus: 'IDLE',
    powerMode: false,
    powerTimeout: null,
  });

  const [donkey, setDonkey] = useState<Entity>({
    pos: { x: 9.5, y: 15.5 },
    dir: 'RIGHT',
    nextDir: null,
    speed: MOVE_SPEED,
  });

  const [dragons, setDragons] = useState<Entity[]>([
    { pos: { x: 9, y: 9 }, dir: 'UP', nextDir: null, speed: GHOST_SPEED },
    { pos: { x: 8, y: 9 }, dir: 'LEFT', nextDir: null, speed: GHOST_SPEED },
    { pos: { x: 10, y: 9 }, dir: 'RIGHT', nextDir: null, speed: GHOST_SPEED },
  ]);

  const [remainingPower, setRemainingPower] = useState(0);

  const requestRef = useRef<number>(null);
  const lastTimeRef = useRef<number>(0);
  const powerStartTimeRef = useRef<number>(0);

  const canMove = (pos: Position, dir: Direction) => {
    const margin = 0.3;
    let nextX = pos.x;
    let nextY = pos.y;

    if (dir === 'UP') nextY -= margin;
    if (dir === 'DOWN') nextY += margin;
    if (dir === 'LEFT') nextX -= margin;
    if (dir === 'RIGHT') nextX += margin;

    const mazeY = Math.round(nextY);
    const mazeX = Math.round(nextX);

    if (mazeY < 0 || mazeY >= maze.length || mazeX < 0 || mazeX >= maze[0].length) return false;
    return maze[mazeY][mazeX] !== CellType.WALL;
  };

  const getNextPos = (entity: Entity) => {
    let { x, y } = entity.pos;
    const speed = entity.speed;

    // Grid snapping logic
    const isAtCenter = (val: number) => Math.abs(val - Math.round(val)) < 0.1;

    if (entity.nextDir && isAtCenter(x) && isAtCenter(y)) {
      if (canMove({ x: Math.round(x), y: Math.round(y) }, entity.nextDir)) {
        entity.dir = entity.nextDir;
        entity.nextDir = null;
        x = Math.round(x);
        y = Math.round(y);
      }
    }

    if (!canMove({ x, y }, entity.dir)) {
      return { x: Math.round(x), y: Math.round(y), stopped: true };
    }

    if (entity.dir === 'UP') y -= speed;
    if (entity.dir === 'DOWN') y += speed;
    if (entity.dir === 'LEFT') x -= speed;
    if (entity.dir === 'RIGHT') x += speed;

    // Tunnel logic
    if (x < -0.5) x = maze[0].length - 0.5;
    if (x > maze[0].length - 0.5) x = -0.5;

    return { x, y, stopped: false };
  };

  const updateGame = useCallback((_time: number) => {
    if (gameState.gameStatus !== 'PLAYING') return;

    // Power mode countdown
    if (gameState.powerMode) {
      const elapsed = Date.now() - (powerStartTimeRef.current || Date.now());
      const remaining = Math.max(0, (POWER_DURATION - elapsed) / POWER_DURATION);
      setRemainingPower(remaining * 100);
      if (remaining <= 0) {
        setGameState(curr => ({ ...curr, powerMode: false, powerTimeout: null }));
        setRemainingPower(0);
      }
    }

    // 1. Update Donkey Position
    let newDonkeyPos = { ...donkey.pos };
    let newDonkeyDir = donkey.dir;
    let nextDonkeyDir = donkey.nextDir;

    const donkeyNext = getNextPos(donkey);
    newDonkeyPos = { x: donkeyNext.x, y: donkeyNext.y };

    if (donkeyNext.stopped === false) {
      // Logic from getNextPos handles snapping and direction change
      // But we need to keep sync with donkey state if we use it elsewhere
    }

    // 2. Handle Item Collection (Food/Power Pellets)
    const mazeX = Math.round(newDonkeyPos.x);
    const mazeY = Math.round(newDonkeyPos.y);

    if (maze[mazeY] && maze[mazeY][mazeX] === CellType.FOOD) {
      setMaze(prev => {
        const nextMaze = [...prev];
        nextMaze[mazeY] = [...nextMaze[mazeY]];
        nextMaze[mazeY][mazeX] = CellType.EMPTY;
        return nextMaze;
      });
      setGameState(gs => ({ ...gs, score: gs.score + 10 }));
    } else if (maze[mazeY] && maze[mazeY][mazeX] === CellType.POWER_PELLET) {
      setMaze(prev => {
        const nextMaze = [...prev];
        nextMaze[mazeY] = [...nextMaze[mazeY]];
        nextMaze[mazeY][mazeX] = CellType.EMPTY;
        return nextMaze;
      });
      powerStartTimeRef.current = Date.now();
      setGameState(gs => {
        if (gs.powerTimeout) clearTimeout(gs.powerTimeout);
        const timeout = setTimeout(() => {}, POWER_DURATION);
        return { ...gs, score: gs.score + 50, powerMode: true, powerTimeout: timeout };
      });
    }

    // 3. Update Donkey State
    setDonkey(prev => {
      const next = getNextPos(prev);
      return { 
        ...prev, 
        pos: { x: next.x, y: next.y },
        dir: next.stopped ? prev.dir : (prev.nextDir && Math.abs(next.x - Math.round(next.x)) < 0.1 && Math.abs(next.y - Math.round(next.y)) < 0.1 ? prev.nextDir : prev.dir),
        nextDir: (prev.nextDir && Math.abs(next.x - Math.round(next.x)) < 0.1 && Math.abs(next.y - Math.round(next.y)) < 0.1 ? null : prev.nextDir)
      };
    });

    // 4. Update Dragons
    setDragons(prevDragons => prevDragons.map(dragon => {
      const next = getNextPos(dragon);
      let newDir = dragon.dir;
      if (next.stopped || Math.random() < 0.05) {
        const dirs: Direction[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
        const possible = dirs.filter(d => canMove(dragon.pos, d));
        if (possible.length > 0) {
          newDir = possible[Math.floor(Math.random() * possible.length)];
        }
      }
      return { ...dragon, pos: { x: next.x, y: next.y }, dir: newDir };
    }));

    requestRef.current = requestAnimationFrame(updateGame);
  }, [maze, gameState.gameStatus, gameState.powerMode, donkey, canMove]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameState.gameStatus !== 'PLAYING') return;

      const key = e.key;
      let nextDir: Direction | null = null;
      if (key === 'ArrowUp' || key === 'w') nextDir = 'UP';
      if (key === 'ArrowDown' || key === 's') nextDir = 'DOWN';
      if (key === 'ArrowLeft' || key === 'a') nextDir = 'LEFT';
      if (key === 'ArrowRight' || key === 'd') nextDir = 'RIGHT';

      if (nextDir) {
        setDonkey(prev => ({ ...prev, nextDir }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState.gameStatus]);

  useEffect(() => {
    if (gameState.gameStatus === 'PLAYING') {
      requestRef.current = requestAnimationFrame(updateGame);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState.gameStatus, updateGame]);

  // Collision detection
  useEffect(() => {
    if (gameState.gameStatus !== 'PLAYING') return;

    const detectCollision = () => {
      for (const dragon of dragons) {
        const dist = Math.sqrt(
          Math.pow(donkey.pos.x - dragon.pos.x, 2) +
          Math.pow(donkey.pos.y - dragon.pos.y, 2)
        );

        if (dist < 0.8) {
          if (gameState.powerMode) {
            // Dragon defeated (respawn)
            setDragons(prev => prev.map(d => d === dragon ? { ...d, pos: { x: 9, y: 9 } } : d));
            setGameState(gs => ({ ...gs, score: gs.score + 200 }));
          } else {
            // Donkey hurt
            setGameState(gs => {
              const newLives = gs.lives - 1;
              if (newLives <= 0) {
                return { ...gs, lives: 0, gameStatus: 'GAMEOVER' };
              }
              return { ...gs, lives: newLives };
            });
            // Reset positions
            setDonkey(prev => ({ ...prev, pos: { x: 9.5, y: 15.5 }, dir: 'RIGHT' }));
            setDragons(prev => prev.map(d => ({ ...d, pos: { x: 9, y: 9 } })));
          }
        }
      }
    };

    const interval = setInterval(detectCollision, 50);
    return () => clearInterval(interval);
  }, [donkey.pos, dragons, gameState.powerMode, gameState.gameStatus]);

  // Win condition
  useEffect(() => {
    const hasFood = maze.some(row => row.some(cell => cell === CellType.FOOD));
    if (!hasFood && maze.length > 0 && gameState.gameStatus === 'PLAYING') {
      setGameState(gs => ({ ...gs, gameStatus: 'WON' }));
    }
  }, [maze, gameState.gameStatus]);

  const startGame = () => {
    setMaze(INITIAL_MAZE.map(row => [...row]));
    setGameState({
      score: 0,
      lives: 3,
      gameOver: false,
      gameStatus: 'PLAYING',
      powerMode: false,
      powerTimeout: null,
    });
    setDonkey({
        pos: { x: 9.5, y: 15.5 },
        dir: 'RIGHT',
        nextDir: null,
        speed: MOVE_SPEED,
    });
    setRemainingPower(0);
  };

  const getNearestDragonDist = () => {
    let minDist = Infinity;
    dragons.forEach(d => {
      const dist = Math.sqrt(Math.pow(donkey.pos.x - d.pos.x, 2) + Math.pow(donkey.pos.y - d.pos.y, 2));
      if (dist < minDist) minDist = dist;
    });
    return Math.round(minDist * 5); // Arbitrary multiplier for display
  };

  return (
    <div className="h-full w-full bg-slate-950 text-white flex flex-col overflow-hidden font-sans border-8 border-slate-900 select-none">
      <div className="scanline" />
      
      {/* Arcade Header */}
      <header className="h-20 bg-slate-900 border-b-4 border-yellow-500 flex items-center justify-between px-10 shrink-0 shadow-2xl relative z-10">
        <div className="flex flex-col">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Arcade Mission</span>
          <h1 className="text-2xl font-black text-yellow-500 uppercase tracking-tighter italic">Fuga do Burro vs Dragão</h1>
        </div>
        
        <div className="flex gap-12">
          <div className="text-center">
            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-widest">Score</p>
            <p className="text-2xl font-mono text-white leading-none">{gameState.score.toString().padStart(7, '0')}</p>
          </div>
          
          <div className="text-center">
            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-widest">Lives</p>
            <div className="flex gap-1 mt-1 justify-center text-xl">
              {[...Array(3)].map((_, i) => (
                <span key={i} className={i < gameState.lives ? 'opacity-100' : 'opacity-20'}>🫏</span>
              ))}
            </div>
          </div>
          
          <div className="text-center hidden sm:block font-mono">
            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-widest">Level</p>
            <p className="text-2xl text-yellow-500 leading-none">01</p>
          </div>
        </div>
      </header>

      {/* Main Game Interface */}
      <main className="flex-grow flex items-center justify-center bg-black p-4 relative overflow-hidden">
        {/* Background Grid Pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        
        {/* Game Container */}
        <div className="relative aspect-[19/21] h-full max-h-[85vh] border-4 border-blue-900 bg-slate-950 shadow-[0_0_80px_rgba(30,58,138,0.4)] overflow-hidden rounded-sm">
          
          {/* Maze Rendering */}
          <div 
            className="absolute inset-0 grid p-1"
            style={{ 
              gridTemplateColumns: 'repeat(19, 1fr)',
              gridTemplateRows: 'repeat(21, 1fr)'
            }}
          >
            {maze.map((row, y) => row.map((cell, x) => (
              <div key={`${x}-${y}`} className="relative">
                {cell === CellType.WALL && (
                  <div className="absolute inset-[1px] bg-blue-900/40 border border-blue-700 rounded-[2px]" />
                )}
                {cell === CellType.FOOD && (
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-yellow-200/60 rounded-full" />
                )}
                {cell === CellType.POWER_PELLET && (
                  <motion.div 
                    animate={{ scale: [1, 1.4, 1], opacity: [0.6, 1, 0.6] }}
                    transition={{ repeat: Infinity, duration: 0.8 }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 bg-red-500 rounded-full shadow-[0_0_15px_rgba(239,68,68,0.8)]" 
                  />
                )}
              </div>
            )))}
          </div>

          {/* Entities */}
          <div className="absolute inset-0 p-1">
            {/* Donkey */}
            <motion.div
              style={{
                left: `${(donkey.pos.x / 19) * 100}%`,
                top: `${(donkey.pos.y / 21) * 100}%`,
                width: `${100 / 19}%`,
                height: `${100 / 21}%`,
              }}
              className="absolute z-10 p-0.5"
            >
              <img 
                src={donkeySprite} 
                alt="Donkey"
                className={`w-full h-full object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.4)] ${donkey.dir === 'LEFT' ? 'scale-x-[-1]' : ''}`}
                referrerPolicy="no-referrer"
              />
            </motion.div>

            {/* Dragons */}
            {dragons.map((dragon, i) => (
              <motion.div
                key={i}
                style={{
                  left: `${(dragon.pos.x / 19) * 100}%`,
                  top: `${(dragon.pos.y / 21) * 100}%`,
                  width: `${100 / 19}%`,
                  height: `${100 / 21}%`,
                }}
                className="absolute z-10 p-0.5"
              >
                <img 
                  src={dragonSprite} 
                  alt="Dragon"
                  className={`w-full h-full object-contain transition-all duration-300 ${gameState.powerMode ? 'brightness-150 saturate-0 hue-rotate-[240deg] opacity-50' : 'drop-shadow-[0_0_8px_rgba(239,68,68,0.3)]'} ${dragon.dir === 'LEFT' ? 'scale-x-[-1]' : ''}`}
                  referrerPolicy="no-referrer"
                />
              </motion.div>
            ))}
          </div>

          {/* HUD Overlays */}
          <AnimatePresence>
            {gameState.gameStatus !== 'PLAYING' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/90 backdrop-blur-md z-20 flex flex-col items-center justify-center gap-8 p-12 text-center"
              >
                {gameState.gameStatus === 'IDLE' && (
                  <>
                    <div className="space-y-2">
                       <span className="text-yellow-500 font-bold uppercase tracking-[0.3em] text-[10px]">Mission Briefing</span>
                       <h2 className="text-5xl font-black italic uppercase tracking-tighter text-white">Donkey Arcade</h2>
                    </div>
                    <p className="text-slate-400 text-sm max-w-[280px] leading-relaxed font-medium">
                      O dragão redescobriu seu apetite. Fuja pelo labirinto e colete todas as maçãs para sobreviver.
                    </p>
                    <button 
                      onClick={startGame}
                      className="px-12 py-4 bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black uppercase tracking-widest rounded-sm transition-all transform hover:scale-105 active:scale-95 shadow-[0_4px_0_rgb(161,98,7)]"
                    >
                      Iniciar Missão
                    </button>
                    <div className="flex gap-4 mt-4">
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 font-bold uppercase">
                        <span className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" /> Live System
                      </div>
                    </div>
                  </>
                )}

                {gameState.gameStatus === 'GAMEOVER' && (
                  <>
                    <h2 className="text-6xl font-black text-red-600 uppercase italic tracking-tighter">Missão Falhou</h2>
                    <div className="space-y-1">
                      <p className="text-slate-400 uppercase font-bold text-xs tracking-widest">Final Intelligence Score</p>
                      <p className="text-4xl font-mono text-white">{gameState.score.toString().padStart(7, '0')}</p>
                    </div>
                    <button 
                      onClick={startGame}
                      className="px-10 py-3 border-2 border-white hover:bg-white hover:text-slate-950 font-black uppercase tracking-widest rounded-sm transition-all"
                    >
                      Tentar Novamente
                    </button>
                  </>
                )}

                {gameState.gameStatus === 'WON' && (
                  <>
                    <div className="w-24 h-24 bg-yellow-500 rounded-full flex items-center justify-center shadow-[0_0_40px_rgba(234,179,8,0.5)]">
                      <Trophy className="w-12 h-12 text-slate-950 fill-current" />
                    </div>
                    <h2 className="text-5xl font-black text-yellow-500 uppercase italic tracking-tighter">Vitória Heroica</h2>
                    <p className="text-slate-400 font-medium">O burro escapou das garras do dragão!</p>
                    <button 
                      onClick={startGame}
                      className="px-12 py-4 bg-white text-slate-950 font-black uppercase tracking-widest rounded-sm hover:bg-yellow-500 transition-colors"
                    >
                      Nova Rodada
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating AI HUD element */}
        <div className="absolute bottom-10 right-10 flex flex-col items-end gap-3 pointer-events-none">
          <AnimatePresence>
            {gameState.gameStatus === 'PLAYING' && (
              <motion.div 
                initial={{ x: 50, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 50, opacity: 0 }}
                className="bg-slate-900/80 p-4 rounded border border-slate-700 backdrop-blur-md shadow-2xl"
              >
                <p className="text-[10px] text-slate-400 uppercase font-black mb-2 tracking-tighter">Nearby Threat detection</p>
                <div className="flex items-center gap-4">
                  <div className={`w-3 h-3 rounded-full animate-ping ${getNearestDragonDist() < 25 ? 'bg-red-600' : 'bg-slate-600'}`} />
                  <span className="text-lg font-mono text-white">PROXIMITY: {getNearestDragonDist()}m</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Arcade Footer */}
      <footer className="h-16 bg-slate-900 border-t-2 border-slate-800 flex items-center justify-between px-10 shrink-0 relative z-10">
        <div className="flex gap-10">
          <div className="flex items-center gap-3">
            <span className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[10px] font-mono text-yellow-500">WASD</span>
            <span className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Movement</span>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <span className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[10px] font-mono text-yellow-500">SETAS</span>
            <span className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Controle</span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex flex-col items-end">
             <span className="text-[9px] text-slate-500 uppercase font-black tracking-tight">Power-Up Energy</span>
             <div className="h-2 w-48 bg-slate-800 rounded-full overflow-hidden border border-slate-700 mt-1">
                <motion.div 
                  className="h-full bg-yellow-500"
                  animate={{ width: `${remainingPower}%` }}
                  transition={{ type: 'tween', ease: 'linear' }}
                />
             </div>
          </div>
          <span className="text-[10px] text-slate-400 uppercase font-bold">Stamina</span>
        </div>

        <div className="text-right flex flex-col justify-center">
          <span className="text-[10px] text-slate-600 font-mono tracking-widest leading-none">ARCADE-SYS v4.0.2</span>
          <span className="text-[9px] text-slate-700 font-mono tracking-tighter uppercase">Donkey_Esc_01</span>
        </div>
      </footer>

      {/* Mobile Input (Touch only) */}
      <div className="md:hidden fixed bottom-20 left-1/2 -translate-x-1/2 grid grid-cols-3 gap-2 opacity-40 z-30 pointer-events-auto">
          <div />
          <button className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center border border-slate-600" onPointerDown={() => setDonkey(p => ({ ...p, nextDir: 'UP' }))}>
             <ArrowUp className="w-5 h-5 text-yellow-500" />
          </button>
          <div />
          <button className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center border border-slate-600" onPointerDown={() => setDonkey(p => ({ ...p, nextDir: 'LEFT' }))}>
             <ArrowLeft className="w-5 h-5 text-yellow-500" />
          </button>
          <button className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center border border-slate-600" onPointerDown={() => setDonkey(p => ({ ...p, nextDir: 'DOWN' }))}>
             <ArrowDown className="w-5 h-5 text-yellow-500" />
          </button>
          <button className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center border border-slate-600" onPointerDown={() => setDonkey(p => ({ ...p, nextDir: 'RIGHT' }))}>
             <ArrowRight className="w-5 h-5 text-yellow-500" />
          </button>
      </div>
    </div>
  );
}
