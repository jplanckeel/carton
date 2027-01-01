import { useEffect, useRef, useState } from 'react'

// Lecteur de codes-barres intégré au navigateur : présent sur Android, absent de Safari pour l'instant.
interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => Detector
  }
}

export const canScan = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia)

/** Filme le dos de la boîte et renvoie le premier code-barres lu. */
export function Scanner({ onFound }: { onFound: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const found = useRef(onFound)
  found.current = onFound
  const [error, setError] = useState('')

  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      } catch {
        setError('Autorise l’appareil photo, ou tape les chiffres du code-barres.')
        return
      }
      const el = video.current
      if (stopped || !el || !window.BarcodeDetector) return
      el.srcObject = stream
      await el.play().catch(() => {})
      const detector = new window.BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8'] })
      const look = async () => {
        if (stopped) return
        const codes = await detector.detect(el).catch(() => [])
        const code = codes[0]?.rawValue
        if (code && !stopped) found.current(code)
        else timer = setTimeout(look, 250)
      }
      look()
    }
    run()
    return () => {
      stopped = true
      clearTimeout(timer)
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
  }, [])

  if (error) return <p className="rounded-row bg-soft px-4.5 py-4">{error}</p>
  return (
    <div className="relative overflow-hidden rounded-choice border-4 border-sun bg-night">
      <video ref={video} muted playsInline className="block aspect-[4/3] w-full object-cover" />
      <p className="absolute inset-x-0 bottom-0 bg-night/75 px-4 py-2.5 text-center font-semibold text-white">
        Vise le code-barres au dos de la boîte
      </p>
    </div>
  )
}
