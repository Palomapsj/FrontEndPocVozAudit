import { NavLink, Outlet } from 'react-router-dom'
import { ClipboardList, LayoutDashboard, LogOut, Mic, Building2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

const links = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard, end: true },
  { to: '/checklists', label: 'Checklists', icon: ClipboardList },
  { to: '/cadastros', label: 'Clientes e unidades', icon: Building2 },
]

export default function Layout() {
  const { session, empresas, empresa, setEmpresaId, sair } = useAuth()

  return (
    <div className="flex min-h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><Mic className="h-4 w-4" /></div>
          <span className="text-lg font-bold">VozAudit</span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50'}`}>
              <Icon className="h-4 w-4" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-sm">
          {empresas.length > 1 ? (
            <select value={empresa?.id} onChange={(e) => setEmpresaId(e.target.value)}
              className="mb-2 w-full rounded-md border border-slate-300 px-2 py-1 text-sm">
              {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          ) : (
            <div className="mb-1 font-medium">{empresa?.nome}</div>
          )}
          <div className="truncate text-xs text-slate-500">{session?.user.email}</div>
          <button onClick={sair} className="mt-3 flex items-center gap-2 text-slate-600 hover:text-slate-900">
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* barra superior no celular */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <span className="font-bold">VozAudit</span>
          <div className="flex gap-3 text-sm">
            {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => isActive ? 'text-brand-700 font-medium' : 'text-slate-600'}>{l.label.split(' ')[0]}</NavLink>)}
            <button onClick={sair} aria-label="Sair"><LogOut className="h-4 w-4" /></button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
