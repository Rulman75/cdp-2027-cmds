import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import NuevoCdp from './pages/NuevoCdp';
import BandejaCdp from './pages/BandejaCdp';
import Presupuesto from './pages/Presupuesto';
import Pac2027 from './pages/Pac2027';
import Mantenedores from './pages/Mantenedores';
import UsuariosConfig from './pages/UsuariosConfig';
import VerificarCdp from './pages/VerificarCdp';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('cdp_token');
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  const [anioActivo, setAnioActivo] = useState<number>(() => {
    const saved = localStorage.getItem('cdp_anio_activo');
    return saved ? Number(saved) : 2027;
  });

  const handleChangeAnio = (anio: number) => {
    setAnioActivo(anio);
    localStorage.setItem('cdp_anio_activo', String(anio));
  };

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/verificar" element={<VerificarCdp />} />
      <Route path="/verificar/:codigo" element={<VerificarCdp />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout anioActivo={anioActivo} onChangeAnio={handleChangeAnio} />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard anioActivo={anioActivo} />} />
        <Route path="cdp/nuevo" element={<NuevoCdp anioActivo={anioActivo} />} />
        <Route path="cdp" element={<BandejaCdp anioActivo={anioActivo} />} />
        <Route path="presupuesto" element={<Presupuesto anioActivo={anioActivo} />} />
        <Route path="pac" element={<Pac2027 anioActivo={anioActivo} />} />
        <Route path="mantenedores" element={<Mantenedores />} />
        <Route path="configuracion" element={<UsuariosConfig />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
