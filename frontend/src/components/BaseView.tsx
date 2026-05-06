import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useGameStore } from '../store/gameStore'
import { ALL_BUILDINGS, isBuildable } from '../data/mapData'
import type { BuildingDef } from '../data/mapData'
import {
  createInitialMap, loadMap, saveMap,
  countEmptyBuildable, shouldExpand, expandMap,
  calcCampLevel, campRewardGold, saveCampLevel, loadCampLevel,
  buildingMaxHp, repairCost, recyclRefund,
  type DynamicMap,
} from '../data/mapExpansion'
import { HexScene } from './HexScene'

/* ---- confetti ---- */
function celebrateBuild() {
  confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 }, colors: ['#FFD700', '#FF6B6B', '#4ECDC4', '#45B7D1'] })
}
function celebrateLevelUp() {
  const end = Date.now() + 2500
  const iv = setInterval(() => {
    if (Date.now() > end) { clearInterval(iv); return }
    confetti({ particleCount: 40, startVelocity: 30, spread: 360, origin: { x: Math.random(), y: Math.random() * 0.4 } })
  }, 200)
}

/* ---- Notifications（按用户隔离 + 建造去重）---- */
interface Notification { id: string; msg: string; ts: number; read: boolean; type: 'build' | 'attack' | 'levelup' | 'info' }
const NOTIF_KEY_PREFIX = 'galaxy-ark-notifs-'
const HP_KEY = 'galaxy-ark-building-hp'
const UNITS_KEY = 'galaxy-ark-units'

function notifKey(userId: number | null): string {
  return userId ? `${NOTIF_KEY_PREFIX}${userId}` : NOTIF_KEY_PREFIX + 'guest'
}
function loadNotifs(userId: number | null): Notification[] {
  try { return JSON.parse(localStorage.getItem(notifKey(userId)) || '[]') } catch { return [] }
}
function saveNotifs(userId: number | null, n: Notification[]) {
  try { localStorage.setItem(notifKey(userId), JSON.stringify(n.slice(0, 50))) } catch { /**/ }
}

function loadHpMap(): Record<number, number> {
  try { return JSON.parse(localStorage.getItem(HP_KEY) || '{}') } catch { return {} }
}
function saveHpMap(m: Record<number, number>) {
  try { localStorage.setItem(HP_KEY, JSON.stringify(m)) } catch { /**/ }
}

function loadUnits(): number[] {
  try { const raw = localStorage.getItem(UNITS_KEY); if (raw) return JSON.parse(raw) } catch { /**/ }
  return [100, 100, 100]
}
function saveUnits(arr: number[]) {
  try { localStorage.setItem(UNITS_KEY, JSON.stringify(arr)) } catch { /**/ }
}

/** 治愈费用：受伤血量 * 等级系数，向上取整，最少 1 */
export function healCost(currentHp: number, maxHp: number = 100): number {
  const missing = maxHp - currentHp
  if (missing <= 0) return 0
  return Math.max(1, Math.ceil(missing * 0.6))
}

export const SHIELD_OPTIONS = [
  { hours: 1, gold: 50 },
  { hours: 2, gold: 90 },
  { hours: 5, gold: 200 },
  { hours: 8, gold: 300 },
  { hours: 24, gold: 500 },
]

interface BaseViewProps { onBack: () => void; onBattle: () => void; onMatch: () => void; onSort: () => void }

export function BaseView({ onBack, onBattle, onMatch, onSort }: BaseViewProps) {
  const { user, buildings, fetchState, constructBuilding, upgradeBuilding, recycleBuilding, destroyBuilding, setCampLevel, addGold, buyShield, spendGold, battleComplete } = useGameStore()

  const [dynMap, setDynMap] = useState<DynamicMap>(() => loadMap() || createInitialMap())
  const [mapVersion, setMapVersion] = useState(0)

  const campLevelFromServer = user?.camp_level ?? loadCampLevel()
  const persistedLevelRef = useRef(campLevelFromServer)
  if (user?.camp_level != null && user.camp_level !== persistedLevelRef.current) persistedLevelRef.current = user.camp_level
  const campInfo = useMemo(() => calcCampLevel(buildings, persistedLevelRef.current), [buildings])

  const [selectedCell, setSelectedCell] = useState<{ col: number; row: number } | null>(null)
  const [buildMenu, setBuildMenu] = useState(false)
  const [upgradeMenu, setUpgradeMenu] = useState(false)
  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null)
  const [gameMenu, setGameMenu] = useState(false)
  const [campInfoOpen, setCampInfoOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [guardOpen, setGuardOpen] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [message, setMessage] = useState('')

  // 昼夜与天气（按服务器时间）
  const [isDaytime, setIsDaytime] = useState(true)
  const [weatherType, setWeatherType] = useState<'sunny' | 'rain' | 'storm' | 'typhoon'>('sunny')
  const lastNotifiedWeatherSlotRef = useRef<number | null>(null)

  // 营地小人 HP（初始 3 个，营地升级+1，购买+1，最多 10 个）
  const [greenUnitsHp, setGreenUnitsHp] = useState<number[]>(loadUnits)
  const baseUnitCount = Math.min(Math.max(1, campLevelFromServer + 2), 10)
  useEffect(() => {
    setGreenUnitsHp(prev => {
      let next = [...prev]
      if (next.length < baseUnitCount) {
        while (next.length < baseUnitCount) next.push(100)
        saveUnits(next); return next
      }
      if (next.length > 10) {
        next = next.slice(0, 10)
        saveUnits(next); return next
      }
      return prev
    })
  }, [baseUnitCount])

  // Notifications（按当前用户隔离；建造类 3 秒内同条消息只保留一条）
  const [notifs, setNotifs] = useState<Notification[]>([])
  const userId = user?.id ?? null
  useEffect(() => {
    setNotifs(loadNotifs(userId))
  }, [userId])
  const unreadCount = notifs.filter(n => !n.read).length
  const addNotif = useCallback((msg: string, type: Notification['type']) => {
    const uid = user?.id ?? null
    setNotifs(prev => {
      const now = Date.now()
      if (type === 'build') {
        const last = prev[0]
        if (last?.type === 'build' && last.ts > now - 3000 && last.msg === msg) return prev
      }
      const next = [{ id: String(now) + Math.random(), msg, ts: now, read: false, type }, ...prev].slice(0, 50)
      saveNotifs(uid, next); return next
    })
  }, [user?.id])
  const markAllRead = () => {
    const uid = user?.id ?? null
    setNotifs(prev => { const next = prev.map(n => ({ ...n, read: true })); saveNotifs(uid, next); return next })
  }

  // Building HP
  const [hpRecord, setHpRecord] = useState<Record<number, number>>(loadHpMap)
  const hpRecordRef = useRef(hpRecord)
  hpRecordRef.current = hpRecord
  const hpMap = useMemo(() => {
    const m = new Map<number, number>()
    buildings.forEach(b => {
      const max = buildingMaxHp(b.level)
      m.set(b.id, hpRecord[b.id] ?? max)
    })
    return m
  }, [buildings, hpRecord])

  const setHp = useCallback((buildingId: number, hp: number) => {
    setHpRecord(prev => { const next = { ...prev, [buildingId]: Math.max(0, hp) }; saveHpMap(next); return next })
  }, [])

  // 昼夜与天气（按服务器时间，每 5 分钟刷新）
  useEffect(() => {
    const fetchTimeAndWeather = async () => {
      try {
        const [timeRes, weatherRes] = await Promise.all([
          fetch('/api/time'),
          fetch('/api/weather'),
        ])
        const timeData = timeRes.ok ? await timeRes.json() : {}
        const weatherData = weatherRes.ok ? await weatherRes.json() : {}
        const hour = timeData.hour ?? new Date().getHours()
        setIsDaytime(hour >= 6 && hour < 18)
        const w = weatherData.type ?? 'sunny'
        setWeatherType(w)
        const until = weatherData.until_unix
        if ((w === 'storm' || w === 'typhoon') && until != null && lastNotifiedWeatherSlotRef.current !== until) {
          lastNotifiedWeatherSlotRef.current = until
          addNotif(
            w === 'typhoon'
              ? '🌀 台风来袭！建筑与小人将持续受损，请及时维修/治愈'
              : '⛈️ 暴风雨来袭！建筑与小人将受到一定损伤',
            'attack'
          )
        }
      } catch { /* ignore */ }
    }
    fetchTimeAndWeather()
    const t = setInterval(fetchTimeAndWeather, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [addNotif])

  // 台风/暴风雨惩罚：每 5 秒按最大血量比例扣建筑与小人 HP（最小 1）
  useEffect(() => {
    if (weatherType !== 'typhoon' && weatherType !== 'storm') return
    const rate = weatherType === 'typhoon' ? 0.005 : 0.002
    const tick = () => {
      const currentHp = hpRecordRef.current
      buildings.forEach(b => {
        const max = buildingMaxHp(b.level)
        const cur = currentHp[b.id] ?? max
        if (cur <= 0) return
        const loss = Math.max(1, Math.floor(max * rate))
        setHp(b.id, Math.max(0, cur - loss))
      })
      setGreenUnitsHp(prev => {
        const next = prev.map(hp => {
          if (hp <= 0) return hp
          const loss = Math.max(1, Math.floor(100 * rate))
          return Math.max(0, hp - loss)
        })
        saveUnits(next)
        return next
      })
    }
    const id = setInterval(tick, 5000)
    return () => clearInterval(id)
  }, [weatherType, buildings, setHp])

  useEffect(() => { fetchState() }, [])

  // Camp level up
  useEffect(() => {
    const prev = persistedLevelRef.current
    if (campInfo.level > prev) {
      persistedLevelRef.current = campInfo.level
      saveCampLevel(campInfo.level)
      setCampLevel(campInfo.level)
      const reward = campRewardGold(campInfo.level)
      celebrateLevelUp()
      addNotif(`营地升级到 Lv.${campInfo.level}！`, 'levelup')
      battleComplete(reward, 0, true).then(({ goldEarned }) => {
        showMsg(`🎉 营地升级到 Lv.${campInfo.level}！获得 ${goldEarned} 金币！`)
      })
    }
  }, [campInfo.level, setCampLevel])

  // Map expansion
  useEffect(() => {
    if (buildings.length > 0 && shouldExpand(dynMap, buildings)) {
      const expanded = expandMap(dynMap)
      setDynMap(expanded); saveMap(expanded); setMapVersion(v => v + 1)
      showMsg('🗺️ 王国领土扩张了！')
    }
  }, [buildings, dynMap])

  const mappedBuildings = useMemo(
    () => buildings.map(b => ({ ...b, pos_x: b.pos_x + dynMap.offsetX, pos_y: b.pos_y + dynMap.offsetY })),
    [buildings, dynMap.offsetX, dynMap.offsetY]
  )
  const emptySpots = useMemo(() => countEmptyBuildable(dynMap, buildings), [dynMap, buildings])
  const countByType = useMemo(() => {
    const m: Record<string, number> = {}
    buildings.forEach(b => { m[b.type] = (m[b.type] || 0) + 1 })
    return m
  }, [buildings])
  const campLevelForLimit = user?.camp_level ?? 1

  // Enemy attack handler from HexScene
  const handleEnemyAttack = useCallback((gridKey: string, damage: number) => {
    const [gc, gr] = gridKey.split(',').map(Number)
    const bc = gc - dynMap.offsetX, br = gr - dynMap.offsetY
    const b = buildings.find(b => b.pos_x === bc && b.pos_y === br)
    if (!b) return
    const max = buildingMaxHp(b.level)
    const cur = hpRecord[b.id] ?? max
    const newHp = Math.max(0, cur - damage)
    setHp(b.id, newHp)
    const def = ALL_BUILDINGS.find(d => d.type === b.type)
    addNotif(`⚔️ ${def?.label ?? '建筑'} 被攻击！-${damage}HP`, 'attack')
    if (newHp <= 0) {
      const wasLastBuilding = buildings.length <= 1
      destroyBuilding(b.id).then((r) => {
        if (r.ok) {
          addNotif(`💥 ${def?.label ?? '建筑'} 被击毁！`, 'attack')
          setHpRecord(prev => { const next = { ...prev }; delete next[b.id]; saveHpMap(next); return next })
          fetchState().then(() => {
            if (wasLastBuilding) {
              saveCampLevel(1)
              persistedLevelRef.current = 1
              setCampLevel(1).then(() => {
                addNotif('⚠️ 所有建筑被毁，营地降级至 Lv.1', 'attack')
                fetchState()
              })
            }
          })
        }
      })
    }
  }, [buildings, dynMap, hpRecord, setHp, addNotif, destroyBuilding, fetchState, setCampLevel])

  const handleCellClick = useCallback((gridCol: number, gridRow: number) => {
    const cell = dynMap.data[gridRow]?.[gridCol]
    if (!cell) return
    const bc = gridCol - dynMap.offsetX, br = gridRow - dynMap.offsetY
    const b = buildings.find(b => b.pos_x === bc && b.pos_y === br)
    if (b) {
      setSelectedCell({ col: bc, row: br }); setSelectedBuildingId(b.id)
      setUpgradeMenu(true); setBuildMenu(false)
    } else if (isBuildable(cell.terrain)) {
      setSelectedCell({ col: bc, row: br }); setBuildMenu(true); setUpgradeMenu(false); setSelectedBuildingId(null)
    }
  }, [buildings, dynMap])

  const handleConstruct = async (def: BuildingDef) => {
    if (!selectedCell) return
    const result = await constructBuilding(def.type, selectedCell.col, selectedCell.row)
    if (result.ok) {
      celebrateBuild()
      showMsg(`🎉 ${def.label} 建造成功！`)
      addNotif(`${def.label} 建造完成`, 'build')
      closePanels()
    } else { showMsg(result.error || '建造失败') }
  }

  const handleUpgrade = async () => {
    if (!selectedBuildingId) return
    const b = buildings.find(b => b.id === selectedBuildingId)
    const def = b ? ALL_BUILDINGS.find(d => d.type === b.type) : null
    const result = await upgradeBuilding(selectedBuildingId)
    if (result.ok) {
      if (b) {
        const newMax = buildingMaxHp(b.level + 1)
        setHp(b.id, newMax)
      }
      celebrateBuild()
      addNotif(`⬆️ ${def?.label ?? '建筑'} 升级成功！`, 'levelup')
      showMsg(`🎉 ${def?.label ?? '建筑'} 升级成功！`); closePanels()
    } else { showMsg(result.error || '升级失败') }
  }

  const handleRecycle = async () => {
    if (!selectedBuildingId) return
    const result = await recycleBuilding(selectedBuildingId)
    if (result.ok) {
      showMsg(`回收成功！获得 🪙 ${result.refund ?? 0}`); addNotif(`建筑已回收，获得 ${result.refund ?? 0} 金币`, 'info'); closePanels()
    } else { showMsg(result.error || '回收失败') }
  }

  const handleRepair = async () => {
    if (!selectedBuildingId) return
    const b = buildings.find(b => b.id === selectedBuildingId)
    if (!b) return
    const max = buildingMaxHp(b.level)
    const cur = hpMap.get(b.id) ?? max
    const cost = repairCost(max, cur, b.level)
    if (cost <= 0) { showMsg('建筑状态良好，无需维修'); return }
    const result = await spendGold(cost)
    if (result.ok) {
      setHp(b.id, max); showMsg(`维修完成！花费 🪙 ${cost}`); closePanels()
    } else { showMsg(result.error || '金币不足') }
  }

  const closePanels = () => { setBuildMenu(false); setUpgradeMenu(false); setSelectedCell(null); setSelectedBuildingId(null) }
  const showMsg = (text: string) => { setMessage(text); setTimeout(() => setMessage(''), 3000) }

  const levelDesc = campInfo.level >= 100 ? '🎉 满级！'
    : campInfo.missingTypes.length > 0 ? `还缺 ${campInfo.missingTypes.length} 种建筑`
    : campInfo.needUpgrade.count > 0 ? `${campInfo.needUpgrade.count} 个建筑需升到 Lv.${campInfo.needUpgrade.targetLevel}`
    : ''
  const nextReward = campInfo.level < 100 ? campRewardGold(campInfo.level + 1) : 0

  return (
    <div className="h-screen flex flex-col bg-[#3a5f7c] relative">
      <header className="shrink-0" style={{ zIndex: 200 }}>
        <div className="flex items-center justify-between px-2 py-1.5 sm:px-4 sm:py-3 bg-[#2c4a5e] border-b border-amber-600/30">
          <motion.button onClick={onBack} className="font-game text-xs sm:text-lg px-2 sm:px-5 py-1 sm:py-2 rounded-xl bg-white/15 text-amber-200 border border-amber-500/40" whileTap={{ scale: 0.97 }}>
            ← 返回
          </motion.button>
          <div className="flex items-center gap-1 sm:gap-3 font-game text-xs sm:text-xl">
            <span className="px-1.5 sm:px-3 py-0.5 sm:py-1.5 rounded-lg bg-amber-500/25 border border-amber-500/40 text-amber-200">🪙 {user?.gold ?? 0}</span>
            <span className="px-1.5 sm:px-3 py-0.5 sm:py-1.5 rounded-lg bg-rose-500/25 border border-rose-500/40 text-rose-200">💎 {user?.crystals ?? 0}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <motion.button onClick={() => setGuardOpen(true)} className="font-game text-[10px] sm:text-sm px-1.5 sm:px-2 py-1 rounded-lg bg-emerald-600/30 border border-emerald-500/50 text-emerald-200" whileTap={{ scale: 0.97 }}>🛡️ 营地守卫</motion.button>
            <motion.button onClick={() => setShopOpen(true)} className="font-game text-[10px] sm:text-sm px-1.5 sm:px-2 py-1 rounded-lg bg-rose-500/25 border border-rose-500/40 text-rose-200" whileTap={{ scale: 0.97 }}>💎 商城</motion.button>
            {/* 通知铃铛 */}
            <button onClick={() => { setNotifOpen(true); markAllRead() }} className="relative p-1.5 sm:p-2">
              <span className="text-lg sm:text-xl">🔔</span>
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-red-500 text-white text-[10px] sm:text-xs flex items-center justify-center font-bold">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <motion.button onClick={() => setGameMenu(true)}
              className="font-game text-xs sm:text-lg px-2 sm:px-5 py-1 sm:py-2 rounded-xl bg-emerald-600 text-white border border-emerald-500/50"
              whileTap={{ scale: 0.97 }}>
              🪙 赚金币
            </motion.button>
          </div>
        </div>
        <div className="flex items-center justify-between px-2 sm:px-4 py-0.5 sm:py-1.5 bg-[#2c4a5e]/80 border-b-2 border-amber-600/40">
          <button onClick={() => setCampInfoOpen(true)} className="flex items-center gap-1 sm:gap-2 font-game text-[10px] sm:text-sm text-amber-200 active:opacity-70">
            <span className="px-1.5 sm:px-2 py-0.5 rounded bg-amber-500/30 border border-amber-500/40 whitespace-nowrap">🏰 Lv.{campInfo.level}</span>
            <span className="text-white/60 truncate max-w-[140px] sm:max-w-none">{levelDesc}</span>
          </button>
          <span className="text-white/40 text-[10px] sm:text-xs font-game whitespace-nowrap ml-1">空地 {emptySpots}</span>
        </div>
      </header>

      <div className="flex-1 min-h-0">
        <HexScene key={mapVersion} mapData={dynMap.data} mapCols={dynMap.cols} mapRows={dynMap.rows}
          buildings={mappedBuildings} buildingHp={hpMap} onCellClick={handleCellClick} onEnemyAttack={handleEnemyAttack}
          shieldEndAtMs={user?.shield_end_at ? new Date(user.shield_end_at).getTime() : null}
          onRedKilled={() => addGold(100).then(() => fetchState())}
          greenUnitCount={baseUnitCount}
          greenUnitsHp={greenUnitsHp}
          onGreenDamaged={(index, newHp) => setGreenUnitsHp(prev => {
            const next = [...prev]
            next[index] = Math.max(0, newHp)
            saveUnits(next)
            return next
          })}
          onGreenUnitClick={() => setGuardOpen(true)}
          isDaytime={isDaytime}
          weatherType={weatherType} />
      </div>

      {/* 通知面板 */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setNotifOpen(false)}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-4 sm:p-5 w-full max-w-md max-h-[70vh] shadow-2xl flex flex-col"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-lg sm:text-xl text-amber-200 mb-3 text-center">🔔 消息</h3>
              <div className="flex-1 overflow-auto space-y-2">
                {notifs.length === 0 ? <p className="text-white/40 text-sm text-center py-8">暂无消息</p> :
                  notifs.map(n => (
                    <div key={n.id} className={`p-2.5 rounded-xl text-sm ${n.type === 'attack' ? 'bg-red-500/15 border border-red-500/30' : n.type === 'levelup' ? 'bg-amber-500/15 border border-amber-500/30' : 'bg-white/5 border border-white/10'}`}>
                      <p className="text-white/80">{n.msg}</p>
                      <p className="text-white/30 text-xs mt-0.5">{new Date(n.ts).toLocaleTimeString('zh-CN')}</p>
                    </div>
                  ))
                }
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 营地守卫（守护 + 小人 合并） */}
      <AnimatePresence>
        {guardOpen && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setGuardOpen(false)}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-emerald-500/50 p-5 w-full max-w-sm shadow-2xl max-h-[85vh] overflow-auto"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-lg text-emerald-200 mb-4 text-center">🛡️ 营地守卫</h3>

              <p className="font-game text-white/70 text-sm mb-2">🛡️ 守护</p>
              <p className="text-white/50 text-xs mb-2">守护期间红人不会进攻</p>
              <div className="space-y-2 mb-4">
                {SHIELD_OPTIONS.map(({ hours, gold }) => (
                  <motion.button key={hours} type="button" className="font-game w-full py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm flex justify-between items-center px-3"
                    whileTap={{ scale: 0.98 }} onClick={async () => {
                      const r = await buyShield(hours)
                      if (r.ok) { showMsg(`守护 ${hours} 小时已生效`) } else { showMsg(r.error || '购买失败') }
                    }}>
                    <span>{hours} 小时</span><span className="text-amber-300">🪙 {gold}</span>
                  </motion.button>
                ))}
              </div>

              <hr className="border-white/10 my-4" />

              <p className="font-game text-white/70 text-sm mb-2">🟢 营地小人</p>
              <p className="text-white/50 text-xs mb-2">最多 10 个，每个 100 HP；可金币购买与治愈</p>
              <div className="space-y-2 mb-4">
                {greenUnitsHp.map((hp, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 py-1.5 px-3 rounded-xl bg-white/10 border border-white/20">
                    <span className="text-white text-sm">小人 {i + 1}</span>
                    <span className={hp < 100 ? 'text-yellow-300' : 'text-green-300'}>{hp}/100</span>
                    {hp < 100 && (
                      <motion.button type="button" className="font-game text-xs py-1.5 px-3 rounded-lg bg-emerald-600 text-white shrink-0"
                        onClick={async () => {
                          const cost = healCost(hp, 100)
                          const r = await spendGold(cost)
                          if (r.ok) {
                            setGreenUnitsHp(prev => { const n = [...prev]; n[i] = 100; saveUnits(n); return n })
                            showMsg(`治愈成功，花费 🪙 ${cost}`)
                          } else { showMsg(r.error || '金币不足') }
                        }}>
                        治愈 🪙{healCost(hp, 100)}
                      </motion.button>
                    )}
                  </div>
                ))}
              </div>
              {greenUnitsHp.length < 10 && (
                <motion.button type="button" className="font-game w-full py-2.5 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white border-2 border-green-400"
                  whileTap={{ scale: 0.98 }} onClick={async () => {
                    const r = await spendGold(100)
                    if (r.ok) {
                      setGreenUnitsHp(prev => { if (prev.length >= 10) return prev; const n = [...prev, 100]; saveUnits(n); return n })
                      showMsg('购买小人成功')
                    } else { showMsg(r.error || '金币不足') }
                  }}>
                  购买小人 🪙 100
                </motion.button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 商城 */}
      <AnimatePresence>
        {shopOpen && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShopOpen(false)}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-rose-500/50 p-5 w-full max-w-md shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-lg text-rose-200 mb-3 text-center">💎 商城</h3>
              <p className="text-white/60 text-sm mb-4 text-center">使用钻石兑换道具（钻石可通过活动或后续渠道获得）</p>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-white/10 border border-white/20">
                  <div><span className="text-white font-game">🗺️ 扩展地图</span><p className="text-white/50 text-xs">解锁更多可建造格子</p></div>
                  <span className="text-rose-300 font-game">50 💎</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-white/10 border border-white/20">
                  <div><span className="text-white font-game">🟢 高等级小人</span><p className="text-white/50 text-xs">更强战力，更高血量</p></div>
                  <span className="text-rose-300 font-game">80 💎</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-white/10 border border-white/20">
                  <div><span className="text-white font-game">🪙 金币包</span><p className="text-white/50 text-xs">+500 金币</p></div>
                  <span className="text-rose-300 font-game">30 💎</span>
                </div>
              </div>
              <p className="text-white/40 text-xs mt-3 text-center">商城功能即将开放</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 营地信息 */}
      <AnimatePresence>
        {campInfoOpen && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCampInfoOpen(false)}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-5 sm:p-6 w-full max-w-sm shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-xl text-amber-200 mb-4 text-center">🏰 营地信息</h3>
              <div className="space-y-3 font-game text-sm sm:text-base">
                <div className="flex justify-between text-white/80"><span>营地等级</span><span className="text-amber-300 text-lg">Lv.{campInfo.level}/100</span></div>
                <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all duration-500" style={{ width: `${campInfo.level}%` }} />
                </div>
                <div className="flex justify-between text-white/60 text-xs">
                  <span>建筑种类 {campInfo.builtTypeCount}/{campInfo.totalTypes}</span>
                  <span>空地 {emptySpots} 块</span>
                </div>
                <hr className="border-white/10" />
                <div className="text-white/70">
                  <p className="mb-1 text-amber-200">升级条件：</p>
                  {campInfo.level >= 100 ? <p className="text-emerald-400">🎉 已满级！</p>
                    : campInfo.missingTypes.length > 0 ? (
                      <div>
                        <p>还需建造 <span className="text-amber-300">{campInfo.missingTypes.length}</span> 种建筑：</p>
                        <p className="text-white/50 text-xs mt-1">{campInfo.missingTypes.slice(0, 6).join('、')}{campInfo.missingTypes.length > 6 ? '...' : ''}</p>
                      </div>
                    ) : campInfo.needUpgrade.count > 0 ? (
                      <p>还需将 <span className="text-amber-300">{campInfo.needUpgrade.count}</span> 个建筑升级到 <span className="text-amber-300">Lv.{campInfo.needUpgrade.targetLevel}</span></p>
                    ) : null}
                </div>
                {nextReward > 0 && <div className="text-white/60 text-xs">下次升级奖励: <span className="text-amber-300">🪙 {nextReward}</span></div>}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 建造面板 */}
      <AnimatePresence>
        {buildMenu && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closePanels}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-4 sm:p-5 w-full max-w-2xl max-h-[70vh] overflow-auto shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-lg sm:text-xl text-amber-200 mb-3 text-center">选择要建造的建筑</h3>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 sm:gap-3">
                {ALL_BUILDINGS.map(def => {
                  const count = countByType[def.type] ?? 0
                  const atLimit = count >= campLevelForLimit
                  return (
                    <motion.button key={def.type}
                      className={`flex flex-col items-center gap-1 p-2 sm:p-3 rounded-xl border ${atLimit ? 'bg-white/5 border-white/10 opacity-60 cursor-not-allowed' : 'bg-white/10 active:bg-white/25 border-white/20'}`}
                      whileTap={atLimit ? undefined : { scale: 0.96 }} onClick={() => !atLimit && handleConstruct(def)} disabled={atLimit}>
                      <img src={def.img} alt={def.label} className="w-10 h-10 sm:w-14 sm:h-14 object-contain" draggable={false} />
                      <span className="font-game text-white text-xs sm:text-sm">{def.label}</span>
                      <span className="text-amber-300 text-xs">🪙 {def.cost}</span>
                      <span className="text-white/50 text-[10px]">{count}/{campLevelForLimit}</span>
                    </motion.button>
                  )
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 升级/维修/回收 面板 */}
      <AnimatePresence>
        {upgradeMenu && selectedBuildingId && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closePanels}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-5 sm:p-6 w-full max-w-md shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              {(() => {
                const b = buildings.find(b => b.id === selectedBuildingId)
                const def = b ? ALL_BUILDINGS.find(d => d.type === b.type) : null
                if (!b || !def) return null
                const maxHp = buildingMaxHp(b.level)
                const curHp = hpMap.get(b.id) ?? maxHp
                const hpRatio = curHp / maxHp
                const rCost = repairCost(maxHp, curHp, b.level)
                const refund = recyclRefund(def.cost, b.level)
                return (
                  <div className="flex flex-col items-center gap-2.5">
                    <img src={def.img} alt="" className="w-16 h-16 sm:w-20 sm:h-20 object-contain" />
                    <h3 className="font-game text-lg sm:text-xl text-amber-200">{def.label}</h3>
                    <p className="text-white/70 text-sm">Lv.{b.level}</p>
                    {/* HP bar */}
                    <div className="w-full">
                      <div className="flex justify-between text-xs text-white/50 mb-0.5">
                        <span>生命值</span><span>{curHp}/{maxHp}</span>
                      </div>
                      <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${hpRatio > 0.5 ? 'bg-green-500' : hpRatio > 0.25 ? 'bg-yellow-500' : 'bg-red-500'}`}
                          style={{ width: `${hpRatio * 100}%` }} />
                      </div>
                    </div>
                    {/* Buttons */}
                    <div className="w-full space-y-2 mt-2">
                      <motion.button className="font-game w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-white text-sm sm:text-base border-2 border-amber-300"
                        whileTap={{ scale: 0.98 }} onClick={handleUpgrade}>
                        ⬆️ 升级 (🪙 {b.level * 20})
                      </motion.button>
                      {rCost > 0 && (
                        <motion.button className="font-game w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base border-2 border-emerald-400"
                          whileTap={{ scale: 0.98 }} onClick={handleRepair}>
                          🔧 维修 (🪙 {rCost})
                        </motion.button>
                      )}
                      <motion.button className="font-game w-full py-2 rounded-xl bg-red-500/20 text-red-300 text-sm border border-red-500/40"
                        whileTap={{ scale: 0.98 }} onClick={handleRecycle}>
                        ♻️ 回收 (返还 🪙 {refund})
                      </motion.button>
                    </div>
                  </div>
                )
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 赚金币弹窗 */}
      <AnimatePresence>
        {gameMenu && (
          <motion.div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" style={{ zIndex: 500 }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setGameMenu(false)}>
            <motion.div className="bg-[#1e293b] rounded-3xl border-2 border-amber-500/50 p-5 sm:p-6 w-full max-w-sm shadow-2xl"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
              onClick={e => e.stopPropagation()}>
              <h3 className="font-game text-lg sm:text-xl text-amber-200 mb-4 text-center">选择小游戏赚金币</h3>
              <div className="flex flex-col gap-2.5">
                <motion.button className="font-game text-sm sm:text-lg py-2.5 px-5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-lg border-2 border-sky-400/50 w-full"
                  whileTap={{ scale: 0.97 }} onClick={() => { setGameMenu(false); onBattle() }}>
                  🔢 数学消消乐
                </motion.button>
                <motion.button className="font-game text-sm sm:text-lg py-2.5 px-5 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg border-2 border-purple-400/50 w-full"
                  whileTap={{ scale: 0.97 }} onClick={() => { setGameMenu(false); onMatch() }}>
                  📖 看图识字
                </motion.button>
                <motion.button className="font-game text-sm sm:text-lg py-2.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg border-2 border-emerald-400/50 w-full"
                  whileTap={{ scale: 0.97 }} onClick={() => { setGameMenu(false); onSort() }}>
                  🔢 数字排序
                </motion.button>
              </div>
              <p className="text-white/40 text-xs mt-3 text-center">
                管理员：<button type="button" className="underline" onClick={async () => {
                  if (!confirm('确定清空所有用户存档？')) return
                  try {
                    const res = await fetch('/api/admin/clear-all-data', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', ...(user?.id ? { 'X-User-Id': String(user.id) } : {}) },
                    })
                    const data = await res.json()
                    if (res.ok) { showMsg('已清空'); fetchState(); setGameMenu(false) } else { showMsg(data.error || '失败') }
                  } catch { showMsg('请求失败') }
                }}>清空所有存档</button>
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {message && (
          <motion.p className="fixed bottom-12 sm:bottom-24 left-1/2 -translate-x-1/2 font-game text-xs sm:text-lg px-3 sm:px-6 py-1.5 sm:py-2.5 rounded-xl bg-amber-400 text-sky-900 shadow-xl max-w-[90vw] text-center"
            style={{ zIndex: 600 }}
            initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}
