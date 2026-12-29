import type { Look } from '../../shared/src/protocol.ts'
import type { Studio } from './studio.ts'

// 大厅、好友和桌游共用一台离屏相机，换装后重新绘制带配饰的头像。
// 只缓存小尺寸成图。没有 WebGL 时保留对应的人物预览图。
const portraits = new Map<string, string>()
let busy = false
const images = () => Array.from(document.querySelectorAll<HTMLImageElement>('img[data-look]'))
function update() {
  const missing = new Map<string, Look>()
  for (const img of images()) {
    const id = img.dataset.look!
    const src = portraits.get(id)
    if (src) {
      if (img.src !== src) img.src = src
      continue
    }
    const look = JSON.parse(decodeURIComponent(id)) as Look
    if (
      Object.keys(look.wear ?? {}).some((k) => k !== 'shoes' && k !== 'pants') &&
      img.getBoundingClientRect().top < innerHeight + 300
    )
      missing.set(id, look)
  }
  return missing
}
export async function drawPortraits() {
  if (!update().size || busy) return
  busy = true
  let studio: Studio | undefined
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;left:-300px;top:0;width:112px;height:112px;pointer-events:none'
  canvas.setAttribute('aria-hidden', 'true')
  try {
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
    if (!update().size) return
    const { Studio } = await import('./studio.ts')
    document.body.append(canvas)
    studio = new Studio(canvas)
    const tried = new Set<string>()
    for (let i = 0; i < 12; i++) {
      if (i) await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
      const entry = Array.from(update()).find(([id]) => !tried.has(id))
      if (!entry) break
      const [key, look] = entry
      tried.add(key)
      await studio.show(look, true)
      studio.render(1.46, 0.905)
      if (portraits.size >= 32) portraits.delete(portraits.keys().next().value!)
      portraits.set(key, canvas.toDataURL('image/webp'))
    }
    update()
  } catch {
    /* 离线或不支持 WebGL 时显示静态人物头像。 */
  } finally {
    studio?.dispose()
    canvas.remove()
    busy = false
  }
}
