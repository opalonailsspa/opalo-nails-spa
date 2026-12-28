import { lazy, Suspense } from 'react';

const OpaloNailsDashboard = lazy(() =>
  import('./components/OpaloNailsDashboard').then((m) => ({ default: m.OpaloNailsDashboard }))
);

function PantallaCarga({ mensaje }: { mensaje?: string }) {
  return (
    <div className="min-h-screen bg-[#F5F8F4] flex flex-col items-center justify-center p-4">
      <div className="relative flex items-center justify-center">
        <div className="w-14 h-14 rounded-full border-4 border-[#C5D6BE] border-t-[#2E5A44] animate-spin" />
        <span className="absolute text-xl">🌿</span>
      </div>
      <p className="mt-4 text-xs font-bold tracking-wider text-[#2E5A44] uppercase animate-pulse">
        {mensaje || 'Ópalo Nails Spa'}
      </p>
    </div>
  );
}

export function App() {
  return (
    <Suspense fallback={<PantallaCarga mensaje="Cargando Portal de Equipo & Administración..." />}>
      <OpaloNailsDashboard />
    </Suspense>
  );
}

export default App;
