import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from './store/gameStore'
import { LoginScreen } from './components/LoginScreen'
import { MainMenu } from './components/MainMenu'
import { BaseView } from './components/BaseView'
import { BattleView } from './components/BattleView'
import { MatchGame } from './components/MatchGame'
import { SortGame } from './components/SortGame'

type Screen = 'login' | 'menu' | 'base' | 'battle' | 'match' | 'sort'

function App() {
  const { userId, fetchState, logout } = useGameStore()
  const [screen, setScreen] = useState<Screen>(userId ? 'menu' : 'login')

  const goMenu = () => { fetchState(); setScreen('menu') }
  const goBase = () => { fetchState(); setScreen('base') }
  const goBattle = () => { fetchState(); setScreen('battle') }
  const goMatch = () => { fetchState(); setScreen('match') }
  const goSort = () => { fetchState(); setScreen('sort') }
  const handleLogout = () => { logout(); setScreen('login') }

  return (
    <div className="min-h-screen bg-[#171B21] text-white overflow-hidden">
      <AnimatePresence mode="wait">
        {screen === 'login' && (
          <motion.div key="login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
            <LoginScreen onSuccess={goMenu} />
          </motion.div>
        )}
        {screen === 'menu' && (
          <motion.div key="menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
            <MainMenu onStart={goBase} onLogout={handleLogout} />
          </motion.div>
        )}
        {screen === 'base' && (
          <motion.div key="base" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} className="absolute inset-0">
            <BaseView onBack={goMenu} onBattle={goBattle} onMatch={goMatch} onSort={goSort} />
          </motion.div>
        )}
        {screen === 'battle' && (
          <motion.div key="battle" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
            <BattleView onBack={goBase} />
          </motion.div>
        )}
        {screen === 'match' && (
          <motion.div key="match" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
            <MatchGame onBack={goBase} />
          </motion.div>
        )}
        {screen === 'sort' && (
          <motion.div key="sort" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-0">
            <SortGame onBack={goBase} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
