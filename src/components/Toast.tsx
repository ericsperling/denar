// Kurzer Hinweis oben am Bildschirm, z. B. „2 Buchungen automatisch erstellt".
// Aufruf von überall: showToast('Text')
import { useEffect, useState } from 'react'

let listener: ((text: string) => void) | null = null

export function showToast(text: string) {
  listener?.(text)
}

export function Toast() {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    let timer: number | undefined
    listener = (t) => {
      setText(t)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setText(null), 3200)
    }
    return () => {
      listener = null
      window.clearTimeout(timer)
    }
  }, [])
  if (!text) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 safe-top">
      <div className="animate-rise mt-12 rounded-full border border-line-hi bg-card-hi px-4 py-2.5 text-sm text-gold shadow-lg shadow-black/50">
        {text}
      </div>
    </div>
  )
}
