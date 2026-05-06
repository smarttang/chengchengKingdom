import { useEffect, useRef, useCallback } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { isBuildable } from '../data/mapData'
import type { MapCell } from '../data/mapData'
import type { Building } from '../store/gameStore'

const HEX_W = 1.0
const HEX_H = Math.sqrt(3) / 2

function hexToWorld(col: number, row: number): [number, number, number] {
  const x = col * HEX_W * 0.75
  const z = row * HEX_H + (col % 2 === 1 ? HEX_H / 2 : 0)
  return [x, 0, z]
}

function worldToHex(x: number, z: number): [number, number] {
  const col = Math.round(x / (HEX_W * 0.75))
  const row = Math.round((z - (col % 2 === 1 ? HEX_H / 2 : 0)) / HEX_H)
  return [col, row]
}

const globalModelCache = new Map<string, THREE.Group>()

let sharedColormap: THREE.Texture | null = null
function getColormap(): Promise<THREE.Texture> {
  if (sharedColormap) return Promise.resolve(sharedColormap)
  return new Promise((resolve) => {
    new THREE.TextureLoader().load('/models/Textures/colormap.png', (tex) => {
      tex.flipY = false
      tex.colorSpace = THREE.SRGBColorSpace
      sharedColormap = tex
      resolve(tex)
    }, undefined, () => {
      const c = document.createElement('canvas'); c.width = c.height = 1
      const ctx = c.getContext('2d')!; ctx.fillStyle = '#88bb88'; ctx.fillRect(0, 0, 1, 1)
      sharedColormap = new THREE.CanvasTexture(c)
      resolve(sharedColormap)
    })
  })
}

let charColormap: THREE.Texture | null = null
function getCharColormap(): Promise<THREE.Texture> {
  if (charColormap) return Promise.resolve(charColormap)
  return new Promise((resolve) => {
    new THREE.TextureLoader().load('/characters/Textures/colormap.png', (tex) => {
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace
      charColormap = tex; resolve(tex)
    }, undefined, () => {
      getColormap().then(t => { charColormap = t; resolve(t) })
    })
  })
}

interface CharacterState {
  mesh: THREE.Group
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  progress: number
  speed: number
  type: 'friendly' | 'enemy'
  targetBuildingKey?: string
  hp?: number
  unitIndex?: number
  combatCooldown?: number
}

export interface HexSceneProps {
  mapData: MapCell[][]
  mapCols: number
  mapRows: number
  buildings: Building[]
  buildingHp?: Map<number, number>
  onCellClick: (col: number, row: number) => void
  onEnemyAttack?: (buildingKey: string, damage: number) => void
  shieldEndAtMs?: number | null
  onRedKilled?: () => void
  /** 绿小人数量（由营地等级等决定） */
  greenUnitCount?: number
  /** 每个绿小人当前 HP */
  greenUnitsHp?: number[]
  onGreenDamaged?: (index: number, newHp: number) => void
  /** 点击绿小人时打开小人面板 */
  onGreenUnitClick?: () => void
  /** 是否白天（按服务器时间） */
  isDaytime?: boolean
  /** 天气类型 */
  weatherType?: 'sunny' | 'rain' | 'storm' | 'typhoon'
}

export function HexScene({ mapData, mapCols, mapRows, buildings, buildingHp, onCellClick, onEnemyAttack, shieldEndAtMs, onRedKilled, greenUnitCount = 3, greenUnitsHp = [], onGreenDamaged, onGreenUnitClick, isDaytime = true, weatherType = 'sunny' }: HexSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const buildingMeshesRef = useRef<Map<string, THREE.Group>>(new Map())
  const hpBarsRef = useRef<Map<string, THREE.Mesh>>(new Map())
  const damageRingsRef = useRef<Map<string, THREE.Mesh>>(new Map())
  const charactersRef = useRef<CharacterState[]>([])
  const characterPickMeshesRef = useRef<{ mesh: THREE.Mesh; unitIndex: number }[]>([])
  const raycasterRef = useRef(new THREE.Raycaster())
  const mouseRef = useRef(new THREE.Vector2())
  const hitTargetsRef = useRef<{ mesh: THREE.Mesh; col: number; row: number }[]>([])
  const buildableCellsRef = useRef<[number, number][]>([])
  const raidTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firstRaidScheduledRef = useRef(false)
  const onEnemyAttackRef = useRef(onEnemyAttack)
  const onRedKilledRef = useRef(onRedKilled)
  const onGreenDamagedRef = useRef(onGreenDamaged)
  const onGreenUnitClickRef = useRef(onGreenUnitClick)
  onEnemyAttackRef.current = onEnemyAttack
  onRedKilledRef.current = onRedKilled
  onGreenDamagedRef.current = onGreenDamaged
  onGreenUnitClickRef.current = onGreenUnitClick
  const greenUnitsHpRef = useRef<number[]>(greenUnitsHp)
  greenUnitsHpRef.current = greenUnitsHp
  const weatherRef = useRef(weatherType)
  weatherRef.current = weatherType
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null)
  const hemisphereLightRef = useRef<THREE.HemisphereLight | null>(null)
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null)
  const rainRef = useRef<THREE.Points | null>(null)

  const loadModel = useCallback((name: string, basePath = '/models/'): Promise<THREE.Group> => {
    const cacheKey = basePath + name
    if (globalModelCache.has(cacheKey)) return Promise.resolve(globalModelCache.get(cacheKey)!.clone())

    return new Promise((resolve) => {
      const mtlL = new MTLLoader(); mtlL.setPath(basePath); mtlL.setResourcePath(basePath)
      mtlL.load(`${name}.mtl`, (mats) => {
        mats.preload()
        const objL = new OBJLoader(); objL.setMaterials(mats); objL.setPath(basePath)
        objL.load(`${name}.obj`, (obj) => {
          const getMap = basePath.includes('characters') ? getCharColormap : getColormap
          getMap().then((tex) => {
            obj.traverse(ch => {
              if (ch instanceof THREE.Mesh) {
                const m = ch.material
                if ((m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshStandardMaterial) && !m.map) {
                  m.map = tex; m.needsUpdate = true
                }
              }
            })
            globalModelCache.set(cacheKey, obj); resolve(obj.clone())
          })
        }, undefined, () => fallback(cacheKey, resolve))
      }, undefined, () => fallback(cacheKey, resolve))
    })
  }, [])

  function fallback(key: string, resolve: (g: THREE.Group) => void) {
    const geo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 6)
    const mat = new THREE.MeshLambertMaterial({ color: 0x55aa55 })
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat))
    globalModelCache.set(key, g); resolve(g.clone())
  }

  // Create HP bar mesh
  function createHpBar(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(0.5, 0.06)
    const mat = new THREE.MeshBasicMaterial({ color: 0x44dd44, side: THREE.DoubleSide, depthTest: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.renderOrder = 998
    return mesh
  }

  // 被攻击建筑底部红圈
  function createDamageRing(): THREE.Mesh {
    const geo = new THREE.RingGeometry(0.4, 0.52, 32)
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2222, side: THREE.DoubleSide, depthTest: true })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = 0.01
    mesh.renderOrder = 997
    return mesh
  }

  // Init scene
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    const fogFar = Math.max(25, mapCols * 1.2)
    sceneRef.current = scene
    scene.background = new THREE.Color(isDaytime ? 0x87CEEB : 0x0a0a18)
    scene.fog = new THREE.Fog(isDaytime ? 0x87CEEB : 0x0a0a18, fogFar * 0.4, fogFar)

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 200)
    const cx = (mapCols - 1) * HEX_W * 0.75 / 2, cz = (mapRows - 1) * HEX_H / 2
    const dist = Math.max(5, mapCols * 0.5)
    camera.position.set(cx + dist * 0.6, dist, cz + dist)
    camera.lookAt(cx, 0, cz)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true; controls.dampingFactor = 0.1
    controls.maxPolarAngle = Math.PI / 2.2; controls.minDistance = 2
    controls.maxDistance = Math.max(14, mapCols * 1.5)
    controls.target.set(cx, 0, cz)
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }

    const ambient = new THREE.AmbientLight(0xffffff, isDaytime ? 0.5 : 0.15)
    const hemi = new THREE.HemisphereLight(isDaytime ? 0x87CEEB : 0x223366, 0x556633, isDaytime ? 0.6 : 0.25)
    const dl = new THREE.DirectionalLight(0xffffff, isDaytime ? 1.0 : 0.25)
    dl.position.set(5, 10, 5)
    scene.add(ambient); scene.add(hemi); scene.add(dl)
    ambientLightRef.current = ambient
    hemisphereLightRef.current = hemi
    directionalLightRef.current = dl

    const rainCount = 450
    const rainGeo = new THREE.BufferGeometry()
    const rainPos = new Float32Array(rainCount * 3)
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * mapCols * 2
      rainPos[i * 3 + 1] = Math.random() * 25
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * mapRows * 2
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
    const rainMat = new THREE.PointsMaterial({ color: 0xaaaaee, size: 0.08, transparent: true, opacity: 0.6 })
    const rainMesh = new THREE.Points(rainGeo, rainMat)
    rainMesh.visible = weatherType === 'rain' || weatherType === 'storm' || weatherType === 'typhoon'
    scene.add(rainMesh)
    rainRef.current = rainMesh

    const hitTargets: { mesh: THREE.Mesh; col: number; row: number }[] = []
    const buildableCells: [number, number][] = []
    hitTargetsRef.current = hitTargets
    buildableCellsRef.current = buildableCells

    mapData.forEach((rowData, row) => {
      rowData.forEach((cell, col) => {
        const [x, y, z] = hexToWorld(col, row)
        loadModel(cell.terrain).then(m => {
          if (!sceneRef.current) return
          m.position.set(x, y, z)
          m.traverse(child => {
            if (child instanceof THREE.Mesh && child.material) {
              const mat = child.material as THREE.MeshPhongMaterial
              if (mat.polygonOffset !== undefined) {
                mat.polygonOffset = true
                mat.polygonOffsetFactor = 1
                mat.polygonOffsetUnits = 2
              }
            }
          })
          scene.add(m)
        })
        if (isBuildable(cell.terrain)) {
          buildableCells.push([col, row])
          const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.02, 6)
          const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false })
          const hm = new THREE.Mesh(geo, mat); hm.position.set(x, 0.5, z); hm.renderOrder = 999
          scene.add(hm); hitTargets.push({ mesh: hm, col, row })
        }
      })
    })

    // Spawn friendly characters（数量与 HP 由 props 决定，可点击打开小人面板）
    const chars: CharacterState[] = []
    charactersRef.current = chars
    const pickMeshes: { mesh: THREE.Mesh; unitIndex: number }[] = []
    characterPickMeshesRef.current = pickMeshes
    const count = Math.min(Math.max(1, greenUnitCount), 10)
    for (let i = 0; i < count; i++) {
      const cell = buildableCells[Math.floor(Math.random() * buildableCells.length)]
      if (!cell) continue
      const hp = greenUnitsHp[i] ?? 100
      const [wx, , wz] = hexToWorld(cell[0], cell[1])
      loadModel('character-male-a', '/characters/').then(model => {
        model.scale.setScalar(0.4)
        model.position.set(wx, 0.15, wz)
        model.traverse(ch => {
          if (ch instanceof THREE.Mesh && ch.material) {
            const m = (ch.material as THREE.Material).clone() as THREE.MeshPhongMaterial
            m.color.set(0x66cc66); ch.material = m
          }
        })
        scene.add(model)
        const from = new THREE.Vector3(wx, 0.15, wz)
        chars.push({ mesh: model, fromPos: from.clone(), toPos: from.clone(), progress: 1, speed: 0.3 + Math.random() * 0.2, type: 'friendly', hp, unitIndex: i, combatCooldown: 0 })
        const pickGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6)
        const pickMat = new THREE.MeshBasicMaterial({ visible: false })
        const pickMesh = new THREE.Mesh(pickGeo, pickMat)
        pickMesh.position.set(wx, 0.3, wz)
        scene.add(pickMesh)
        pickMeshes.push({ mesh: pickMesh, unitIndex: i })
      })
    }

    function trySpawnEnemy() {
      const shieldEnd = typeof shieldEndAtMs === 'number' ? shieldEndAtMs : 0
      if (Date.now() < shieldEnd) return
      spawnEnemy()
    }
    // 首次袭击 60–90 秒内，之后每 8–15 分钟
    if (!firstRaidScheduledRef.current) {
      firstRaidScheduledRef.current = true
      const firstDelay = 60 * 1000 + Math.random() * 30 * 1000
      raidTimerRef.current = setTimeout(() => {
        trySpawnEnemy()
        function scheduleRaid() {
          const minMs = 8 * 60 * 1000
          const maxMs = 15 * 60 * 1000
          const delay = minMs + Math.random() * (maxMs - minMs)
          raidTimerRef.current = setTimeout(() => {
            trySpawnEnemy()
            scheduleRaid()
          }, delay)
        }
        scheduleRaid()
      }, firstDelay)
    }

    function spawnEnemy() {
      if (buildableCells.length === 0) return
      const targetCell = buildableCells[Math.floor(Math.random() * buildableCells.length)]
      const [tx, , tz] = hexToWorld(targetCell[0], targetCell[1])
      const edge = Math.random() < 0.5 ? [0, Math.floor(Math.random() * mapRows)] : [mapCols - 1, Math.floor(Math.random() * mapRows)]
      const [ex, , ez] = hexToWorld(edge[0], edge[1])

      loadModel('character-male-b', '/characters/').then(model => {
        model.scale.setScalar(0.4)
        model.position.set(ex, 0.15, ez)
        model.traverse(ch => {
          if (ch instanceof THREE.Mesh && ch.material) {
            const m = (ch.material as THREE.Material).clone() as THREE.MeshPhongMaterial
            m.color.set(0xcc3333); ch.material = m
          }
        })
        scene.add(model)
        const bKey = `${targetCell[0]},${targetCell[1]}`
        chars.push({
          mesh: model,
          fromPos: new THREE.Vector3(ex, 0.15, ez),
          toPos: new THREE.Vector3(tx, 0.15, tz),
          progress: 0, speed: 0.15, type: 'enemy', targetBuildingKey: bKey,
          hp: 100,
          combatCooldown: 0,
        })
      })
    }

    // Animation loop（移动、同格战斗、红人到达建筑扣血+奖励）
    const clock = new THREE.Clock()
    let frameId: number
    const COMBAT_CD = 1
    const animate = () => {
      frameId = requestAnimationFrame(animate)
      const dt = clock.getDelta()
      controls.update()

      const friends = chars.filter(c => c.type === 'friendly')
      const enemies = chars.filter(c => c.type === 'enemy')
      const hpFromParent = greenUnitsHpRef.current
      friends.forEach(f => {
        if (f.unitIndex !== undefined && hpFromParent[f.unitIndex] !== undefined) f.hp = hpFromParent[f.unitIndex]
      })

      // 同格战斗：绿/红互相造成 5–10 伤害，1 秒冷却
      for (const en of enemies) {
        if (en.hp !== undefined && en.hp <= 0) continue
        const [ec, er] = worldToHex(en.mesh.position.x, en.mesh.position.z)
        for (const fr of friends) {
          if (fr.hp !== undefined && fr.hp <= 0) continue
          const [fc, frr] = worldToHex(fr.mesh.position.x, fr.mesh.position.z)
          if (ec !== fc || er !== frr) continue
          en.combatCooldown = (en.combatCooldown ?? 0) - dt
          fr.combatCooldown = (fr.combatCooldown ?? 0) - dt
          if ((en.combatCooldown ?? 0) <= 0 && (fr.combatCooldown ?? 0) <= 0) {
            const dmgToEn = 5 + Math.floor(Math.random() * 6)
            const dmgToFr = 5 + Math.floor(Math.random() * 6)
            en.hp = (en.hp ?? 100) - dmgToEn
            fr.hp = (fr.hp ?? 100) - dmgToFr
            en.combatCooldown = COMBAT_CD
            fr.combatCooldown = COMBAT_CD
            if (fr.unitIndex !== undefined && onGreenDamagedRef.current) {
              onGreenDamagedRef.current(fr.unitIndex, Math.max(0, fr.hp))
            }
          }
        }
      }

      // Animate and remove dead
      for (let i = chars.length - 1; i >= 0; i--) {
        const ch = chars[i]
        if (ch.progress < 1) {
          ch.progress = Math.min(1, ch.progress + dt * ch.speed)
          ch.mesh.position.lerpVectors(ch.fromPos, ch.toPos, ch.progress)
        } else if (ch.type === 'friendly') {
          if (ch.hp !== undefined && ch.hp <= 0) {
            scene.remove(ch.mesh)
            const pickIdx = characterPickMeshesRef.current.findIndex(p => p.unitIndex === ch.unitIndex)
            if (pickIdx >= 0) {
              scene.remove(characterPickMeshesRef.current[pickIdx].mesh)
              characterPickMeshesRef.current.splice(pickIdx, 1)
            }
            chars.splice(i, 1)
            continue
          }
          const c = buildableCells[Math.floor(Math.random() * buildableCells.length)]
          if (c) {
            const [nx, , nz] = hexToWorld(c[0], c[1])
            ch.fromPos.copy(ch.mesh.position)
            ch.toPos.set(nx, 0.15, nz)
            ch.progress = 0
          }
        } else if (ch.type === 'enemy') {
          if (ch.hp !== undefined && ch.hp <= 0) {
            if (onRedKilledRef.current) onRedKilledRef.current()
            scene.remove(ch.mesh)
            chars.splice(i, 1)
            continue
          }
          const reached = ch.progress >= 1
          if (reached) {
            const dmg = 10 + Math.floor(Math.random() * 20)
            if (ch.targetBuildingKey && onEnemyAttackRef.current) {
              onEnemyAttackRef.current(ch.targetBuildingKey, dmg)
            }
            if (onRedKilledRef.current) onRedKilledRef.current()
            scene.remove(ch.mesh)
            chars.splice(i, 1)
          }
        }
      }

      characterPickMeshesRef.current.forEach(p => {
        const f = chars.find(c => c.type === 'friendly' && c.unitIndex === p.unitIndex)
        if (f) p.mesh.position.copy(f.mesh.position)
      })

      const w = weatherRef.current
      const rain = rainRef.current
      if (rain && (w === 'rain' || w === 'storm' || w === 'typhoon')) {
        rain.visible = true
        const pos = rain.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - dt * (w === 'typhoon' ? 18 : w === 'storm' ? 14 : 10)
          if (y < -2) y = 25
          pos.setY(i, y)
        }
        pos.needsUpdate = true
      } else if (rain) rain.visible = false

      hpBarsRef.current.forEach(bar => {
        bar.lookAt(camera.position)
      })

      renderer.render(scene, camera)
    }
    animate()

    const onResize = () => {
      const w = container.clientWidth, h = container.clientHeight
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', onResize)
      if (raidTimerRef.current) clearTimeout(raidTimerRef.current)
      firstRaidScheduledRef.current = false
      buildingMeshesRef.current.clear()
      hpBarsRef.current.clear()
      damageRingsRef.current.clear()
      controls.dispose(); renderer.dispose()
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement)
    }
  }, [mapData, mapCols, mapRows, loadModel, shieldEndAtMs, greenUnitCount])

  // 昼夜与天气变化时更新场景背景、雾、灯光与雨水显示
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const bg = isDaytime ? 0x87CEEB : 0x0a0a18
    if (scene.background instanceof THREE.Color) scene.background.set(bg)
    if (scene.fog) scene.fog.color.set(bg)
    const amb = ambientLightRef.current
    const hemi = hemisphereLightRef.current
    const dir = directionalLightRef.current
    if (amb) { amb.intensity = isDaytime ? 0.5 : 0.15 }
    if (hemi) {
      hemi.color.set(isDaytime ? 0x87CEEB : 0x223366)
      hemi.intensity = isDaytime ? 0.6 : 0.25
    }
    if (dir) dir.intensity = isDaytime ? 1.0 : 0.25
    const rain = rainRef.current
    if (rain) rain.visible = weatherType === 'rain' || weatherType === 'storm' || weatherType === 'typhoon'
  }, [isDaytime, weatherType])

  // Place buildings + HP bars
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const existing = buildingMeshesRef.current
    const bars = hpBarsRef.current
    const rings = damageRingsRef.current
    const currentKeys = new Set(buildings.map(b => `${b.pos_x},${b.pos_y}`))

    existing.forEach((group, key) => {
      if (!currentKeys.has(key)) {
        scene.remove(group); existing.delete(key)
        if (bars.has(key)) { scene.remove(bars.get(key)!); bars.delete(key) }
        if (rings.has(key)) { scene.remove(rings.get(key)!); rings.delete(key) }
      }
    })

    buildings.forEach(b => {
      const key = `${b.pos_x},${b.pos_y}`
      if (existing.has(key)) return
      const [x, , z] = hexToWorld(b.pos_x, b.pos_y)
      loadModel(b.type).then(model => {
        if (!sceneRef.current || buildingMeshesRef.current !== existing) return
        if (existing.has(key)) return
        model.position.set(x, 0, z); scene.add(model); existing.set(key, model)
        if (bars.has(key)) return
        const bar = createHpBar(); bar.position.set(x, 0.7, z); scene.add(bar); bars.set(key, bar)
      })
    })
  }, [buildings, loadModel])

  // Update HP bars + 被攻击建筑底部红圈
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const bars = hpBarsRef.current
    const rings = damageRingsRef.current
    if (!buildingHp) {
      rings.forEach((m) => { scene.remove(m) }); rings.clear()
      return
    }
    buildings.forEach(b => {
      const key = `${b.pos_x},${b.pos_y}`
      const bar = bars.get(key)
      if (!bar) return
      const maxHp = 80 + b.level * 40
      const curHp = buildingHp.get(b.id) ?? maxHp
      const ratio = Math.max(0, Math.min(1, curHp / maxHp))
      bar.scale.x = ratio
      const mat = bar.material as THREE.MeshBasicMaterial
      if (ratio > 0.5) mat.color.set(0x44dd44)
      else if (ratio > 0.25) mat.color.set(0xdddd44)
      else mat.color.set(0xdd4444)

      const damaged = curHp > 0 && curHp < maxHp
      if (damaged) {
        let ring = rings.get(key)
        if (!ring) {
          ring = createDamageRing()
          const [x, , z] = hexToWorld(b.pos_x, b.pos_y)
          ring.position.set(x, 0, z)
          scene.add(ring); rings.set(key, ring)
        }
      } else {
        if (rings.has(key)) { scene.remove(rings.get(key)!); rings.delete(key) }
      }
    })
  }, [buildings, buildingHp])

  // Click handler（格子建造 + 绿小人打开面板）
  useEffect(() => {
    const container = containerRef.current, camera = cameraRef.current
    if (!container || !camera) return
    const onClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycasterRef.current.setFromCamera(mouseRef.current, camera)
      const hitTargetMeshes = hitTargetsRef.current.map(t => t.mesh)
      const pickMeshes = characterPickMeshesRef.current.map(p => p.mesh)
      const allTargets = [...hitTargetMeshes, ...pickMeshes]
      const hits = raycasterRef.current.intersectObjects(allTargets)
      if (hits.length > 0) {
        const obj = hits[0].object
        const cell = hitTargetsRef.current.find(t => t.mesh === obj)
        if (cell) {
          onCellClick(cell.col, cell.row)
          return
        }
        const pick = characterPickMeshesRef.current.find(p => p.mesh === obj)
        if (pick && onGreenUnitClickRef.current) onGreenUnitClickRef.current()
      }
    }
    container.addEventListener('click', onClick)
    return () => container.removeEventListener('click', onClick)
  }, [onCellClick])

  return <div ref={containerRef} className="w-full h-full touch-manipulation" />
}
