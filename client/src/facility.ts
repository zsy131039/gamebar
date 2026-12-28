import * as T from 'three'
import { type Layout, fuses, gate, switchBox, tile } from '../../shared/src/lockdown.ts'
import { block } from './models.ts'
function finish(kind: 'wall' | 'floor' | 'roof') {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 512
  const c = sheet.getContext('2d')!
  const wall = kind === 'wall'
  c.fillStyle = wall ? '#929a94' : kind === 'floor' ? '#51585a' : '#373f42'
  c.fillRect(0, 0, 512, 512)
  if (wall) {
    c.fillStyle = '#34555b'
    c.fillRect(0, 273, 512, 239)
    c.fillStyle = '#b17c36'
    c.fillRect(0, 249, 512, 11)
    c.fillStyle = '#1b282e'
    c.fillRect(0, 471, 512, 41)
    for (let j = 0; j < 150; j++) {
      c.fillStyle = 'rgba(36,27,19,.12)'
      c.fillRect(Math.random() * 512, 0, Math.random() * 8, Math.random() * 155)
    }
  } else if (kind === 'floor') {
    c.fillStyle = '#c29543'
    for (const dx of [29, 475]) c.fillRect(dx, 0, 8, 512)
    c.fillStyle = '#20292b'
    c.fillRect(0, 0, 21, 512)
    c.fillRect(491, 0, 21, 512)
  }
  c.strokeStyle = '#202726'
  c.lineWidth = 3
  for (let i = 0; i < 512; i += 256)
    for (let j = 0; j < 512; j += wall ? 512 : 256) {
      c.strokeRect(i, j, 256, wall ? 512 : 256)
      for (const dx of [12, 244])
        for (const dy of [12, wall ? 500 : 244]) {
          c.fillStyle = '#283336'
          c.fillRect(i + dx, j + dy, 5, 5)
        }
    }
  for (let i = 0; i < 17500; i++) {
    c.fillStyle = 'rgba(12,18,21,' + Math.random() * 0.35 + ')'
    c.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 6, Math.random() * 4)
  }
  const t = new T.CanvasTexture(sheet)
  t.colorSpace = T.SRGBColorSpace
  return new T.MeshStandardMaterial({ map: t, roughness: 0.76 })
}
// 静态结构按材质合批，房间数量不影响网络消息大小。
export function facility(scene: T.Scene, map: Layout) {
  const plan = map.grid
  const floor = (x: number, z: number) => !!plan[z]?.[x] && plan[z][x] !== '#'
  const bins = new Map<string, T.Matrix4[]>()
  const wall = finish('wall'),
    deck = finish('floor'),
    roof = finish('roof')
  function add(key: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key)!.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  }
  for (let z = 0; z < plan.length; z++)
    for (let x = 0; x < plan[z].length; x++) {
      const X = (x + 0.5) * tile,
        Z = (z + 0.5) * tile
      if (!floor(x, z)) {
        add(x < 8 ? 'west' : x > 16 ? 'east' : 'wall', X, 1.65, Z, tile, 3.3, tile)
        continue
      }
      if (plan[z][x] === 'X') {
        // 堆货、倒塌的设备架和成排的通风机。
        const type = (x * 13 + z * 5) % 3
        for (let i = 0; i < (type === 2 ? 3 : 2); i++) {
          const u = X + (i === 0 ? -0.82 : 0.82),
            v = Z + (i === 2 ? 0.85 : -0.23),
            h = type === 0 ? 1.66 + i * 0.7 : type === 1 ? 2.85 : 1.27
          add(
            type === 0 ? '#835644' : type === 1 ? '#516772' : '#384350',
            u,
            h / 2,
            v,
            1.55,
            h,
            i === 2 ? 1.05 : 2.12,
          )
          for (const k of [-1, 1]) {
            add('#202830', u, h * 0.71, v + k * 1.066, 1.56, 0.25, 0.047)
            add('!#a56c34', u, h * 0.71, v + k * 1.092, 0.43, 0.075, 0.024)
            for (const a of [-0.66, 0.66]) add('#303842', u + a, h * 0.5, v + k * 1.08, 0.08, h, 0.07)
          }
        }
        add('#303842', X, 0.37, Z + 1.05, 3.5, 0.74, 1.33)
      }
      if (z === 7 || z === 13 || x === 3 || x === 19) {
        add(x < 8 ? '!#a56c34' : x > 16 ? '!#4c8d88' : '!#7c678d', X, 0.011, Z, 0.6, 0.016, 0.04)
      }
      add('deck', X, -0.055, Z, tile, 0.11, tile)
      add('roof', X, 3.34, Z, tile, 0.08, tile)
      // 仓库的承重梁、冷却机房的排风格栅与泵区导向灯。
      if (x < 8 && z % 3 === 1) {
        add('#835644', X, 2.88, Z, tile, 0.31, 0.18)
        for (const i of [-1, 1]) add('#303842', X + i * 1.17, 3.02, Z, 0.15, 0.64, 0.32)
      } else if (x > 16 && z % 2 === 0) {
        add('#202830', X, 3.179, Z, 1.17, 0.18, 1.43)
        for (let i = -3; i <= 3; i++) add('#6c8380', X, 3.066, Z + 0.169 * i, 1.26, 0.052, 0.079)
      }
      const side = !floor(x, z - 1) && !floor(x, z + 1)
      const steel = '#303842'
      for (const sign of [-1, 1]) {
        const n = sign * 1.63
        add(steel, X + (side ? 0 : n), 3.1, Z + (side ? n : 0), side ? tile : 0.18, 0.21, side ? 0.18 : tile)
        add(
          sign < 0 ? '#995136' : '#6c8380',
          X + (side ? 0 : n * 0.8),
          3.09,
          Z + (side ? n * 0.8 : 0),
          side ? tile : 0.105,
          0.125,
          side ? 0.105 : tile,
        )
        if (floor(x + sign, z)) continue
        add(steel, X + sign * 1.714, 1.65, Z + 1.55, 0.14, 3.3, 0.15)
        add('!#a56c34', X + sign * 1.624, 0.46, Z + 1.55, 0.044, 0.09, 0.16)
      }
      if ((x + z) % 3 === 0 || (x === 12 && z === 15)) {
        add(steel, X, 3.14, Z, side ? 1.7 : 0.52, 0.16, side ? 0.52 : 1.7)
        add(
          (x * z) % 7 === 0 ? '!#b53e2d' : '!#658680',
          X,
          3.045,
          Z,
          side ? 1.53 : 0.4,
          0.044,
          side ? 0.4 : 1.53,
        )
      }
    }
  const cube = new T.BoxGeometry()
  const west = wall.clone(),
    east = wall.clone()
  west.color.set('#ffab7d')
  east.color.set('#83c4ed')
  for (const [key, ms] of bins) {
    const mat =
      key === 'west'
        ? west
        : key === 'east'
          ? east
          : key === 'wall'
            ? wall
            : key === 'deck'
              ? deck
              : key === 'roof'
                ? roof
                : key.startsWith('!')
                  ? new T.MeshBasicMaterial({ color: key.slice(1) })
                  : new T.MeshStandardMaterial({ color: key })
    const batch = new T.InstancedMesh(cube, mat, ms.length)
    ms.forEach((m, i) => batch.setMatrixAt(i, m))
    scene.add(batch)
  }
  const stations = [...fuses, switchBox, gate].map((p, i) => {
    const g = new T.Group()
    g.position.set(p.x * tile, 0, p.z * tile)
    scene.add(g)
    if (i < 3) {
      block(g, 0, 0.59, 0, 0.23, 0.85, 0.23, '#ecaa31')
      for (const y of [0.14, 1.04]) block(g, 0, y, 0, 0.34, 0.16, 0.34, '#313945')
      block(g, 0, 0.59, 0, 0.27, 0.39, 0.27, '#fdec85', true)
    } else {
      block(g, 0, 0.85, 0, i === 3 ? 0.89 : 1.42, 1.7, 0.35, '#293841')
      for (const s of [-1, 1])
        block(
          g,
          (i === 3 ? 0.44 : 0.71) * s,
          1.11,
          0,
          0.08,
          2.22,
          0.43,
          i === 3 ? '#ffb447' : '#70ffc8',
          true,
        )
      block(g, 0, 1.57, 0, 1, 0.19, 0.37, '#243345')
    }
    const sheet = document.createElement('canvas')
    sheet.width = 256
    sheet.height = 72
    const c = sheet.getContext('2d')!
    c.fillStyle = '#11252d'
    c.fillRect(0, 0, 256, 72)
    c.fillStyle = i === 4 ? '#68ffcc' : '#ffd073'
    c.font = 'bold 36px sans-serif'
    c.textAlign = 'center'
    c.fillText(['01 保险丝', '02 保险丝', '03 保险丝', '总配电箱', '出口 EXIT'][i], 128, 49)
    const map = new T.CanvasTexture(sheet)
    map.colorSpace = T.SRGBColorSpace
    const label = new T.Sprite(new T.SpriteMaterial({ map }))
    label.scale.set(1.76, 0.495, 1)
    label.position.y = 2.28
    g.add(label)
    return g
  })
  const gates = map.doors.map(({ x, z, alongX }, i) => {
    const g = new T.Group(),
      slab = new T.Group()
    scene.add(g)
    g.add(slab)
    g.position.set(x * tile, 0, z * tile)
    if (alongX) g.rotation.y = Math.PI / 2
    block(slab, 0, 1.53, 0, 3.58, 3.06, 3.53, '#304851')
    for (const k of [-1, 1]) {
      block(g, 0, 3.04, 1.78 * k, 3.58, 0.43, 0.12, '#202830')
      block(g, 0, 3.03, 1.86 * k, 2.8, 0.063, 0.04, '#68ffcc', true)
      block(slab, 0, 1.58, 1.78 * k, 0.044, 2.86, 0.038, '#17252b')
      for (let n = -3; n <= 3; n++) {
        const line = block(slab, n * 0.42, 0.51, k * 1.78, 0.22, 0.4, 0.038, '#e99c48')
        line.rotation.z = 0.44
      }
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 120
      const c = canvas.getContext('2d')!
      c.fillStyle = '#15262a'
      c.fillRect(0, 0, 512, 120)
      c.fillStyle = '#83f1cd'
      c.textAlign = 'center'
      c.font = 'bold 55px sans-serif'
      c.fillText('捷径  /  隔离门 0' + (i + 1), 256, 80)
      const tex = new T.CanvasTexture(canvas)
      tex.colorSpace = T.SRGBColorSpace
      const label = new T.Mesh(new T.PlaneGeometry(2.4, 0.56), new T.MeshBasicMaterial({ map: tex }))
      label.position.set(0, 1.68, k * 1.82)
      label.rotation.y = k === 1 ? 0 : Math.PI
      slab.add(label)
    }
    return slab
  })
  const zones: [number, number, string, string][] = [
    [3, 1, 'A1   仓储区  /  01 保险丝', '#ffc083'],
    [12, 3, 'B2   供电中心', '#bfaae9'],
    [20, 1, 'C3   冷却机房  /  02', '#82e4ec'],
    [4, 13, 'A2   装卸站  /  03', '#ffc083'],
    [21, 17, 'C4   紧急出口  →', '#7be9c8'],
  ]
  for (const [x, z, label, paint] of zones) {
    const sheet = document.createElement('canvas')
    sheet.width = 512
    sheet.height = 96
    const c = sheet.getContext('2d')!
    c.fillStyle = '#162126'
    c.fillRect(0, 0, 512, 96)
    c.fillStyle = paint
    c.fillRect(0, 0, 10, 96)
    c.fillRect(502, 0, 10, 96)
    c.textAlign = 'center'
    c.font = 'bold 39px sans-serif'
    c.fillText(label, 256, 62)
    const tex = new T.CanvasTexture(sheet)
    tex.colorSpace = T.SRGBColorSpace
    const sign = new T.Sprite(new T.SpriteMaterial({ map: tex }))
    sign.position.set((x + 0.5) * tile, 2.56, (z + 0.5) * tile)
    sign.scale.set(2.9, 0.544, 1)
    scene.add(sign)
  }
  const sign = document.createElement('canvas')
  sign.width = 768
  sign.height = 412
  const ink = sign.getContext('2d')!
  ink.fillStyle = '#16272a'
  ink.fillRect(0, 0, 768, 412)
  ink.strokeStyle = '#93aca1'
  ink.lineWidth = 5
  ink.strokeRect(10, 10, 748, 392)
  ink.fillStyle = '#ffc050'
  for (let i = 0; i < 20; i++) {
    ink.beginPath()
    ink.moveTo(17 + i * 37, 26)
    ink.lineTo(34 + i * 37, 26)
    ink.lineTo(49 + i * 37, 54)
    ink.lineTo(32 + i * 37, 54)
    ink.fill()
  }
  ink.textAlign = 'center'
  ink.fillStyle = '#fff6de'
  ink.font = '900 151px sans-serif'
  ink.fillText('B4', 384, 210)
  ink.font = 'bold 36px sans-serif'
  ink.fillText('地 下 隔 离 区', 384, 270)
  ink.fillStyle = '#ffca62'
  ink.font = 'bold 40px sans-serif'
  ink.fillText('←  西侧机房　　　东侧通道  →', 384, 359)
  const tex = new T.CanvasTexture(sign)
  tex.colorSpace = T.SRGBColorSpace
  const panel = new T.Mesh(new T.PlaneGeometry(2.66, 1.43), new T.MeshBasicMaterial({ map: tex }))
  panel.scale.set(0.78, 0.51, 1)
  panel.position.set(tile * 12.5, 2.78, tile * 15 + 0.016)
  scene.add(panel)
  for (const dx of [-1.51, 1.51]) {
    block(scene, tile * 12.5 + dx, 1.87, tile * 15 + 0.044, 0.11, 1.62, 0.08, '#232526')
    block(scene, tile * 12.5 + dx, 1.87, tile * 15 + 0.092, 0.057, 1.43, 0.04, '#ff6042', true)
  }
  return [...stations, ...gates]
}
