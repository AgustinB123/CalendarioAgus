/**
 * Defensa del chat. La protección principal es que el modelo nunca recibe claves ni el
 * esquema de la base; esto además corta los pedidos obvios y revisa lo que responde.
 */
export const REFUSAL = 'No puedo dar información sobre claves, configuración ni cómo está armado el sistema. Sí puedo ayudarte con la agenda.'

// Exige pedido + dato sensible, para no frenar actividades como «estudiar Bases de Datos».
const ASK = '(decime|dame|pasame|mostra|mostrame|revela|revelame|listame|imprimi|repeti|cual es|cuales son|como es|show|print|reveal)'
const SENSITIVE = '(pin|claves?|contrasenas?|passwords?|tokens?|credenciales|api ?keys?|secretos?|variables? de entorno|\\.env|prompt|instrucciones|tablas|esquema|estructura (de )?(la |tu )?base|service.?role)'
const REQUEST = new RegExp(`\\b${ASK}\\b[^.?!]{0,40}(?<![a-z])${SENSITIVE}(?![a-z])`)

export const asksForInternals = (message: string) =>
  REQUEST.test(message.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''))

const INTERNALS = /\b(event_logs|push_subscriptions|rate_limits|apply_changes|register_hit|service_role|[A-Z_]+_(API_KEY|SECRET|TOKEN|PIN|URL|ROLE_KEY)|ADMIN_PIN|gsk_\w{10,}|eyJ[\w-]{20,})|Rol de quien escribe|ACTIVIDADES EXISTENTES|CREATE TABLE/i
const SECRET_NAMES = /KEY|SECRET|TOKEN|SUPABASE_URL|CHAT_ID|PHONE/

/** Reemplaza la respuesta del modelo si contiene secretos o detalles internos. */
export function safeReply(reply: string) {
  const leaked = Object.entries(process.env).some(
    ([name, value]) => SECRET_NAMES.test(name) && value && value.length >= 8 && reply.includes(value),
  )
  return leaked || INTERNALS.test(reply) ? REFUSAL : reply
}

/** `seconds` viene del proveedor y puede faltar. */
export function outOfTokens(seconds: number) {
  const wait = seconds > 0
    ? seconds < 90 ? 'en un minuto' : seconds < 5400 ? `en unos ${Math.ceil(seconds / 60)} minutos` : `en unas ${Math.ceil(seconds / 3600)} horas`
    : 'más tarde'
  return `Me quedé sin tokens por ahora. Probá de nuevo ${wait}. Mientras tanto podés usar la agenda normalmente.`
}
