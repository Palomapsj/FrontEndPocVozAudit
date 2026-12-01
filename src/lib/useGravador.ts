import { useCallback, useEffect, useRef, useState } from 'react'

const TIPOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']

/** Grava áudio do microfone com MediaRecorder. */
export function useGravador() {
  const [gravando, setGravando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [erro, setErro] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const partes = useRef<Blob[]>([])
  const inicio = useRef(0)
  const timer = useRef<number>()
  const resolver = useRef<((r: { blob: Blob; duracao: number } | null) => void) | null>(null)

  const iniciar = useCallback(async () => {
    setErro('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = TIPOS.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      partes.current = []
      r.ondataavailable = (e) => e.data.size && partes.current.push(e.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const duracao = (Date.now() - inicio.current) / 1000
        const blob = new Blob(partes.current, { type: (r.mimeType || 'audio/webm').split(';')[0] })
        resolver.current?.(blob.size ? { blob, duracao } : null)
        resolver.current = null
      }
      r.start(1000)
      rec.current = r
      inicio.current = Date.now()
      setSegundos(0)
      timer.current = window.setInterval(() => setSegundos(Math.floor((Date.now() - inicio.current) / 1000)), 500)
      setGravando(true)
    } catch {
      setErro('Não foi possível acessar o microfone. Verifique a permissão do navegador (e use HTTPS ou localhost).')
    }
  }, [])

  /** Para a gravação e devolve o áudio. */
  const parar = useCallback(() => new Promise<{ blob: Blob; duracao: number } | null>((res) => {
    window.clearInterval(timer.current)
    setGravando(false)
    if (!rec.current || rec.current.state === 'inactive') return res(null)
    resolver.current = res
    rec.current.stop()
  }), [])

  useEffect(() => () => {
    window.clearInterval(timer.current)
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }, [])

  return { gravando, segundos, erro, iniciar, parar }
}

export const fmtTempo = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
