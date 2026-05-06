import { motion } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

interface MainMenuProps {
  onStart: () => void
  onLogout: () => void
}

export function MainMenu({ onStart, onLogout }: MainMenuProps) {
  const { username } = useGameStore()

  return (
    <div className="h-screen flex flex-col items-center justify-center bg-gradient-to-b from-[#1e3a5f] via-[#2c4a5e] to-[#1a3a2a] p-6 overflow-auto">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="text-center mb-4"
      >
        <h1 className="font-game text-5xl md:text-6xl text-amber-300 drop-shadow-lg mb-2">
          诚诚王国
        </h1>
        <p className="text-xl text-white/80 font-game">哇哈哈，我是诚诚大王</p>
      </motion.div>

      <motion.div
        className="w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-2xl mb-6"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <span className="text-5xl">👑</span>
      </motion.div>

      {username && (
        <motion.p className="font-game text-lg text-amber-200/80 mb-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          欢迎回来，{username}！
        </motion.p>
      )}

      <div className="flex flex-col gap-3 w-full max-w-xs">
        <motion.button
          className="font-game text-xl py-4 px-8 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg border-2 border-amber-400/50"
          whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
          onClick={onStart}
          initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}
        >
          进入王国
        </motion.button>

        <motion.button
          className="font-game text-sm py-2 px-4 rounded-xl bg-white/10 text-white/60 border border-white/20 mt-2"
          whileTap={{ scale: 0.97 }}
          onClick={onLogout}
          initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }}
        >
          切换角色
        </motion.button>
      </div>

      <p className="mt-6 text-sm text-white/40 font-game">为诚诚准备的新年礼物</p>
    </div>
  )
}
