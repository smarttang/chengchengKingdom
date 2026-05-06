import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function generateRound(level: number): { numbers: number[]; sorted: number[] } {
  const count = Math.min(5 + Math.floor(level / 3), 8)
  const max = level < 3 ? 20 : level < 6 ? 50 : 100
  const set = new Set<number>()
  while (set.size < count) {
    set.add(Math.floor(Math.random() * max) + 1)
  }
  const sorted = [...set].sort((a, b) => a - b)
  return { numbers: shuffle(sorted), sorted }
}

interface SortGameProps {
  onBack: () => void
}

export function SortGame({ onBack }: SortGameProps) {
  const { battleComplete } = useGameStore()
  const [level, setLevel] = useState(1)
  const [round, setRound] = useState(() => generateRound(1))
  const [userOrder, setUserOrder] = useState<number[]>([])
  const [pickedSet, setPickedSet] = useState<Set<number>>(() => new Set())
  const [score, setScore] = useState(0)
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null)
  const [gameOver, setGameOver] = useState(false)
  const [earned, setEarned] = useState<number | null>(null)
  const [roundComplete, setRoundComplete] = useState(false)

  const pickNumber = useCallback((num: number) => {
    if (pickedSet.has(num)) return
    const nextIdx = userOrder.length
    const expected = round.sorted[nextIdx]

    if (num === expected) {
      const newOrder = [...userOrder, num]
      setUserOrder(newOrder)
      setPickedSet(prev => new Set(prev).add(num))
      setFeedback('correct')

      if (newOrder.length === round.sorted.length) {
        setScore((s) => s + level)
        setRoundComplete(true)
      }
    } else {
      setFeedback('wrong')
    }
    setTimeout(() => setFeedback(null), 600)
  }, [userOrder, pickedSet, round, level])

  const nextRound = () => {
    const newLevel = level + 1
    setLevel(newLevel)
    const r = generateRound(newLevel)
    setRound(r)
    setUserOrder([])
    setPickedSet(new Set())
    setRoundComplete(false)
  }

  const finish = useCallback(async () => {
    setGameOver(true)
    const r = await battleComplete(score, 0, true)
    setEarned(r.goldEarned)
  }, [score, battleComplete])

  const undoLast = () => {
    if (userOrder.length === 0) return
    const last = userOrder[userOrder.length - 1]
    setUserOrder(userOrder.slice(0, -1))
    setPickedSet(prev => { const s = new Set(prev); s.delete(last); return s })
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-b from-[#1a3a2a] to-[#1e3a5f]">
      <header className="flex items-center justify-between px-4 py-3 bg-[#2c4a5e] border-b-2 border-emerald-600/40 shrink-0">
        <motion.button onClick={onBack} className="font-game text-lg px-4 py-2 rounded-xl bg-white/10 text-emerald-200" whileTap={{ scale: 0.95 }}>
          ← 返回
        </motion.button>
        <div className="font-game text-lg text-emerald-300">数字排序</div>
        <div className="font-game text-sm text-white/60">第{level}关 · 得分{score}</div>
      </header>

      <p className="font-game text-center text-white/80 text-sm py-2">
        按从小到大的顺序点击数字
      </p>

      <AnimatePresence>
        {feedback && (
          <motion.div
            className={`text-center font-game text-2xl py-1 ${feedback === 'correct' ? 'text-green-400' : 'text-red-400'}`}
            initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1.2, opacity: 1 }} exit={{ opacity: 0 }}
          >
            {feedback === 'correct' ? '对了！' : '不对哦'}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-4">
        {/* 已排好的 */}
        <div>
          <p className="font-game text-white/60 text-xs text-center mb-2">已排好</p>
          <div className="flex flex-wrap justify-center gap-2 min-h-[56px]">
            {userOrder.map((num, i) => (
              <motion.div
                key={`done-${i}`}
                className="w-14 h-14 rounded-xl bg-emerald-600/40 border-2 border-emerald-400/60 flex items-center justify-center font-game text-xl text-emerald-200"
                initial={{ scale: 0 }} animate={{ scale: 1 }}
              >
                {num}
              </motion.div>
            ))}
            {userOrder.length === 0 && (
              <div className="font-game text-white/30 text-sm flex items-center">请从下方选择最小的数字</div>
            )}
          </div>
        </div>

        {/* 待选：卡片位置不变，选中的变为不可点击 */}
        <div>
          <p className="font-game text-white/60 text-xs text-center mb-2">待选数字</p>
          <div className="flex flex-wrap justify-center gap-3">
            {round.numbers.map((num, i) => {
              const picked = pickedSet.has(num)
              return (
                <motion.button
                  key={`rem-${i}-${num}`}
                  type="button"
                  className={`w-16 h-16 rounded-xl border-2 font-game text-2xl ${picked ? 'bg-white/5 border-white/10 text-white/40 cursor-default' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'}`}
                  whileHover={picked ? undefined : { scale: 1.05 }}
                  whileTap={picked ? undefined : { scale: 0.95 }}
                  onClick={() => !picked && pickNumber(num)}
                  disabled={picked}
                >
                  {num}
                </motion.button>
              )
            })}
          </div>
        </div>

        <div className="flex gap-3">
          <motion.button
            className="font-game px-5 py-2 rounded-xl bg-white/10 text-white/70 border border-white/20"
            whileTap={{ scale: 0.97 }}
            onClick={undoLast}
          >
            撤回
          </motion.button>
          <motion.button
            className="font-game px-5 py-2 rounded-xl bg-amber-500/80 text-white border border-amber-400"
            whileTap={{ scale: 0.97 }}
            onClick={finish}
          >
            结束 · 领金币
          </motion.button>
        </div>
      </div>

      {/* 过关弹窗 */}
      <AnimatePresence>
        {roundComplete && !gameOver && (
          <motion.div className="fixed inset-0 bg-black/60 flex items-center justify-center p-6" style={{ zIndex: 600 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-emerald-500/50 p-8 max-w-sm w-full text-center"
              initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
              <h2 className="font-game text-2xl text-emerald-300 mb-2">第{level}关通过！</h2>
              <p className="text-white/70 mb-4">下一关数字更多更大哦</p>
              <motion.button className="font-game w-full py-3 rounded-xl bg-emerald-500 text-white text-lg"
                whileTap={{ scale: 0.98 }} onClick={nextRound}>
                下一关
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 结算 */}
      <AnimatePresence>
        {gameOver && (
          <motion.div className="fixed inset-0 bg-black/70 flex items-center justify-center p-6" style={{ zIndex: 600 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-8 max-w-sm w-full text-center"
              initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
              <h2 className="font-game text-2xl text-amber-300 mb-4">排序结束！</h2>
              <p className="text-lg text-white/80 mb-1">通过了 {level} 关</p>
              {earned !== null && <p className="text-2xl text-green-400 mb-4">获得 🪙 {earned} 金币</p>}
              <motion.button className="font-game w-full py-3 rounded-xl bg-white/20 text-white"
                whileTap={{ scale: 0.98 }} onClick={onBack}>
                返回
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
