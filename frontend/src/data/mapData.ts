// 地图数据：用 Kenney Hexagon Kit 的地形图块拼出一个岛屿基地
// 每个格子记录地形类型，grass/dirt 类型的格子可以建造建筑
// flat-top hex 布局，奇数行向右偏移半格

export type TerrainType =
  | 'water' | 'water-island' | 'water-rocks'
  | 'grass' | 'grass-forest' | 'grass-hill'
  | 'dirt' | 'dirt-lumber'
  | 'sand' | 'sand-desert' | 'sand-rocks'
  | 'stone' | 'stone-hill' | 'stone-mountain' | 'stone-rocks'
  | 'river-straight' | 'river-corner' | 'river-end' | 'river-start'
  | 'path-straight' | 'path-corner' | 'path-end' | 'path-start'
  | 'bridge'

export interface MapCell {
  terrain: TerrainType
  buildable: boolean  // 是否可以放建筑
}

// 9 列 × 7 行，模仿 Sample.png 的岛屿感
// W = water, G = grass, F = grass-forest, H = grass-hill
// S = stone, M = stone-mountain, R = stone-rocks, SH = stone-hill
// D = dirt, DL = dirt-lumber, SA = sand, WI = water-island, WR = water-rocks
export const MAP_COLS = 9
export const MAP_ROWS = 7

const W: MapCell = { terrain: 'water', buildable: false }
const WI: MapCell = { terrain: 'water-island', buildable: false }
const WR: MapCell = { terrain: 'water-rocks', buildable: false }
const G: MapCell = { terrain: 'grass', buildable: true }
const F: MapCell = { terrain: 'grass-forest', buildable: false }
const H: MapCell = { terrain: 'grass-hill', buildable: false }
const D: MapCell = { terrain: 'dirt', buildable: true }
const DL: MapCell = { terrain: 'dirt-lumber', buildable: false }
const SH: MapCell = { terrain: 'stone-hill', buildable: false }
const SM: MapCell = { terrain: 'stone-mountain', buildable: false }
const SR: MapCell = { terrain: 'stone-rocks', buildable: false }
const SA: MapCell = { terrain: 'sand', buildable: true }

export const MAP_DATA: MapCell[][] = [
  // row 0 (even)
  [W,  W,  WR, F,  SM, SH, F,  W,  W ],
  // row 1 (odd, shifts right)
  [W,  WI, F,  G,  G,  SR, F,  WR, W ],
  // row 2 (even)
  [W,  F,  G,  G,  G,  G,  D,  F,  W ],
  // row 3 (odd) — 中心行
  [WI, G,  G,  G,  G,  G,  G,  G,  WI],
  // row 4 (even)
  [W,  F,  D,  G,  G,  G,  G,  DL, W ],
  // row 5 (odd)
  [W,  WR, SA, G,  G,  G,  H,  WI, W ],
  // row 6 (even)
  [W,  W,  WI, SA, F,  H,  WR, W,  W ],
]

// 哪些地形是可建造的
export function isBuildable(terrain: TerrainType): boolean {
  return terrain === 'grass' || terrain === 'dirt' || terrain === 'sand'
}

// 所有可用的建筑（对应 Kenney Previews 中的 building-xxx.png）
export interface BuildingDef {
  type: string       // 后端存储的 type 值
  label: string      // 中文名
  img: string        // 图片路径 (/hex/building-xxx.png)
  cost: number       // 建造费用
  desc: string       // 简短描述
}

export const ALL_BUILDINGS: BuildingDef[] = [
  { type: 'building-house',        label: '小屋',     img: '/hex/building-house.png',        cost: 20,  desc: '温馨的小房子' },
  { type: 'building-cabin',        label: '木屋',     img: '/hex/building-cabin.png',        cost: 15,  desc: '树林里的木屋' },
  { type: 'building-farm',         label: '农场',     img: '/hex/building-farm.png',         cost: 25,  desc: '种满庄稼的农场' },
  { type: 'building-mill',         label: '风车',     img: '/hex/building-mill.png',         cost: 30,  desc: '随风旋转的风车' },
  { type: 'building-tower',        label: '瞭望塔',   img: '/hex/building-tower.png',        cost: 35,  desc: '守护基地的高塔' },
  { type: 'building-village',      label: '村庄',     img: '/hex/building-village.png',      cost: 40,  desc: '热闹的小村庄' },
  { type: 'building-market',       label: '市场',     img: '/hex/building-market.png',       cost: 30,  desc: '买卖东西的市场' },
  { type: 'building-mine',         label: '矿场',     img: '/hex/building-mine.png',         cost: 35,  desc: '挖矿产出宝石' },
  { type: 'building-sheep',        label: '牧场',     img: '/hex/building-sheep.png',        cost: 25,  desc: '养着可爱的羊' },
  { type: 'building-smelter',      label: '冶炼厂',   img: '/hex/building-smelter.png',      cost: 40,  desc: '把矿石变成金属' },
  { type: 'building-archery',      label: '射箭场',   img: '/hex/building-archery.png',      cost: 30,  desc: '练习射箭的场地' },
  { type: 'building-castle',       label: '城堡',     img: '/hex/building-castle.png',       cost: 80,  desc: '宏伟的城堡！' },
  { type: 'building-watermill',    label: '水车',     img: '/hex/building-watermill.png',    cost: 35,  desc: '河边的水车磨坊' },
  { type: 'building-wizard-tower', label: '巫师塔',   img: '/hex/building-wizard-tower.png', cost: 60,  desc: '神秘的魔法塔' },
  { type: 'building-dock',         label: '码头',     img: '/hex/building-dock.png',         cost: 30,  desc: '停靠小船的码头' },
  { type: 'building-port',         label: '港口',     img: '/hex/building-port.png',         cost: 45,  desc: '大船的港口' },
  { type: 'building-walls',        label: '城墙',     img: '/hex/building-walls.png',        cost: 50,  desc: '坚固的城墙' },
  { type: 'building-wall',         label: '围墙',     img: '/hex/building-wall.png',         cost: 25,  desc: '保护村庄的围墙' },
]
