import { useEffect, useState } from 'react'

/** Simula la carga inicial hasta que existan datos reales. */
export function useInitialLoading(ms = 600) {
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return loading
}
