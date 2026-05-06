import { useState } from 'react'
import { motion } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

interface LoginScreenProps {
  onSuccess: () => void
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const { register, login } = useGameStore()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async () => {
    setError('')
    if (!username.trim()) { setError('请输入用户名'); return }
    if (!/^[a-zA-Z][a-zA-Z0-9_]{1,30}$/.test(username)) { setError('用户名需英文开头，2-31位字母数字'); return }
    if (!/^\d{6}$/.test(password)) { setError('密码需要6位数字'); return }

    setLoading(true)
    const result = mode === 'register'
      ? await register(username, password)
      : await login(username, password)
    setLoading(false)

    if (result.ok) {
      onSuccess()
    } else {
      setError(result.error || '操作失败')
    }
  }

  return (
    <div className="h-screen flex flex-col items-center justify-center bg-gradient-to-b from-[#1e3a5f] via-[#2c4a5e] to-[#1a3a2a] p-6">
      <motion.div
        className="w-full max-w-sm bg-[#1e293b]/90 rounded-3xl border-2 border-amber-500/40 p-8 shadow-2xl"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
      >
        <h2 className="font-game text-2xl text-amber-200 text-center mb-6">
          {mode === 'login' ? '欢迎回来' : '创建新角色'}
        </h2>

        <div className="space-y-4">
          <div>
            <label className="font-game text-sm text-white/70 block mb-1">用户名（英文）</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
              placeholder="例如: chengcheng"
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white font-game text-lg focus:outline-none focus:border-amber-400 placeholder:text-white/30"
              maxLength={31}
              autoCapitalize="off"
              autoCorrect="off"
            />
          </div>
          <div>
            <label className="font-game text-sm text-white/70 block mb-1">密码（6位数字）</label>
            <input
              type="password"
              inputMode="numeric"
              value={password}
              onChange={(e) => setPassword(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white font-game text-lg tracking-widest focus:outline-none focus:border-amber-400 placeholder:text-white/30"
              maxLength={6}
            />
          </div>

          {error && (
            <motion.p
              className="text-red-400 font-game text-sm text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {error}
            </motion.p>
          )}

          <motion.button
            className="font-game w-full py-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-white text-xl border-2 border-amber-300 disabled:opacity-50"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? '请稍候...' : mode === 'login' ? '登录' : '注册'}
          </motion.button>

          <button
            className="font-game w-full text-center text-white/60 text-sm py-2 hover:text-amber-300 transition-colors"
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}
          >
            {mode === 'login' ? '还没有角色？点这里注册' : '已有角色？点这里登录'}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
