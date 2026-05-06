import { create } from 'zustand'

const API = '/api'

export interface User {
  id: number
  username: string
  gold: number
  energy: number
  level: number
  camp_level: number
  crystals: number
  shield_end_at?: string | null // ISO 或 null，此时间内红人不攻击
}

export interface Building {
  id: number
  type: string
  level: number
  pos_x: number
  pos_y: number
}

export interface Pet {
  id: number
  name: string
  exp: number
  stage: number
}

interface GameState {
  userId: number | null
  username: string | null
  user: User | null
  buildings: Building[]
  pets: Pet[]
  loading: boolean
  error: string | null

  register: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => void
  fetchState: () => Promise<void>
  constructBuilding: (type: string, posX: number, posY: number) => Promise<{ ok: boolean; error?: string }>
  upgradeBuilding: (id: number) => Promise<{ ok: boolean; error?: string }>
  recycleBuilding: (id: number) => Promise<{ ok: boolean; refund?: number; error?: string }>
  destroyBuilding: (id: number) => Promise<{ ok: boolean; error?: string }>
  spendGold: (amount: number) => Promise<{ ok: boolean; error?: string }>
  setCampLevel: (level: number) => Promise<{ ok: boolean; error?: string }>
  addGold: (amount: number) => Promise<{ ok: boolean; error?: string }>
  buyShield: (hours: number) => Promise<{ ok: boolean; error?: string }>
  battleComplete: (score: number, sumUsed: number, correct: boolean) => Promise<{ goldEarned: number; gold: number }>
}

function authHeaders(userId: number | null): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  if (userId) h['X-User-Id'] = String(userId)
  return h
}

function loadSaved(): { userId: number | null; username: string | null } {
  try {
    const uid = localStorage.getItem('userId')
    const uname = localStorage.getItem('username')
    return { userId: uid ? Number(uid) : null, username: uname }
  } catch {
    return { userId: null, username: null }
  }
}

function saveCreds(userId: number, username: string) {
  localStorage.setItem('userId', String(userId))
  localStorage.setItem('username', username)
}

function clearCreds() {
  localStorage.removeItem('userId')
  localStorage.removeItem('username')
}

const saved = loadSaved()

export const useGameStore = create<GameState>((set, get) => ({
  userId: saved.userId,
  username: saved.username,
  user: null,
  buildings: [],
  pets: [],
  loading: false,
  error: null,

  register: async (username, password) => {
    try {
      const res = await fetch(`${API}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '注册失败' }
      set({ userId: data.user_id, username: data.username })
      saveCreds(data.user_id, data.username)
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  login: async (username, password) => {
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '登录失败' }
      set({ userId: data.user_id, username: data.username })
      saveCreds(data.user_id, data.username)
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  logout: () => {
    clearCreds()
    set({ userId: null, username: null, user: null, buildings: [], pets: [] })
  },

  fetchState: async () => {
    const uid = get().userId
    if (!uid) return
    set({ loading: true, error: null })
    try {
      const res = await fetch(`${API}/user/state`, { headers: authHeaders(uid) })
      const data = await res.json()
      set({ user: data.user, buildings: data.buildings || [], pets: data.pets || [], loading: false })
    } catch {
      set({ loading: false, error: '无法连接服务器' })
    }
  },

  constructBuilding: async (type, posX, posY) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/building/construct`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ type, pos_x: posX, pos_y: posY }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '建造失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  upgradeBuilding: async (id) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/building/upgrade`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ building_id: id }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '升级失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  recycleBuilding: async (id) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/building/recycle`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ building_id: id }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '回收失败' }
      await get().fetchState()
      return { ok: true, refund: data.refund }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  destroyBuilding: async (id) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/building/destroy`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ building_id: id }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '击毁删除失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  spendGold: async (amount) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/user/spend-gold`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ amount }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '金币不足' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  setCampLevel: async (level) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/user/set-camp-level`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ level }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '设置失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  addGold: async (amount) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/user/add-gold`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ amount }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '操作失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  buyShield: async (hours) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/user/buy-shield`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ hours }),
      })
      const data = await res.json()
      if (!res.ok) return { ok: false, error: data.error || '购买失败' }
      await get().fetchState()
      return { ok: true }
    } catch {
      return { ok: false, error: '网络错误' }
    }
  },

  battleComplete: async (score, sumUsed, correct) => {
    const uid = get().userId
    try {
      const res = await fetch(`${API}/battle/complete`, {
        method: 'POST', headers: authHeaders(uid),
        body: JSON.stringify({ score, sum_used: sumUsed, correct }),
      })
      const data = await res.json()
      if (!res.ok) return { goldEarned: 0, gold: get().user?.gold ?? 0 }
      await get().fetchState()
      return { goldEarned: data.gold_earned ?? 0, gold: data.gold ?? 0 }
    } catch {
      return { goldEarned: 0, gold: get().user?.gold ?? 0 }
    }
  },
}))
