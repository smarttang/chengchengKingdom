/**
 * 地图动态扩张模块 —— 与核心逻辑解耦，可安全回滚
 * 删除此文件 + BaseView 中的引用即可回到静态地图
 */
import { type MapCell, type TerrainType, MAP_DATA, MAP_COLS, MAP_ROWS, isBuildable, ALL_BUILDINGS } from './mapData'
import type { Building } from '../store/gameStore'

export interface DynamicMap {
  data: MapCell[][]
  cols: number
  rows: number
  offsetX: number
  offsetY: number
}

const STORAGE_KEY = 'galaxy-ark-map'
const CAMP_LEVEL_KEY = 'galaxy-ark-camp-level'

export function createInitialMap(): DynamicMap {
  return {
    data: MAP_DATA.map(row => row.map(cell => ({ ...cell }))),
    cols: MAP_COLS,
    rows: MAP_ROWS,
    offsetX: 0,
    offsetY: 0,
  }
}

export function saveMap(map: DynamicMap): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)) } catch { /* */ }
}

export function loadMap(): DynamicMap | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as DynamicMap
  } catch { return null }
}

export function clearSavedMap(): void {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(CAMP_LEVEL_KEY)
}

export function saveCampLevel(level: number): void {
  try { localStorage.setItem(CAMP_LEVEL_KEY, String(level)) } catch { /* */ }
}

export function loadCampLevel(): number {
  try {
    const v = localStorage.getItem(CAMP_LEVEL_KEY)
    return v ? Math.max(1, Number(v)) : 1
  } catch { return 1 }
}

export function countBuildableSpots(map: DynamicMap): number {
  let c = 0
  for (const row of map.data) for (const cell of row) if (cell.buildable) c++
  return c
}

export function countEmptyBuildable(map: DynamicMap, buildings: Building[]): number {
  const occ = new Set(buildings.map(b => `${b.pos_x + map.offsetX},${b.pos_y + map.offsetY}`))
  let c = 0
  for (let r = 0; r < map.rows; r++)
    for (let col = 0; col < map.cols; col++)
      if (map.data[r]?.[col]?.buildable && !occ.has(`${col},${r}`)) c++
  return c
}

export function shouldExpand(map: DynamicMap, buildings: Building[]): boolean {
  return countEmptyBuildable(map, buildings) < 10
}

/* ---------- 营地等级（按建筑类型计算，不是按空地数） ---------- */

export interface CampLevelInfo {
  level: number
  totalTypes: number
  builtTypeCount: number
  missingTypes: string[]
  needUpgrade: { count: number; targetLevel: number }
}

export function calcCampLevel(buildings: Building[], persistedLevel: number): CampLevelInfo {
  const totalTypes = ALL_BUILDINGS.length
  const builtTypes = new Set(buildings.map(b => b.type))
  const builtTypeCount = builtTypes.size
  const missingTypes = ALL_BUILDINGS.filter(def => !builtTypes.has(def.type)).map(d => d.label)

  let level = persistedLevel

  if (builtTypeCount >= totalTypes && buildings.length > 0) {
    const minLvl = Math.min(...buildings.map(b => b.level))
    level = Math.max(persistedLevel, Math.min(minLvl, 100))
  }

  if (level >= 100) {
    return { level: 100, totalTypes, builtTypeCount, missingTypes: [], needUpgrade: { count: 0, targetLevel: 0 } }
  }

  const nextLevel = level + 1

  if (missingTypes.length > 0) {
    return { level, totalTypes, builtTypeCount, missingTypes, needUpgrade: { count: 0, targetLevel: nextLevel } }
  }

  const needUpCount = buildings.filter(b => b.level < nextLevel).length
  return { level, totalTypes, builtTypeCount, missingTypes: [], needUpgrade: { count: needUpCount, targetLevel: nextLevel } }
}

export function campRewardGold(newLevel: number): number {
  if (newLevel <= 1) return 0
  return Math.min(1000 + (newLevel - 2) * 100, 2000)
}

/* ---------- 建筑血条公式 ---------- */

export function buildingMaxHp(level: number): number {
  return 80 + level * 40
}

export function repairCost(maxHp: number, currentHp: number, level: number): number {
  const missing = maxHp - currentHp
  if (missing <= 0) return 0
  return Math.ceil(missing * level * 0.3)
}

export function recyclRefund(buildCost: number, level: number): number {
  let upgradeCosts = 0
  for (let i = 1; i < level; i++) upgradeCosts += i * 20
  return Math.floor((buildCost + upgradeCosts) / 2)
}

/* ---------- 地图扩张 ---------- */

function isLandTerrain(t: TerrainType): boolean {
  return isBuildable(t) || t === 'grass-forest' || t === 'grass-hill' ||
    t === 'dirt-lumber' || t === 'stone-hill' || t === 'stone-mountain' || t === 'stone-rocks'
}

function hasAdjacentLand(data: MapCell[][], cols: number, rows: number, c: number, r: number): boolean {
  const deltas = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]
  for (const [dc, dr] of deltas) {
    const nc = c + dc, nr = r + dr
    if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
      if (isLandTerrain(data[nr][nc].terrain)) return true
    }
  }
  return false
}

export function expandMap(map: DynamicMap): DynamicMap {
  const extraCols = Math.max(4, Math.ceil(map.cols * 0.5))
  const extraRows = Math.max(3, Math.ceil(map.rows * 0.5))
  const leftAdd = Math.floor(extraCols / 2)
  const topAdd = Math.floor(extraRows / 2)
  const rightAdd = extraCols - leftAdd
  const bottomAdd = extraRows - topAdd

  const totalCols = map.cols + leftAdd + rightAdd
  const totalRows = map.rows + topAdd + bottomAdd
  const W: MapCell = { terrain: 'water', buildable: false }

  const newData: MapCell[][] = []
  for (let r = 0; r < totalRows; r++) {
    const row: MapCell[] = []
    for (let c = 0; c < totalCols; c++) {
      const origR = r - topAdd, origC = c - leftAdd
      if (origR >= 0 && origR < map.rows && origC >= 0 && origC < map.cols) {
        row.push({ ...map.data[origR][origC] })
      } else {
        row.push({ ...W })
      }
    }
    newData.push(row)
  }

  const buildableTerrains: TerrainType[] = ['grass', 'grass', 'grass', 'sand', 'dirt']
  const decoTerrains: TerrainType[] = ['grass-forest', 'grass-hill', 'water-rocks']

  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < totalCols; c++) {
        if (newData[r][c].terrain !== 'water') continue
        if (!hasAdjacentLand(newData, totalCols, totalRows, c, r)) continue
        const rand = Math.random()
        if (pass === 0 && rand < 0.45) {
          newData[r][c] = { terrain: buildableTerrains[Math.floor(Math.random() * buildableTerrains.length)], buildable: true }
        } else if (pass === 0 && rand < 0.6) {
          newData[r][c] = { terrain: decoTerrains[Math.floor(Math.random() * decoTerrains.length)], buildable: false }
        } else if (pass === 1 && rand < 0.3) {
          newData[r][c] = { terrain: buildableTerrains[Math.floor(Math.random() * buildableTerrains.length)], buildable: true }
        }
      }
    }
  }

  return { data: newData, cols: totalCols, rows: totalRows, offsetX: map.offsetX + leftAdd, offsetY: map.offsetY + topAdd }
}
