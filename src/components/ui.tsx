import { X, Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import type { StatusResposta } from '../lib/types'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  loading?: boolean
}
export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...p }: BtnProps) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2 text-sm',
        variant === 'primary' && 'bg-brand-600 text-white hover:bg-brand-700',
        variant === 'secondary' && 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100',
        variant === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <label className="mb-1 block text-sm font-medium text-slate-700">{children}</label>
}

const campo = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(campo, p.className)} />
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(campo, p.className)} />
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(campo, p.className)} />
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white shadow-sm', className)}>{children}</div>
}

export function Modal({ aberto, titulo, onFechar, children, largura = 'max-w-lg' }: {
  aberto: boolean; titulo: string; onFechar: () => void; children: ReactNode; largura?: string
}) {
  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onFechar}>
      <div className={cx('w-full rounded-xl bg-white shadow-xl', largura)} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          <button onClick={onFechar} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Fechar">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

export function Alerta({ children, tipo = 'erro' }: { children: ReactNode; tipo?: 'erro' | 'info' | 'ok' }) {
  return (
    <div className={cx('rounded-lg px-3 py-2 text-sm',
      tipo === 'erro' && 'bg-red-50 text-red-700',
      tipo === 'info' && 'bg-brand-50 text-brand-700',
      tipo === 'ok' && 'bg-emerald-50 text-emerald-700')}>
      {children}
    </div>
  )
}

export function Spinner({ texto = 'Carregando...' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin" /> {texto}
    </div>
  )
}

export const ROTULO_STATUS: Record<StatusResposta, string> = {
  nao_avaliado: 'Pendente',
  conforme: 'Conforme',
  nao_conforme: 'Não conforme',
  nao_aplica: 'Não se aplica',
}

export function BadgeResposta({ status }: { status: StatusResposta }) {
  return (
    <span className={cx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
      status === 'nao_avaliado' && 'bg-slate-100 text-slate-600',
      status === 'conforme' && 'bg-emerald-100 text-emerald-700',
      status === 'nao_conforme' && 'bg-red-100 text-red-700',
      status === 'nao_aplica' && 'bg-amber-100 text-amber-700')}>
      {ROTULO_STATUS[status]}
    </span>
  )
}

export function BadgeAuditoria({ status }: { status: 'capturando' | 'concluida' }) {
  return (
    <span className={cx('inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
      status === 'capturando' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700')}>
      {status === 'capturando' ? 'Em captura' : 'Concluída'}
    </span>
  )
}

export function corNota(n: number | null | undefined) {
  if (n == null) return 'text-slate-400'
  if (n >= 85) return 'text-emerald-600'
  if (n >= 70) return 'text-amber-600'
  return 'text-red-600'
}

export const fmtPct = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)
export const fmtData = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
