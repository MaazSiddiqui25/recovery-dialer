import { supabase } from './shared/lib/supabase'

export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
      <div className="rounded-2xl bg-white p-8 shadow text-center">
        <h1 className="text-2xl font-bold text-slate-800">Recovery Dialer</h1>
        <p className="mt-2 text-slate-500">Starter app is running.</p>
        <p className="mt-4 text-sm text-emerald-600">
          Supabase client ready: {supabase ? 'yes' : 'no'}
        </p>
      </div>
    </main>
  )
}