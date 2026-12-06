import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { devApi } from './server/devApi.ts'

export default defineConfig(({ mode }) => {
  // Se lee solo en el servidor: sin prefijo VITE_, no entra en el bundle.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ['ADMIN_', 'AUTH_', 'SUPABASE_', 'GROQ_', 'TELEGRAM_', 'CALLMEBOT_', 'VAPID_', 'CRON_', 'GEMINI_']))
  // WhatsApp exige una URL absoluta en `og:image`. Vercel informa el dominio solo.
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const siteUrl = process.env.SITE_URL ?? (vercelHost ? `https://${vercelHost}` : '')
  return {
    plugins: [
      react(),
      tailwindcss(),
      devApi(),
      { name: 'site-url', transformIndexHtml: (html: string) => html.replaceAll('%SITE_URL%', siteUrl) },
    ],
  }
})
