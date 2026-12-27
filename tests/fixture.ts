import { generate } from 'selfsigned'
import { createServer } from 'node:https'
import tls from 'node:tls'
import { Hall } from '../server/src/hall.ts'
import { launch } from '../server/src/network.ts'
import { localDb } from './local-db.ts'
export async function fixture() {
  const { db, store, ids } = await localDb()
  const keys = await generate([{ name: 'commonName', value: 'localhost' }], {
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: true },
      {
        name: 'subjectAltName',
        altNames: [
          { type: 7, ip: '127.0.0.1' },
          { type: 2, value: 'localhost' },
        ],
      },
    ],
  })
  const ca = tls.getCACertificates('default')
  tls.setDefaultCACertificates([...ca, keys.cert])
  const http = createServer({ key: keys.private, cert: keys.cert })
  const hall = new Hall(store, 4)
  const app = await launch(hall, async (t) => (ids.includes(t) ? t : null), 0, http)
  const port = (http.address() as { port: number }).port
  return {
    ids,
    db,
    hall,
    port,
    store,
    async close() {
      await app.gracefullyShutdown(false)
      http.closeAllConnections()
      http.close()
      tls.setDefaultCACertificates(ca)
      await db.close()
    },
  }
}
