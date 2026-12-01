import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { supabaseConfigurado } from './lib/supabase'
import { Spinner } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'
import NovaSenha from './pages/NovaSenha'
import PrimeiroAcesso from './pages/PrimeiroAcesso'
import VisaoGeral from './pages/VisaoGeral'
import Checklists from './pages/Checklists'
import ChecklistEditor from './pages/ChecklistEditor'
import Cadastros from './pages/Cadastros'
import AuditoriaPage from './pages/Auditoria'

export default function App() {
  const { session, carregando, empresas } = useAuth()

  if (!supabaseConfigurado) {
    return (
      <div className="mx-auto max-w-lg p-8 text-sm">
        <h1 className="mb-2 text-lg font-semibold">Configuração pendente</h1>
        <p>Crie o arquivo <code>.env</code> a partir do <code>.env.example</code> com a URL e a anon key do seu projeto Supabase e reinicie o <code>npm run dev</code>.</p>
      </div>
    )
  }

  if (carregando) return <Spinner />

  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/nova-senha" element={<NovaSenha />} />
      {!session ? (
        <Route path="*" element={<Navigate to="/login" replace />} />
      ) : empresas.length === 0 ? (
        <Route path="*" element={<PrimeiroAcesso />} />
      ) : (
        <Route element={<Layout />}>
          <Route index element={<VisaoGeral />} />
          <Route path="auditorias/:id" element={<AuditoriaPage />} />
          <Route path="checklists" element={<Checklists />} />
          <Route path="checklists/:id" element={<ChecklistEditor />} />
          <Route path="cadastros" element={<Cadastros />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      )}
    </Routes>
  )
}
