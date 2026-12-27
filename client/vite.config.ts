import { defineConfig, loadEnv } from 'vite'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
function publicKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}
export default defineConfig(({ mode }) => {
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
    server: { hmr: false },
    build: { target: 'es2022' },
    plugins: [
      {
        name: 'pages-login',
        async writeBundle(opts) {
          const dir = opts.dir ?? 'dist'
          await mkdir(join(dir, 'login'), { recursive: true })
          await copyFile(join(dir, 'index.html'), join(dir, 'login', 'index.html'))
        },
      },
    ],
  }
})
