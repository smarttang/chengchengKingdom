import { useState, useCallback, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

const GRID = 5

type GameMode = 'add' | 'sub' | 'mul' | 'div'

const MODE_CONFIG: Record<GameMode, { label: string; emoji: string; desc: string; target: number; gridMax: number }> = {
  add: { label: '凑十消除', emoji: '➕', desc: '选数字加起来等于 10', target: 10, gridMax: 9 },
  sub: { label: '减法挑战', emoji: '➖', desc: '选两个数字，大减小等于 5', target: 5, gridMax: 9 },
  mul: { label: '乘法达人', emoji: '✖️', desc: '选两个相邻数字，乘积等于目标', target: 0, gridMax: 9 },
  div: { label: '除法高手', emoji: '➗', desc: '选两个相邻数字，大÷小整除', target: 0, gridMax: 12 },
}

function genGrid(max: number): number[][] {
  return Array.from({ length: GRID }, () => Array.from({ length: GRID }, () => Math.floor(Math.random() * max) + 1))
}

const MUL_TARGETS = [6, 8, 10, 12, 15, 16, 18, 20, 24]
const DIV_TARGETS = [2, 3, 4, 5, 6]

interface BattleViewProps { onBack: () => void }

export function BattleView({ onBack }: BattleViewProps) {
  const { battleComplete } = useGameStore()
  const [mode, setMode] = useState<GameMode | null>(null)
  const [grid, setGrid] = useState<number[][]>(() => genGrid(9))
  const [path, setPath] = useState<[number, number][]>([])
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [monsterHp, setMonsterHp] = useState(100)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [gameOver, setGameOver] = useState(false)
  const [earned, setEarned] = useState<number | null>(null)
  const [mulTarget, setMulTarget] = useState(() => MUL_TARGETS[Math.floor(Math.random() * MUL_TARGETS.length)])
  const [divTarget, setDivTarget] = useState(() => DIV_TARGETS[Math.floor(Math.random() * DIV_TARGETS.length)])

  // Swipe tracking
  const swipeStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const pathSet = useMemo(() => new Set(path.map(([r, c]) => `${r},${c}`)), [path])

  const currentTarget = mode === 'mul' ? mulTarget : mode === 'div' ? divTarget : MODE_CONFIG[mode ?? 'add'].target

  const isValidCommit = useCallback((p: [number, number][]): boolean => {
    if (p.length === 0) return false
    const vals = p.map(([r, c]) => grid[r][c])
    if (mode === 'add') {
      return vals.reduce((a, b) => a + b, 0) === 10
    } else if (mode === 'sub') {
      if (vals.length !== 2) return false
      return Math.abs(vals[0] - vals[1]) === 5
    } else if (mode === 'mul') {
      if (vals.length !== 2) return false
      return vals[0] * vals[1] === mulTarget
    } else if (mode === 'div') {
      if (vals.length !== 2) return false
      const [a, b] = vals[0] >= vals[1] ? [vals[0], vals[1]] : [vals[1], vals[0]]
      return b > 0 && a % b === 0 && a / b === divTarget
    }
    return false
  }, [grid, mode, mulTarget, divTarget])

  const commitPath = useCallback((p: [number, number][]) => {
    if (!isValidCommit(p)) { setPath([]); return }
    setScore(s => s + p.length * 2)
    setCombo(c => c + 1)
    setMonsterHp(h => Math.max(0, h - 12))
    setFeedback(combo >= 2 ? '太棒了！' : '正确！')

    const rm = new Set(p.map(([r, c]) => `${r},${c}`))
    setRemoved(rm)
    setPath([])

    const max = MODE_CONFIG[mode ?? 'add'].gridMax
    setTimeout(() => {
      setGrid(g => g.map((row, r) => row.map((v, c) => rm.has(`${r},${c}`) ? Math.floor(Math.random() * max) + 1 : v)))
      setRemoved(new Set())
      setFeedback(null)
      if (mode === 'mul') setMulTarget(MUL_TARGETS[Math.floor(Math.random() * MUL_TARGETS.length)])
      if (mode === 'div') setDivTarget(DIV_TARGETS[Math.floor(Math.random() * DIV_TARGETS.length)])
    }, 350)
  }, [isValidCommit, combo, mode])

  const isAdjacent = (a: [number, number], b: [number, number]) =>
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1

  const addToPath = useCallback((r: number, c: number) => {
    const idx = path.findIndex(([pr, pc]) => pr === r && pc === c)
    if (idx !== -1) {
      setPath(idx === 0 ? [] : path.slice(0, idx + 1))
      return
    }
    if (path.length === 0) { setPath([[r, c]]); return }
    if (!isAdjacent(path[path.length - 1], [r, c])) return

    if (mode === 'sub' || mode === 'mul' || mode === 'div') {
      if (path.length >= 2) return
      const np: [number, number][] = [...path, [r, c]]
      setPath(np)
      if (isValidCommit(np)) commitPath(np)
      return
    }

    // Addition mode: path can be longer
    const np: [number, number][] = [...path, [r, c]]
    const sum = np.reduce((s, [pr, pc]) => s + grid[pr][pc], 0)
    if (sum > 10) return
    setPath(np)
    if (sum === 10) commitPath(np)
  }, [path, grid, mode, isValidCommit, commitPath])

  // Swipe handling
  const handlePointerDown = (r: number, c: number, e: React.PointerEvent) => {
    swipeStartRef.current = { r, c, x: e.clientX, y: e.clientY }
    addToPath(r, c)
  }

  const handlePointerUp = () => {
    swipeStartRef.current = null
  }

  const handlePointerEnter = (r: number, c: number) => {
    if (swipeStartRef.current && !pathSet.has(`${r},${c}`)) {
      addToPath(r, c)
    }
  }

  const startGame = (m: GameMode) => {
    const max = MODE_CONFIG[m].gridMax
    setMode(m)
    setGrid(genGrid(max))
    setPath([])
    setScore(0)
    setCombo(0)
    setMonsterHp(100)
    setGameOver(false)
    setEarned(null)
  }

  const finishBattle = useCallback(async () => {
    setGameOver(true)
    const result = await battleComplete(score, currentTarget, monsterHp <= 0)
    setEarned(result.goldEarned)
  }, [score, monsterHp, currentTarget, battleComplete])

  // Mode selection screen
  if (!mode) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-gradient-to-b from-[#1e3a5f] to-[#0f172a] p-4">
        <h1 className="font-game text-2xl sm:text-3xl text-amber-300 mb-6">选择游戏模式</h1>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full max-w-md">
          {(Object.entries(MODE_CONFIG) as [GameMode, typeof MODE_CONFIG['add']][]).map(([key, cfg]) => (
            <motion.button key={key}
              className="flex flex-col items-center gap-2 p-4 sm:p-5 rounded-2xl bg-white/10 border-2 border-white/20 hover:border-amber-400/60 active:bg-white/20"
              whileTap={{ scale: 0.95 }}
              onClick={() => startGame(key)}>
              <span className="text-3xl sm:text-4xl">{cfg.emoji}</span>
              <span className="font-game text-white text-sm sm:text-base">{cfg.label}</span>
              <span className="text-white/50 text-xs">{cfg.desc}</span>
            </motion.button>
          ))}
        </div>
        <motion.button className="font-game mt-8 px-6 py-2 rounded-xl bg-white/10 text-white/60 text-sm"
          whileTap={{ scale: 0.97 }} onClick={onBack}>
          ← 返回基地
        </motion.button>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-b from-[#1e3a5f] via-[#2c4a5e]/30 to-[#0f172a]">
      <header className="flex items-center justify-between px-3 py-2 sm:px-4 sm:py-3 bg-[#1e3a5f]/80 border-b border-white/10 shrink-0">
        <motion.button onClick={onBack} className="font-game text-sm sm:text-lg px-3 py-1.5 rounded-xl bg-white/10 text-amber-200" whileTap={{ scale: 0.95 }}>
          返回
        </motion.button>
        <div className="font-game text-base sm:text-lg text-amber-300">得分: {score}</div>
        <div className="font-game text-xs sm:text-base text-white/70">
          {mode === 'add' && '目标: 凑 10'}
          {mode === 'sub' && '目标: 差为 5'}
          {mode === 'mul' && `目标: 积为 ${mulTarget}`}
          {mode === 'div' && `目标: 商为 ${divTarget}`}
        </div>
      </header>

      <div className="px-3 sm:px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xl sm:text-2xl">👾</span>
          <div className="flex-1 h-5 sm:h-6 rounded-full bg-black/30 overflow-hidden border border-white/20">
            <motion.div className="h-full bg-gradient-to-r from-red-500 to-orange-500 rounded-full"
              animate={{ width: `${monsterHp}%` }} transition={{ duration: 0.3 }} />
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-4">
        <AnimatePresence>
          {feedback && (
            <motion.p key={feedback} className="font-game text-xl sm:text-2xl text-amber-400 mb-2"
              initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1.2, opacity: 1 }} exit={{ opacity: 0 }}>
              {feedback}
            </motion.p>
          )}
        </AnimatePresence>

        <div ref={gridRef}
          className="grid gap-1.5 sm:gap-2 p-2 sm:p-3 rounded-2xl bg-[#1e3a5f]/50 border-2 border-white/20 touch-none select-none"
          style={{ gridTemplateColumns: `repeat(${GRID}, 1fr)` }}
          onPointerUp={handlePointerUp} onPointerLeave={handlePointerUp}>
          {grid.map((row, r) =>
            row.map((val, c) => {
              const inPath = pathSet.has(`${r},${c}`)
              const isRm = removed.has(`${r},${c}`)
              return (
                <motion.div key={`${r}-${c}`}
                  className="font-game text-lg sm:text-2xl w-11 h-11 sm:w-14 sm:h-14 rounded-xl border-2 flex items-center justify-center cursor-pointer"
                  style={{
                    background: isRm ? 'transparent' : inPath ? 'linear-gradient(135deg, #38bdf8, #818cf8)' : 'rgba(30,58,95,0.8)',
                    borderColor: inPath ? '#38bdf8' : 'rgba(255,255,255,0.15)',
                  }}
                  onPointerDown={(e) => handlePointerDown(r, c, e)}
                  onPointerEnter={() => handlePointerEnter(r, c)}
                  animate={isRm ? { scale: 0, opacity: 0 } : {}}
                  transition={{ duration: 0.2 }}>
                  {!isRm && val}
                </motion.div>
              )
            })
          )}
        </div>

        <p className="mt-3 text-white/60 text-xs sm:text-sm font-game">
          {mode === 'add' && `当前总和: ${path.reduce((s, [r, c]) => s + grid[r][c], 0)}`}
          {mode === 'sub' && path.length === 2 && `差: ${Math.abs(grid[path[0][0]][path[0][1]] - grid[path[1][0]][path[1][1]])}`}
          {mode === 'mul' && path.length === 2 && `积: ${grid[path[0][0]][path[0][1]] * grid[path[1][0]][path[1][1]]}`}
          {mode === 'div' && path.length === 2 && (() => {
            const a = grid[path[0][0]][path[0][1]], b = grid[path[1][0]][path[1][1]]
            const [big, small] = a >= b ? [a, b] : [b, a]
            return small > 0 ? `商: ${big}÷${small}=${big / small}` : ''
          })()}
          {' '}<span className="text-white/40">（按住滑动可连选）</span>
        </p>

        <motion.button className="font-game mt-4 sm:mt-6 px-6 sm:px-8 py-3 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-base sm:text-xl"
          whileTap={{ scale: 0.95 }} onClick={finishBattle}>
          结束 · 领取金币
        </motion.button>
      </div>

      <AnimatePresence>
        {gameOver && (
          <motion.div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-[#1e3a5f] rounded-3xl border-2 border-amber-500/50 p-6 sm:p-8 max-w-sm w-full text-center"
              initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
              <h2 className="font-game text-xl sm:text-2xl text-amber-300 mb-4">游戏结束！</h2>
              <p className="text-lg sm:text-xl text-white mb-2">得分: {score}</p>
              {earned !== null && <p className="text-xl sm:text-2xl text-green-400 mb-6">获得 🪙 {earned} 金币</p>}
              <motion.button className="font-game w-full py-3 sm:py-4 rounded-xl bg-amber-500 text-white text-base sm:text-lg"
                whileTap={{ scale: 0.98 }} onClick={onBack}>
                返回基地
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
