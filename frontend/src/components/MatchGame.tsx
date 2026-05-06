import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

// 一年级常见的看图识字题库
const WORD_POOL = [
  { emoji: '🌞', word: '太阳' },
  { emoji: '🌙', word: '月亮' },
  { emoji: '⭐', word: '星星' },
  { emoji: '🌈', word: '彩虹' },
  { emoji: '🌲', word: '大树' },
  { emoji: '🌸', word: '花朵' },
  { emoji: '🐱', word: '小猫' },
  { emoji: '🐶', word: '小狗' },
  { emoji: '🐟', word: '小鱼' },
  { emoji: '🐦', word: '小鸟' },
  { emoji: '🐰', word: '兔子' },
  { emoji: '🐴', word: '马儿' },
  { emoji: '🍎', word: '苹果' },
  { emoji: '🍐', word: '梨子' },
  { emoji: '🍉', word: '西瓜' },
  { emoji: '🍇', word: '葡萄' },
  { emoji: '🏠', word: '房子' },
  { emoji: '🚗', word: '汽车' },
  { emoji: '✈️', word: '飞机' },
  { emoji: '🚢', word: '轮船' },
  { emoji: '📖', word: '书本' },
  { emoji: '🎒', word: '书包' },
  { emoji: '👀', word: '眼睛' },
  { emoji: '👂', word: '耳朵' },
  { emoji: '🦷', word: '牙齿' },
  { emoji: '💧', word: '水滴' },
  { emoji: '🔥', word: '火焰' },
  { emoji: '⛰️', word: '高山' },
  { emoji: '🌊', word: '大海' },
  { emoji: '🌻', word: '向日葵' },
]

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function pickRound(count: number) {
  const picked = shuffle(WORD_POOL).slice(0, count)
  const emojis = shuffle(picked.map((p, i) => ({ id: i, emoji: p.emoji, matched: false })))
  const words = shuffle(picked.map((p, i) => ({ id: i, word: p.word, matched: false })))
  return { picked, emojis, words }
}

interface MatchGameProps {
  onBack: () => void
}

export function MatchGame({ onBack }: MatchGameProps) {
  const { battleComplete } = useGameStore()
  const PAIRS = 6
  const [round, setRound] = useState(() => pickRound(PAIRS))
  const [selectedEmoji, setSelectedEmoji] = useState<number | null>(null)
  const [selectedWord, setSelectedWord] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null)
  const [gameOver, setGameOver] = useState(false)
  const [earned, setEarned] = useState<number | null>(null)

  const checkMatch = useCallback((emojiId: number, wordId: number) => {
    if (emojiId === wordId) {
      setScore((s) => s + 1)
      setFeedback('correct')
      setRound((prev) => ({
        ...prev,
        emojis: prev.emojis.map((e) => e.id === emojiId ? { ...e, matched: true } : e),
        words: prev.words.map((w) => w.id === wordId ? { ...w, matched: true } : w),
      }))
    } else {
      setMistakes((m) => m + 1)
      setFeedback('wrong')
    }
    setSelectedEmoji(null)
    setSelectedWord(null)
    setTimeout(() => setFeedback(null), 800)
  }, [])

  useEffect(() => {
    if (selectedEmoji !== null && selectedWord !== null) {
      checkMatch(selectedEmoji, selectedWord)
    }
  }, [selectedEmoji, selectedWord, checkMatch])

  const allMatched = round.emojis.every((e) => e.matched)

  useEffect(() => {
    if (allMatched && !gameOver) {
      setGameOver(true)
      battleComplete(score, 0, mistakes === 0).then((r) => setEarned(r.goldEarned))
    }
  }, [allMatched, gameOver, score, mistakes, battleComplete])

  const playAgain = () => {
    setRound(pickRound(PAIRS))
    setScore(0)
    setMistakes(0)
    setGameOver(false)
    setEarned(null)
  }

  return (
    <div className="h-screen flex flex-col bg-gradient-to-b from-[#1e3a5f] to-[#2d1b4e]">
      <header className="flex items-center justify-between px-4 py-3 bg-[#2c4a5e] border-b-2 border-amber-600/40 shrink-0">
        <motion.button onClick={onBack} className="font-game text-lg px-4 py-2 rounded-xl bg-white/10 text-amber-200" whileTap={{ scale: 0.95 }}>
          ← 返回
        </motion.button>
        <div className="font-game text-lg text-amber-300">看图识字</div>
        <div className="font-game text-sm text-white/60">对{score} 错{mistakes}</div>
      </header>

      <p className="font-game text-center text-white/80 text-sm py-2">先点图片，再点对应的汉字</p>

      <AnimatePresence>
        {feedback && (
          <motion.div
            className={`text-center font-game text-2xl py-1 ${feedback === 'correct' ? 'text-green-400' : 'text-red-400'}`}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1.2, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {feedback === 'correct' ? '正确！' : '再试试'}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex flex-col items-center justify-center gap-6 p-4 overflow-auto">
        {/* 图片行 */}
        <div>
          <p className="font-game text-white/60 text-xs text-center mb-2">图片</p>
          <div className="flex flex-wrap justify-center gap-3">
            {round.emojis.map((e) => (
              <motion.button
                key={`e-${e.id}`}
                className={`w-16 h-16 rounded-xl border-2 text-3xl flex items-center justify-center ${
                  e.matched
                    ? 'bg-green-600/30 border-green-500/50 opacity-50'
                    : selectedEmoji === e.id
                      ? 'bg-amber-500/40 border-amber-400'
                      : 'bg-white/10 border-white/20'
                }`}
                disabled={e.matched}
                onClick={() => !e.matched && setSelectedEmoji(e.id)}
                whileTap={{ scale: 0.95 }}
              >
                {e.emoji}
              </motion.button>
            ))}
          </div>
        </div>

        {/* 汉字行 */}
        <div>
          <p className="font-game text-white/60 text-xs text-center mb-2">汉字</p>
          <div className="flex flex-wrap justify-center gap-3">
            {round.words.map((w) => (
              <motion.button
                key={`w-${w.id}`}
                className={`px-4 py-3 rounded-xl border-2 font-game text-lg ${
                  w.matched
                    ? 'bg-green-600/30 border-green-500/50 text-green-300 opacity-50'
                    : selectedWord === w.id
                      ? 'bg-amber-500/40 border-amber-400 text-amber-200'
                      : 'bg-white/10 border-white/20 text-white'
                }`}
                disabled={w.matched}
                onClick={() => !w.matched && setSelectedWord(w.id)}
                whileTap={{ scale: 0.95 }}
              >
                {w.word}
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {gameOver && (
          <motion.div className="fixed inset-0 bg-black/70 flex items-center justify-center p-6" style={{ zIndex: 600 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-8 max-w-sm w-full text-center"
              initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
              <h2 className="font-game text-2xl text-amber-300 mb-4">全部配对成功！</h2>
              <p className="text-lg text-white/80 mb-1">错误次数: {mistakes}</p>
              {earned !== null && <p className="text-2xl text-green-400 mb-4">获得 🪙 {earned} 金币</p>}
              <div className="flex gap-3">
                <motion.button className="font-game flex-1 py-3 rounded-xl bg-emerald-500 text-white" whileTap={{ scale: 0.98 }} onClick={playAgain}>
                  再来一局
                </motion.button>
                <motion.button className="font-game flex-1 py-3 rounded-xl bg-white/20 text-white" whileTap={{ scale: 0.98 }} onClick={onBack}>
                  返回
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
