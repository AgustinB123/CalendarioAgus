import { MAX_HISTORY } from '../src/lib/history.js'
import { requireAdmin } from './_lib/auth.js'
import { handler, json } from './_lib/http.js'
import { getStore } from './_lib/store.js'

export const GET = handler(async (request) => {
  requireAdmin(request)
  return json({ history: await getStore().listLogs(MAX_HISTORY) })
})
