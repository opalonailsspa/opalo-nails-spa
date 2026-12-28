import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IconX,
  IconCheck,
  IconLoader2,
  IconPlus,
  IconTrash,
  IconSettings,
  IconUsers,
  IconScissors,
  IconCash,
} from '@tabler/icons-react';

export interface SpaConfigFull {
  nombre: string;
  ciudad: string;
  direccion: string;
  instagramUrl: string;
  telefonoContacto: string;
  exigeAnticipo: boolean;
  montoAnticipoFijo: number;
  nequiNumero: string;
  bancolombiaNumero: string;
  llaveNumero: string;
  titularCuenta: string;
  horaApertura: string;
  horaCierre: string;
  permitirTraslapes: boolean;
}

export interface EspecialistaEditable {
  id: string;
  nombre: string;
  especialidad?: string;
  activa?: boolean;
}

export interface ServicioEditable {
  id: number;
  nombre: string;
  categoria: string;
  duracion: number;
  precio: number;
  descripcion?: string;
}

interface Props {
  abierto: boolean;
  onClose: () => void;
  config: SpaConfigFull;
  onSaveConfig: (nueva: SpaConfigFull) => Promise<void>;
  especialistas: EspecialistaEditable[];
  onRefreshDatos: () => Promise<void>;
  servicios: ServicioEditable[];
}

export const ConfiguracionSpaModal: React.FC<Props> = ({
  abierto,
  onClose,
  config,
  onSaveConfig,
  especialistas,
  onRefreshDatos,
  servicios,
}) => {
  const [tab, setTab] = useState<'general' | 'pagos' | 'servicios' | 'especialistas'>('general');
  const [form, setForm] = useState<SpaConfigFull>(config);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Estados para agregar especialista
  const [nuevaEspNombre, setNuevaEspNombre] = useState('');
  const [nuevaEspRol, setNuevaEspRol] = useState('Uñas, Cejas y Pestañas');

  // Estados para agregar servicio
  const [nuevoSrv, setNuevoSrv] = useState({
    nombre: '',
    categoria: 'Uñas Tradicional y Semi',
    duracion: 60,
    precio: 45000,
    descripcion: '',
  });

  React.useEffect(() => {
    if (abierto) {
      setForm(config);
      setMensaje(null);
    }
  }, [abierto, config]);

  if (!abierto) return null;

  const mostrarOk = (txt: string) => {
    setMensaje(txt);
    setTimeout(() => setMensaje(null), 3000);
  };

  const handleGuardarConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      await onSaveConfig(form);
      mostrarOk('Configuración guardada correctamente');
    } catch (err: any) {
      mostrarOk(err?.message || 'Error guardando configuración');
    } finally {
      setGuardando(false);
    }
  };

  const handleAgregarEspecialista = async () => {
    if (!nuevaEspNombre.trim()) return;
    setGuardando(true);
    try {
      const res = await fetch('/api/spa/especialistas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: nuevaEspNombre.trim(), especialidad: nuevaEspRol.trim() }),
      });
      if (!res.ok) throw new Error('No se pudo crear la especialista');
      setNuevaEspNombre('');
      await onRefreshDatos();
      mostrarOk('Especialista agregada');
    } catch (err: any) {
      mostrarOk(err?.message || 'Error agregando especialista');
    } finally {
      setGuardando(false);
    }
  };

  const handleRenombrarEspecialista = async (id: string, nombre: string) => {
    const limpio = nombre.trim();
    if (!limpio) return;
    await fetch(`/api/spa/especialistas/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: limpio }),
    });
    await onRefreshDatos();
    mostrarOk('Especialista actualizada');
  };

  const handleAgregarServicio = async () => {
    if (!nuevoSrv.nombre.trim()) return;
    setGuardando(true);
    try {
      const res = await fetch('/api/spa/servicios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nuevoSrv),
      });
      if (!res.ok) throw new Error('No se pudo crear el servicio');
      setNuevoSrv({
        nombre: '',
        categoria: 'Uñas Tradicional y Semi',
        duracion: 60,
        precio: 45000,
        descripcion: '',
      });
      await onRefreshDatos();
      mostrarOk('Servicio agregado');
    } catch (err: any) {
      mostrarOk(err?.message || 'Error agregando servicio');
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminarServicio = async (id: number) => {
    if (!window.confirm('¿Eliminar este servicio del catálogo?')) return;
    await fetch(`/api/spa/servicios/${id}`, { method: 'DELETE' });
    await onRefreshDatos();
    mostrarOk('Servicio eliminado');
  };

  const tabs = [
    { id: 'general' as const, label: 'General & Horarios', icon: IconSettings },
    { id: 'pagos' as const, label: 'Pagos', icon: IconCash },
    { id: 'especialistas' as const, label: 'Especialistas', icon: IconUsers },
    { id: 'servicios' as const, label: 'Servicios', icon: IconScissors },
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="bg-white rounded-3xl max-w-2xl w-full border border-[#C8DBC1] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#EBF2E7] bg-[#F8FAF7]">
            <div>
              <h3 className="font-bold text-base sm:text-lg text-[#243320]">Configuración del Spa</h3>
              <p className="text-[11px] text-[#5E7358]">
                Todo se guarda en Supabase sin valores quemados en código
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-[#5E7358] hover:bg-[#EBF2E7] cursor-pointer"
            >
              <IconX className="w-5 h-5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-4 pt-3 pb-2 overflow-x-auto border-b border-[#EBF2E7]">
            {tabs.map((t) => {
              const Icon = t.icon;
              const activo = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    activo
                      ? 'bg-[#3A5233] text-white'
                      : 'bg-[#F4F8F2] text-[#4A6642] hover:bg-[#EBF2E7]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {mensaje && (
            <div className="mx-5 mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
              {mensaje}
            </div>
          )}

          {/* Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {(tab === 'general' || tab === 'pagos') && (
              <form id="spa-config-form" onSubmit={handleGuardarConfig} className="space-y-4">
                {tab === 'general' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Nombre comercial</label>
                        <input
                          value={form.nombre}
                          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Ciudad</label>
                        <input
                          value={form.ciudad}
                          onChange={(e) => setForm({ ...form, ciudad: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Dirección</label>
                        <input
                          value={form.direccion}
                          onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Instagram URL</label>
                        <input
                          value={form.instagramUrl}
                          onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Teléfono contacto</label>
                        <input
                          value={form.telefonoContacto}
                          onChange={(e) => setForm({ ...form, telefonoContacto: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Hora apertura</label>
                        <input
                          type="time"
                          value={form.horaApertura}
                          onChange={(e) => setForm({ ...form, horaApertura: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Hora cierre</label>
                        <input
                          type="time"
                          value={form.horaCierre}
                          onChange={(e) => setForm({ ...form, horaCierre: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#90B083]"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[#C8DBC1] bg-[#F8FAF7] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.permitirTraslapes}
                        onChange={(e) => setForm({ ...form, permitirTraslapes: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#3A5233]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#243320]">Permitir traslapar citas</p>
                        <p className="text-[11px] text-[#5E7358]">
                          Permite agendar o mover dos o más citas en el mismo horario con la misma especialista.
                        </p>
                      </div>
                    </label>
                  </>
                )}

                {tab === 'pagos' && (
                  <div className="space-y-3">
                    <label className="flex items-center gap-3 p-3 rounded-2xl border border-[#C8DBC1] bg-[#F8FAF7] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.exigeAnticipo}
                        onChange={(e) => setForm({ ...form, exigeAnticipo: e.target.checked })}
                        className="w-4 h-4 accent-[#3A5233]"
                      />
                      <span className="text-sm font-semibold text-[#243320]">Registrar anticipo al agendar</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Monto anticipo (COP)</label>
                        <input
                          type="number"
                          value={form.montoAnticipoFijo}
                          onChange={(e) => setForm({ ...form, montoAnticipoFijo: Number(e.target.value) || 0 })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Titular cuenta</label>
                        <input
                          value={form.titularCuenta}
                          onChange={(e) => setForm({ ...form, titularCuenta: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Nequi</label>
                        <input
                          value={form.nequiNumero}
                          onChange={(e) => setForm({ ...form, nequiNumero: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Bancolombia / Daviplata</label>
                        <input
                          value={form.bancolombiaNumero}
                          onChange={(e) => setForm({ ...form, bancolombiaNumero: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#4A6642] mb-1">Llave Bre-B / Pago</label>
                        <input
                          value={form.llaveNumero}
                          onChange={(e) => setForm({ ...form, llaveNumero: e.target.value })}
                          className="w-full rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardando}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#3A5233] text-white text-sm font-semibold hover:bg-[#2F4429] cursor-pointer disabled:opacity-50"
                >
                  {guardando ? <IconLoader2 className="w-4 h-4 animate-spin" /> : <IconCheck className="w-4 h-4" />}
                  Guardar cambios
                </button>
              </form>
            )}

            {tab === 'especialistas' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    placeholder="Nombre (ej. Valeria)"
                    value={nuevaEspNombre}
                    onChange={(e) => setNuevaEspNombre(e.target.value)}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Especialidad"
                    value={nuevaEspRol}
                    onChange={(e) => setNuevaEspRol(e.target.value)}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAgregarEspecialista}
                    disabled={guardando}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3A5233] text-white text-xs font-semibold px-3 py-2 hover:bg-[#2F4429] cursor-pointer"
                  >
                    <IconPlus className="w-4 h-4" />
                    Agregar especialista
                  </button>
                </div>
                <div className="space-y-2">
                  {especialistas.map((esp) => (
                    <div key={esp.id} className="flex items-center gap-2 p-2.5 rounded-xl border border-[#EBF2E7] bg-[#F8FAF7]">
                      <input
                        defaultValue={esp.nombre}
                        onBlur={(e) => {
                          if (e.target.value !== esp.nombre) void handleRenombrarEspecialista(esp.id, e.target.value);
                        }}
                        className="flex-1 bg-white rounded-lg border border-[#DCE8D6] px-2.5 py-1.5 text-sm font-medium"
                      />
                      <span className="text-[11px] text-[#5E7358] hidden sm:inline">{esp.especialidad || 'Uñas, Cejas y Pestañas'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'servicios' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-2xl bg-[#F8FAF7] border border-[#DCE8D6]">
                  <input
                    placeholder="Nombre del servicio"
                    value={nuevoSrv.nombre}
                    onChange={(e) => setNuevoSrv({ ...nuevoSrv, nombre: e.target.value })}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm bg-white"
                  />
                  <select
                    value={nuevoSrv.categoria}
                    onChange={(e) => setNuevoSrv({ ...nuevoSrv, categoria: e.target.value })}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm bg-white"
                  >
                    <option>Cejas y Pestañas</option>
                    <option>Uñas Tradicional y Semi</option>
                    <option>Acrílico y Press On</option>
                    <option>Retiros y Adicionales</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Duración (min)"
                    value={nuevoSrv.duracion}
                    onChange={(e) => setNuevoSrv({ ...nuevoSrv, duracion: Number(e.target.value) || 60 })}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm bg-white"
                  />
                  <input
                    type="number"
                    placeholder="Precio (COP)"
                    value={nuevoSrv.precio}
                    onChange={(e) => setNuevoSrv({ ...nuevoSrv, precio: Number(e.target.value) || 0 })}
                    className="rounded-xl border border-[#C8DBC1] px-3 py-2 text-sm bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAgregarServicio}
                    disabled={guardando}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3A5233] text-white text-xs font-semibold px-3 py-2 hover:bg-[#2F4429] cursor-pointer"
                  >
                    <IconPlus className="w-4 h-4" />
                    Agregar servicio al catálogo
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-1.5">
                  {servicios.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#EBF2E7] text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#243320] truncate">{s.nombre}</p>
                        <p className="text-[#5E7358]">
                          {s.categoria} · {s.duracion} min · ${Number(s.precio).toLocaleString('es-CO')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEliminarServicio(s.id)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer shrink-0"
                        title="Eliminar servicio"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
