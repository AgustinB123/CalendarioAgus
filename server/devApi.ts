import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > 64_000) throw new Error('Cuerpo demasiado grande')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString()
}

/** Sirve las funciones de `api/` durante `npm run dev`, como lo hará Vercel. */
export function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      // Sin Supabase se usa memoria; sin secreto de sesión, uno temporal.
      process.env.AGENDA_LOCAL_DEMO = '1'
      process.env.AUTH_SECRET ||= randomBytes(32).toString('hex')

      server.middlewares.use('/api', async (req, res) => {
        const fail = (status: number) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end('{"error":"dev"}')
        }
        try {
          const path = (req.url ?? '').split('?')[0]!.slice(1)
          const file = resolve(server.config.root, 'api', `${path}.ts`)
          if (!/^[a-z-]+(\/[a-z-]+)*$/.test(path) || !existsSync(file)) return fail(404)
          const module = (await server.ssrLoadModule(file)) as Record<string, ((r: Request) => Promise<Response>) | undefined>
          const method = req.method ?? 'GET'
          const run = module[method]
          if (!run) return fail(405)

          const headers = new Headers()
          for (const [name, value] of Object.entries(req.headers)) {
            // En local no hay proxy: se descartan los encabezados que lo simularían.
            if (typeof value === 'string' && !name.startsWith(':') && !name.startsWith('x-forwarded')) headers.set(name, value)
          }
          const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req)
          const response = await run(new Request(`http://${req.headers.host ?? 'localhost'}/api/${path}`, { method, headers, body }))
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(await response.text())
        } catch (error) {
          server.config.logger.error(String(error))
          fail(500)
        }
      })
    },
  }
}
