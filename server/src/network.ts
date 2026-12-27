import { Server, Room, ServerError, matchMaker, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import type { Server as HttpServer } from 'node:http'
import { Hall, GRACE_SECONDS } from './hall.ts'
import { friendly } from './store.ts'

export async function launch(
  hall: Hall,
  identify: (token: string) => Promise<string | null>,
  port: number,
  server?: HttpServer,
) {
  const bootstrap = crypto.randomUUID()
  class Lounge extends Room {
    static async onAuth(_token: string, options: { access?: string }) {
      if (typeof options?.access !== 'string' || options.access.length > 8192) return false
      const uid = await identify(options.access)
      if (!uid) throw new ServerError(401, '登录已失效，请重新登录')
      return { uid }
    }
    onCreate(options: { bootstrap?: string }) {
      if (options.bootstrap !== bootstrap) throw new ServerError(403, '请从大厅进入')
      this.roomId = 'gamebar'
      this.autoDispose = false
      this.patchRate = null
      this.maxMessagesPerSecond = 12
      this.onMessage('act', (client, action) => hall.action(client, action))
    }
    async onJoin(c: Client) {
      try {
        await hall.connect(c, c.auth.uid)
      } catch (e) {
        throw new ServerError(409, friendly(e))
      }
    }
    onDrop(c: Client) {
      hall.drop(c)
      this.allowReconnection(c, GRACE_SECONDS).catch(() => hall.disconnect(c))
    }
    onReconnect(c: Client) {
      hall.resume(c)
    }
    onLeave(c: Client) {
      hall.disconnect(c)
    }
    onDispose() {
      hall.shutdown()
    }
  }
  const app = new Server({
    transport: new WebSocketTransport({ server, maxPayload: 8192, perMessageDeflate: false }),
    greet: false,
    gracefullyShutdown: !server,
    express: (router) => {
      router.get('/health', (_req: unknown, res: import('node:http').ServerResponse) => {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end('{"ok":true}')
      })
    },
  })
  app.define('lounge', Lounge)
  await app.listen(port, server ? '127.0.0.1' : '0.0.0.0')
  await matchMaker.createRoom('lounge', { bootstrap })
  return app
}
