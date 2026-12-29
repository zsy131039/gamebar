import { defineConfig, loadEnv } from 'vite'
import { copyFile, mkdir, cp, access } from 'node:fs/promises'
import { join } from 'node:path'
function publicKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const fields = [env.VITE_GAME_WSS, env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY]
  if (fields.some(Boolean) || process.env.REQUIRE_PUBLIC_CONFIG === 'true') {
    if (
      !/^wss:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(fields[0]) ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(fields[1]) ||
      !publicKey(fields[2])
    )
      throw Error('请检查公开配置，只允许 WSS、HTTPS 项目地址和 anon 或 publishable key')
  }
  return {
    base: '/gamebar/',
    publicDir: command === 'build' ? false : 'public',
    server: { hmr: false },
    build: { target: 'es2022' },
    plugins: [
      {
        name: 'pages-login',
        async writeBundle(opts) {
          const dir = opts.dir ?? 'dist'
          // 发布两档角色、头饰与耳机，排除旧版全身模型和已改为程序生成的衣物。
          await cp('public/wardrobe', join(dir, 'wardrobe'), {
            recursive: true,
            filter: (path) => !path.endsWith('.glb') || /[\\/](?:base|portrait|07|25|26|27|29)\.glb$/.test(path),
          })
          for (const id of ['F38', 'M39'])
            for (const lod of ['', 'lite'])
              for (const file of ['base.glb', 'portrait.glb'])
                await access(join(dir, 'wardrobe', id, lod, file))
          await mkdir(join(dir, 'login'), { recursive: true })
          await copyFile(join(dir, 'index.html'), join(dir, 'login', 'index.html'))
        },
      },
    ],
  }
})
