/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Trophy, AlertTriangle, RefreshCw, Globe } from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Constants ---
const TARGET_SCORE_PER_ROUND = 500;
const EXPLOSION_RADIUS_MAX = 70;
const EXPLOSION_SPEED = 2;
const MISSILE_SPEED = 15;

// --- Types ---
type Difficulty = 'SIMPLE' | 'HARD' | 'HELL';
type GameState = 'INTRO' | 'DIFFICULTY_SELECT' | 'PLAYING' | 'ROUND_END' | 'WON' | 'LOST';
type Language = 'en' | 'zh';

const DIFFICULTY_SETTINGS = {
  SIMPLE: { spawnRate: 0.01, speedMult: 0.7, rocketsPerRound: 15 },
  HARD: { spawnRate: 0.02, speedMult: 1.0, rocketsPerRound: 25 },
  HELL: { spawnRate: 0.04, speedMult: 1.5, rocketsPerRound: 40 }
};

interface Star {
  x: number;
  y: number;
  size: number;
  blink: number;
}

interface Point {
  x: number;
  y: number;
}

class Explosion {
  x: number;
  y: number;
  radius: number = 0;
  maxRadius: number = EXPLOSION_RADIUS_MAX;
  growing: boolean = true;
  finished: boolean = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  update() {
    if (this.growing) {
      this.radius += EXPLOSION_SPEED;
      if (this.radius >= this.maxRadius) {
        this.growing = false;
      }
    } else {
      this.radius -= EXPLOSION_SPEED;
      if (this.radius <= 0) {
        this.finished = true;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.2, 'rgba(100, 200, 255, 0.8)');
    gradient.addColorStop(0.6, 'rgba(0, 100, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(0, 0, 100, 0)');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.restore();
  }
}

class Missile {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  speed: number = MISSILE_SPEED;
  finished: boolean = false;
  angle: number;

  constructor(startX: number, startY: number, targetX: number, targetY: number) {
    this.startX = startX;
    this.startY = startY;
    this.targetX = targetX;
    this.targetY = targetY;
    this.currentX = startX;
    this.currentY = startY;
    this.angle = Math.atan2(targetY - startY, targetX - startX);
  }

  update() {
    const dx = this.targetX - this.currentX;
    const dy = this.targetY - this.currentY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < this.speed) {
      this.currentX = this.targetX;
      this.currentY = this.targetY;
      this.finished = true;
    } else {
      this.currentX += Math.cos(this.angle) * this.speed;
      this.currentY += Math.sin(this.angle) * this.speed;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    // Beam effect
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#00ffff';
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.currentX, this.currentY);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Target X
    ctx.beginPath();
    ctx.arc(this.targetX, this.targetY, 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
    ctx.stroke();
  }
}

class Rocket {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  angle: number;
  finished: boolean = false;
  destroyed: boolean = false;
  segments: Point[] = [];

  constructor(canvasWidth: number, canvasHeight: number, targets: Point[], speedMult: number) {
    this.x = Math.random() * canvasWidth;
    this.y = -20;
    const target = targets[Math.floor(Math.random() * targets.length)];
    this.targetX = target.x;
    this.targetY = target.y;
    this.speed = (1 + Math.random() * 1.5) * speedMult;
    this.angle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
    for(let i=0; i<5; i++) this.segments.push({x: this.x, y: this.y});
  }

  update() {
    this.segments.unshift({x: this.x, y: this.y});
    this.segments.pop();
    
    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;

    if (this.y >= this.targetY) {
      this.finished = true;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    // Draw "Dragon" (Snake-like)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    this.segments.forEach((s, i) => {
      ctx.lineTo(s.x, s.y);
    });
    ctx.strokeStyle = '#ff3300';
    ctx.lineWidth = 6 - 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    
    // Head
    ctx.fillStyle = '#ff0000';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
    ctx.fill();
    
    // Eyes
    ctx.fillStyle = '#ffff00';
    ctx.beginPath();
    ctx.arc(this.x + Math.cos(this.angle+0.5)*3, this.y + Math.sin(this.angle+0.5)*3, 1.5, 0, Math.PI * 2);
    ctx.arc(this.x + Math.cos(this.angle-0.5)*3, this.y + Math.sin(this.angle-0.5)*3, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

interface Building {
  x: number;
  y: number;
  width: number;
  height: number;
  destroyed: boolean;
  type: 'CITY' | 'BATTERY';
  ammo?: number;
  maxAmmo?: number;
}

const TRANSLATIONS = {
  en: {
    title: "NOVA DEFENSE: ZERO VS BELIAL",
    start: "ENTER BATTLE",
    score: "SCORE",
    ammo: "BEAM ENERGY",
    win: "VICTORY",
    lose: "REMATCH",
    restart: "RETRY",
    instructions: "Zero, protect the cities from Belial's dragons!",
    pointsToWin: "Defeat the darkness.",
    left: "ZERO-L",
    mid: "ZERO-M",
    right: "ZERO-R",
    difficulty: "SELECT DIFFICULTY",
    simple: "SIMPLE",
    hard: "HARD",
    hell: "HELL",
    round: "ROUND",
    continue: "CONTINUE",
    exit: "EXIT",
    roundCleared: "ROUND CLEARED!"
  },
  zh: {
    title: "新星防御：赛罗 vs 贝利亚",
    start: "进入战斗",
    score: "得分",
    ammo: "光线能量",
    win: "胜利",
    lose: "再战",
    restart: "重试",
    instructions: "赛罗，阻止贝利亚的魔龙摧毁城市！",
    pointsToWin: "驱散黑暗。",
    left: "赛罗-左",
    mid: "赛罗-中",
    right: "赛罗-右",
    difficulty: "选择难度",
    simple: "简单",
    hard: "困难",
    hell: "地狱",
    round: "回合",
    continue: "继续战斗",
    exit: "退出游戏",
    roundCleared: "回合通关！"
  }
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>('INTRO');
  const [difficulty, setDifficulty] = useState<Difficulty>('HARD');
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [lang, setLang] = useState<Language>('zh');
  const [ammo, setAmmo] = useState({ left: 20, mid: 40, right: 20 });
  
  const gameLoopRef = useRef<number>(null);
  const rocketsRef = useRef<Rocket[]>([]);
  const missilesRef = useRef<Missile[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const buildingsRef = useRef<Building[]>([]);
  const starsRef = useRef<Star[]>([]);
  const rocketsSpawnedInRound = useRef(0);

  const t = TRANSLATIONS[lang];

  const initStars = (width: number, height: number) => {
    const s: Star[] = [];
    for(let i=0; i<150; i++) {
      s.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2,
        blink: Math.random()
      });
    }
    starsRef.current = s;
  };

  const initBuildings = useCallback((width: number, height: number) => {
    const groundY = height - 40;
    const b: Building[] = [];
    
    // Batteries (Ultraman Zero positions)
    b.push({ x: 60, y: groundY, width: 40, height: 60, destroyed: false, type: 'BATTERY', ammo: 20, maxAmmo: 20 });
    b.push({ x: width / 2, y: groundY, width: 50, height: 80, destroyed: false, type: 'BATTERY', ammo: 40, maxAmmo: 40 });
    b.push({ x: width - 60, y: groundY, width: 40, height: 60, destroyed: false, type: 'BATTERY', ammo: 20, maxAmmo: 20 });

    // Cities
    const cityWidth = 30;
    const spacing = (width - 240) / 7;
    for (let i = 0; i < 6; i++) {
      const x = 120 + i * spacing + (i > 2 ? 60 : 0);
      b.push({ x, y: groundY, width: cityWidth, height: 20 + Math.random() * 30, destroyed: false, type: 'CITY' });
    }
    
    buildingsRef.current = b;
  }, []);

  const selectDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    setGameState('PLAYING');
    startRound(1);
  };

  const startRound = (r: number) => {
    setRound(r);
    rocketsSpawnedInRound.current = 0;
    rocketsRef.current = [];
    missilesRef.current = [];
    explosionsRef.current = [];
    
    // Replenish ammo
    buildingsRef.current.forEach(b => {
      if (b.type === 'BATTERY' && !b.destroyed) {
        b.ammo = b.maxAmmo;
      }
    });
    setAmmo({
      left: buildingsRef.current[0].ammo || 0,
      mid: buildingsRef.current[1].ammo || 0,
      right: buildingsRef.current[2].ammo || 0
    });
  };

  const handleCanvasClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (gameState !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const batteries = buildingsRef.current.filter(b => b.type === 'BATTERY' && !b.destroyed && (b.ammo || 0) > 0);
    if (batteries.length === 0) return;

    let bestBattery = batteries[0];
    let minDist = Infinity;
    batteries.forEach(b => {
      const d = Math.abs(b.x - x);
      if (d < minDist) {
        minDist = d;
        bestBattery = b;
      }
    });

    bestBattery.ammo! -= 1;
    setAmmo({
      left: buildingsRef.current[0].ammo || 0,
      mid: buildingsRef.current[1].ammo || 0,
      right: buildingsRef.current[2].ammo || 0
    });

    missilesRef.current.push(new Missile(bestBattery.x, bestBattery.y - bestBattery.height, x, y));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initStars(canvas.width, canvas.height);
      initBuildings(canvas.width, canvas.height);
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [initBuildings]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let introTimer = 0;

    const update = () => {
      if (gameState === 'INTRO') {
        introTimer += 0.016;
        if (introTimer > 3) setGameState('DIFFICULTY_SELECT');
        return;
      }

      if (gameState !== 'PLAYING') return;

      const settings = DIFFICULTY_SETTINGS[difficulty];

      // Spawn rockets
      if (rocketsSpawnedInRound.current < settings.rocketsPerRound) {
        if (Math.random() < settings.spawnRate) {
          const activeTargets = buildingsRef.current.filter(b => !b.destroyed);
          if (activeTargets.length > 0) {
            rocketsRef.current.push(new Rocket(canvas.width, canvas.height, activeTargets, settings.speedMult));
            rocketsSpawnedInRound.current++;
          }
        }
      } else if (rocketsRef.current.length === 0 && explosionsRef.current.length === 0) {
        // Round cleared
        setGameState('ROUND_END');
      }

      // Update missiles
      missilesRef.current.forEach(m => {
        m.update();
        if (m.finished) {
          explosionsRef.current.push(new Explosion(m.targetX, m.targetY));
        }
      });
      missilesRef.current = missilesRef.current.filter(m => !m.finished);

      // Update explosions
      explosionsRef.current.forEach(e => e.update());
      explosionsRef.current = explosionsRef.current.filter(e => !e.finished);

      // Update rockets
      rocketsRef.current.forEach(r => {
        r.update();
        explosionsRef.current.forEach(e => {
          const dx = r.x - e.x;
          const dy = r.y - e.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < e.radius) {
            r.destroyed = true;
            r.finished = true;
            setScore(s => {
              const newScore = s + 20;
              if (newScore >= TARGET_SCORE_PER_ROUND * round) {
                setGameState('WON');
                confetti({
                  particleCount: 150,
                  spread: 70,
                  origin: { y: 0.6 }
                });
              }
              return newScore;
            });
          }
        });

        if (r.finished && !r.destroyed) {
          explosionsRef.current.push(new Explosion(r.x, r.y));
          buildingsRef.current.forEach(b => {
            const dx = r.x - b.x;
            const dy = r.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 40) b.destroyed = true;
          });

          const batteries = buildingsRef.current.filter(b => b.type === 'BATTERY' && !b.destroyed);
          if (batteries.length === 0) setGameState('LOST');
        }
      });
      rocketsRef.current = rocketsRef.current.filter(r => !r.finished);
    };

    const draw = () => {
      // Starry Background
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, '#000022');
      gradient.addColorStop(0.5, '#0a001a');
      gradient.addColorStop(1, '#1a0033');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      starsRef.current.forEach(s => {
        const opacity = 0.3 + Math.abs(Math.sin(Date.now() * 0.001 + s.blink)) * 0.7;
        ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      });

      if (gameState === 'INTRO') {
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        
        // Zero Beam (Blue)
        ctx.save();
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#00ffff';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(centerX - 300, centerY);
        ctx.lineTo(centerX, centerY);
        ctx.stroke();
        ctx.restore();

        // Belial Beam (Red/Purple)
        ctx.save();
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#ff0000';
        ctx.strokeStyle = '#ff00ff';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(centerX + 300, centerY);
        ctx.lineTo(centerX, centerY);
        ctx.stroke();
        ctx.restore();

        // Clash Effect
        const clashSize = 50 + Math.sin(Date.now() * 0.05) * 20;
        const clashGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, clashSize);
        clashGrad.addColorStop(0, '#fff');
        clashGrad.addColorStop(0.5, '#00ffff');
        clashGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = clashGrad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, clashSize, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 60px italic';
        ctx.textAlign = 'center';
        ctx.fillText(t.title, centerX, centerY - 100);
        return;
      }

      // Ground
      ctx.fillStyle = '#111';
      ctx.fillRect(0, canvas.height - 40, canvas.width, 40);

      // Buildings (Ultraman Zero / Cities)
      buildingsRef.current.forEach(b => {
        if (b.destroyed) {
          // Light particles effect for destroyed Zero
          if (b.type === 'BATTERY') {
            for(let i=0; i<5; i++) {
              ctx.fillStyle = 'rgba(0, 255, 255, 0.5)';
              ctx.beginPath();
              ctx.arc(b.x + (Math.random()-0.5)*40, b.y - Math.random()*40, 2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.fillStyle = '#333';
          ctx.fillRect(b.x - b.width / 2, b.y - 5, b.width, 5);
        } else {
          if (b.type === 'BATTERY') {
            // Stylized Ultraman Zero
            ctx.save();
            ctx.translate(b.x, b.y - b.height);
            // Body
            ctx.fillStyle = '#ccc';
            ctx.fillRect(-10, 0, 20, b.height);
            // Red details
            ctx.fillStyle = '#f00';
            ctx.fillRect(-10, 10, 5, 20);
            ctx.fillRect(5, 10, 5, 20);
            // Head
            ctx.fillStyle = '#ccc';
            ctx.beginPath();
            ctx.ellipse(0, 0, 15, 20, 0, 0, Math.PI * 2);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#ff0';
            ctx.beginPath();
            ctx.ellipse(-7, -5, 5, 8, 0.3, 0, Math.PI * 2);
            ctx.ellipse(7, -5, 5, 8, -0.3, 0, Math.PI * 2);
            ctx.fill();
            // Color timer
            ctx.fillStyle = '#0cf';
            ctx.beginPath();
            ctx.arc(0, 20, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.fillStyle = '#444';
            ctx.fillRect(b.x - b.width / 2, b.y - b.height, b.width, b.height);
            ctx.fillStyle = '#666';
            for(let i=0; i<3; i++) {
              ctx.fillRect(b.x - b.width/2 + 5, b.y - b.height + 5 + i*10, b.width-10, 5);
            }
          }
        }
      });

      rocketsRef.current.forEach(r => r.draw(ctx));
      missilesRef.current.forEach(m => m.draw(ctx));
      explosionsRef.current.forEach(e => e.draw(ctx));

      if (gameState === 'WON') {
        // Zero destroys Belial
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        ctx.save();
        ctx.shadowBlur = 30;
        ctx.shadowColor = '#00ffff';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.moveTo(0, centerY);
        ctx.lineTo(canvas.width, centerY);
        ctx.stroke();
        ctx.restore();
        
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 100px italic';
        ctx.textAlign = 'center';
        ctx.fillText(t.win, centerX, centerY);
      }

      if (gameState === 'LOST') {
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        ctx.fillStyle = 'rgba(255, 0, 0, 0.2)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.fillStyle = '#f00';
        ctx.font = 'bold 100px italic';
        ctx.textAlign = 'center';
        ctx.fillText(t.lose, centerX, centerY);
      }
    };

    const loop = () => {
      update();
      draw();
      gameLoopRef.current = requestAnimationFrame(loop);
    };

    gameLoopRef.current = requestAnimationFrame(loop);

    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [gameState, score, difficulty, t]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-black font-sans text-white select-none">
      <canvas
        ref={canvasRef}
        onMouseDown={handleCanvasClick}
        onTouchStart={handleCanvasClick}
        className="block w-full h-full cursor-crosshair"
      />

      {/* HUD */}
      {gameState === 'PLAYING' && (
        <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-start pointer-events-none">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-4 py-2 rounded-full border border-white/10">
              <Trophy className="w-4 h-4 text-yellow-500" />
              <span className="text-sm font-mono tracking-wider">{t.score}: {score}</span>
            </div>
            <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 mt-2">
              <span className="text-xs font-mono">{t.round} {round}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 items-end">
            <button 
              onClick={() => setLang(l => l === 'en' ? 'zh' : 'en')}
              className="pointer-events-auto bg-white/10 hover:bg-white/20 p-2 rounded-full transition-colors border border-white/10"
            >
              <Globe className="w-4 h-4" />
            </button>
            
            <div className="flex gap-2">
              {[
                { label: t.left, val: ammo.left, max: 20 },
                { label: t.mid, val: ammo.mid, max: 40 },
                { label: t.right, val: ammo.right, max: 20 }
              ].map((b, i) => (
                <div key={i} className="bg-black/40 backdrop-blur-md p-2 rounded-lg border border-white/10 flex flex-col items-center min-w-[60px]">
                  <span className="text-[9px] opacity-50 uppercase whitespace-nowrap">{b.label}</span>
                  <span className={`text-sm font-mono font-bold ${b.val === 0 ? 'text-red-500 animate-pulse' : 'text-cyan-400'}`}>
                    {b.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Screens */}
      <AnimatePresence mode="wait">
        {gameState === 'DIFFICULTY_SELECT' && (
          <motion.div
            key="diff"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <div className="max-w-md w-full p-8 text-center">
              <h1 className="text-3xl font-black mb-8 italic tracking-widest">{t.difficulty}</h1>
              <div className="flex flex-col gap-4">
                {(['SIMPLE', 'HARD', 'HELL'] as Difficulty[]).map(d => (
                  <button
                    key={d}
                    onClick={() => selectDifficulty(d)}
                    className={`py-4 rounded-xl font-bold text-xl transition-all border ${
                      d === 'SIMPLE' ? 'bg-green-600/20 border-green-500 hover:bg-green-600/40' :
                      d === 'HARD' ? 'bg-blue-600/20 border-blue-500 hover:bg-blue-600/40' :
                      'bg-red-600/20 border-red-500 hover:bg-red-600/40'
                    }`}
                  >
                    {t[d.toLowerCase() as keyof typeof t]}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'ROUND_END' && (
          <motion.div
            key="round-end"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <div className="max-w-md w-full p-8 text-center bg-zinc-900 rounded-3xl border border-white/10">
              <h1 className="text-3xl font-black mb-4 text-cyan-400 italic">{t.roundCleared}</h1>
              <p className="text-zinc-400 mb-8">{t.score}: {score}</p>
              <div className="flex flex-col gap-4">
                <button
                  onClick={() => {
                    setGameState('PLAYING');
                    startRound(round + 1);
                  }}
                  className="py-4 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-lg transition-all"
                >
                  {t.continue}
                </button>
                <button
                  onClick={() => setGameState('INTRO')}
                  className="py-4 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-bold text-lg transition-all border border-white/10"
                >
                  {t.exit}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {(gameState === 'WON' || gameState === 'LOST') && (
          <motion.div
            key="end"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 pointer-events-none"
          >
            <button
              onClick={() => setGameState('INTRO')}
              className="pointer-events-auto py-4 px-12 bg-white text-black rounded-full font-black text-2xl hover:scale-110 transition-transform shadow-2xl"
            >
              {gameState === 'WON' ? t.restart : t.lose}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
