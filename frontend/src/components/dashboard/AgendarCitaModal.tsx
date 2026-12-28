import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SelectorFechaOpalo } from './SelectorFechaOpalo';
import { supabase } from '../../config/supabase';
import { formatearHora12 } from '../../utils/formatoHora';
import { esTarifaDesdeDiciembre, obtenerPrecioServicioParaFecha } from '../../utils/tarifas';
import {
  IconX,
  IconClock,
  IconCheck,
  IconChevronDown,
  IconAlertCircle,
  IconLoader2,
  IconSparkles,
  IconPhone,
} from '@tabler/icons-react';

interface OpcionClienteMatch {
  id: string;
  nombre: string;
  telefonoLocal: string;
  telefonoVisual: string;
}

const normalizarTextoCliente = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const normalizarTelefonoLocal = (telefono: string) => {
  const digits = telefono.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('573')) {
    return digits.substring(2);
  }
  return digits;
};

const esIdentificadorLid = (telefono: string): boolean => {
  const raw = String(telefono || '').trim().toLowerCase();
  if (!raw) return false;
  if (raw.startsWith('lid:') || raw.endsWith('@lid')) return true;
  const digits = raw.split('@')[0].replace(/\D/g, '');
  return digits.length >= 14;
};

const formatearTelefonoVisual = (telLocal: string) => {
  if (telLocal.length === 10) {
    return `${telLocal.slice(0, 3)} ${telLocal.slice(3, 6)} ${telLocal.slice(6)}`;
  }
  return telLocal;
};

export interface AgendarCitaModalProps {
  abierto: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  canchas: Array<{ id: string; nombre: string }>;
  servicios: Array<{
    id: number;
    nombre: string;
    categoria: string;
    duracion: number;
    precio: number;
    precioDiciembre?: number;
    descripcion?: string;
  }>;
  agendarManicuristaId: string;
  setAgendarManicuristaId: (id: string) => void;
  menuManiAbierto: boolean;
  setMenuManiAbierto: (open: boolean) => void;
  manicuristaSeleccionadaForm?: { id: string; nombre: string };
  agendarServicioId: number;
  setAgendarServicioId: (id: number) => void;
  menuServicioAbierto: boolean;
  setMenuServicioAbierto: (open: boolean) => void;
  servicioSeleccionadoForm?: {
    id: number;
    nombre: string;
    categoria: string;
    duracion: number;
    precio: number;
    precioDiciembre?: number;
  };
  // Servicios extras adicionales
  agendarServiciosExtrasIds: number[];
  setAgendarServiciosExtrasIds: React.Dispatch<React.SetStateAction<number[]>>;
  duracionTotalAdmin: number;
  precioTotalAdmin: number;
  // Campos de formulario
  agendarFecha: string;
  setAgendarFecha: (f: string) => void;
  agendarHora: string;
  setAgendarHora: (h: string) => void;
  menuHoraAbierto: boolean;
  setMenuHoraAbierto: (open: boolean) => void;
  horasDisponiblesAgendarAdmin: string[];
  horasConTraslapeAdmin?: Set<string>;
  agendarNombre: string;
  setAgendarNombre: (n: string) => void;
  agendarTelefono: string;
  setAgendarTelefono: (t: string) => void;
  errorAgendar: string | null;
  guardandoCita: boolean;
}

export const AgendarCitaModal: React.FC<AgendarCitaModalProps> = ({
  abierto,
  onClose,
  onSubmit,
  canchas,
  servicios,
  agendarManicuristaId,
  setAgendarManicuristaId,
  menuManiAbierto,
  setMenuManiAbierto,
  manicuristaSeleccionadaForm,
  agendarServicioId,
  setAgendarServicioId,
  menuServicioAbierto,
  setMenuServicioAbierto,
  servicioSeleccionadoForm,
  agendarServiciosExtrasIds,
  setAgendarServiciosExtrasIds,
  duracionTotalAdmin,
  precioTotalAdmin,
  agendarFecha,
  setAgendarFecha,
  agendarHora,
  setAgendarHora,
  menuHoraAbierto,
  setMenuHoraAbierto,
  horasDisponiblesAgendarAdmin,
  horasConTraslapeAdmin,
  agendarNombre,
  setAgendarNombre,
  agendarTelefono,
  setAgendarTelefono,
  errorAgendar,
  guardandoCita,
}) => {
  const [menuExtrasAbierto, setMenuExtrasAbierto] = useState(false);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [clienteEncontrado, setClienteEncontrado] = useState<OpcionClienteMatch | null>(null);
  const [clientaSoloLid, setClientaSoloLid] = useState<string | null>(null);
  const [opcionesClientes, setOpcionesClientes] = useState<OpcionClienteMatch[]>([]);
  const [esCoincidenciaExactaMultiple, setEsCoincidenciaExactaMultiple] = useState(false);
  const ultimoNombreBuscado = useRef<string>('');

  // Resetear estados al cerrar modal
  useEffect(() => {
    if (!abierto) {
      setClienteEncontrado(null);
      setClientaSoloLid(null);
      setOpcionesClientes([]);
      setEsCoincidenciaExactaMultiple(false);
      setBuscandoCliente(false);
      ultimoNombreBuscado.current = '';
    }
  }, [abierto]);

  const seleccionarOpcionCliente = (opcion: OpcionClienteMatch) => {
    ultimoNombreBuscado.current = normalizarTextoCliente(opcion.nombre);
    setAgendarNombre(opcion.nombre);
    setAgendarTelefono(opcion.telefonoLocal);
    setClienteEncontrado(opcion);
    setClientaSoloLid(null);
    setOpcionesClientes([]);
    setEsCoincidenciaExactaMultiple(false);
  };

  // Asociación automática de nombre -> teléfono(s) en la base de datos (solo en vista de administradoras y especialistas)
  useEffect(() => {
    if (!abierto) return;
    const raw = agendarNombre.trim();
    const nombreNorm = normalizarTextoCliente(raw);

    if (nombreNorm.length < 2) {
      setClienteEncontrado(null);
      setClientaSoloLid(null);
      setOpcionesClientes([]);
      setEsCoincidenciaExactaMultiple(false);
      setBuscandoCliente(false);
      ultimoNombreBuscado.current = '';
      return;
    }

    if (ultimoNombreBuscado.current === nombreNorm) return;

    let cancelado = false;

    const timer = setTimeout(async () => {
      ultimoNombreBuscado.current = nombreNorm;
      setBuscandoCliente(true);
      try {
        // Escapar comodines de LIKE/ILIKE para evitar coincidencias accidentales
        const terminoSeguro = raw.replace(/[%_]/g, '\\$&');
        const { data } = await supabase
          .from('clientes')
          .select('id, nombre, telefono_wa')
          .ilike('nombre', `%${terminoSeguro}%`)
          .order('nombre', { ascending: true })
          .limit(40);

        if (cancelado) return;

        let filas = Array.isArray(data) ? data : [];

        // Respaldo tolerante a tildes/acentos si la búsqueda directa ILIKE no devuelve resultados
        if (filas.length === 0) {
          const { data: todosClientes } = await supabase
            .from('clientes')
            .select('id, nombre, telefono_wa')
            .order('nombre', { ascending: true })
            .limit(1000);

          if (cancelado) return;

          if (Array.isArray(todosClientes)) {
            filas = todosClientes.filter((row) =>
              normalizarTextoCliente(row.nombre || '').includes(nombreNorm)
            );
          }
        }
        const vistosPorTel = new Set<string>();
        const coincidenciasValidas: OpcionClienteMatch[] = [];
        const coincidenciasSoloLid: string[] = [];

        for (const row of filas) {
          const nombreLimpio = (row.nombre || '').trim();
          const rawTelDb = String(row.telefono_wa || '');
          if (!nombreLimpio) continue;

          if (esIdentificadorLid(rawTelDb)) {
            coincidenciasSoloLid.push(nombreLimpio);
            continue;
          }

          const telLocal = normalizarTelefonoLocal(rawTelDb);
          if (telLocal.length < 10 || telLocal.length > 13) continue;

          if (vistosPorTel.has(telLocal)) continue;
          vistosPorTel.add(telLocal);

          coincidenciasValidas.push({
            id: String(row.id),
            nombre: nombreLimpio,
            telefonoLocal: telLocal,
            telefonoVisual: formatearTelefonoVisual(telLocal),
          });
        }

        // Si existen coincidencias exactas por ese nombre, filtrar estrictamente solo las asociadas a ese nombre
        const exactos = coincidenciasValidas.filter(
          (c) => normalizarTextoCliente(c.nombre) === nombreNorm
        );

        if (exactos.length === 1) {
          const unico = exactos[0];
          setClienteEncontrado(unico);
          setClientaSoloLid(null);
          setOpcionesClientes([]);
          setEsCoincidenciaExactaMultiple(false);
          setAgendarTelefono(unico.telefonoLocal);
        } else if (exactos.length > 1) {
          // Mismo nombre con múltiples números distintos: mostrar todas las opciones asociadas solo a ese nombre
          setClienteEncontrado(null);
          setClientaSoloLid(null);
          setOpcionesClientes(exactos);
          setEsCoincidenciaExactaMultiple(true);
        } else if (coincidenciasValidas.length > 0) {
          // Coincidencias parciales mientras escribe: mostrar sugerencias seleccionables
          setClienteEncontrado(null);
          setClientaSoloLid(null);
          setOpcionesClientes(coincidenciasValidas);
          setEsCoincidenciaExactaMultiple(false);
        } else {
          const exactoSoloLid = coincidenciasSoloLid.find(
            (n) => normalizarTextoCliente(n) === nombreNorm
          );
          setClienteEncontrado(null);
          setOpcionesClientes([]);
          setEsCoincidenciaExactaMultiple(false);
          setClientaSoloLid(exactoSoloLid || null);
          if (exactoSoloLid && esIdentificadorLid(agendarTelefono)) {
            setAgendarTelefono('');
          }
        }
      } catch (err) {
        if (!cancelado) {
          console.error('Error buscando clienta por nombre:', err);
          setClienteEncontrado(null);
          setClientaSoloLid(null);
          setOpcionesClientes([]);
          setEsCoincidenciaExactaMultiple(false);
        }
      } finally {
        if (!cancelado) {
          setBuscandoCliente(false);
        }
      }
    }, 300);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [abierto, agendarNombre, setAgendarTelefono]);

  return (
    <AnimatePresence>
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl max-w-md w-full p-6 border border-[#C5D6BE] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E8F0E5] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#E8F0E5] text-[#2E5A44] flex items-center justify-center font-bold text-sm">
                  💅
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#1C2922] font-serif">
                    Agendar Cita en el Spa
                  </h3>
                  <p className="text-[11px] text-[#5A6B60]">
                    Registro rápido de cita en cabina
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-full text-[#5A6B60] hover:text-[#1C2922] cursor-pointer"
              >
                <IconX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
              {/* 1. MENÚ DESPLEGABLE ELEGANTE: MANICURISTA */}
              <div className="relative">
                <label className="font-bold text-[#5A6B60] block mb-1">
                  Especialista / Manicurista
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMenuManiAbierto(!menuManiAbierto);
                    setMenuServicioAbierto(false);
                    setMenuHoraAbierto(false);
                    setMenuExtrasAbierto(false);
                  }}
                  className="w-full px-3.5 py-2.5 bg-[#F5F8F4] border border-[#C5D6BE] hover:border-[#2E5A44] rounded-xl font-bold text-[#1C2922] flex items-center justify-between transition cursor-pointer text-left shadow-2xs"
                >
                  <span className="flex items-center gap-2">
                    {(() => {
                      const foto = manicuristaSeleccionadaForm ? (manicuristaSeleccionadaForm as any).foto || null : null;
                      return foto ? (
                        <img src={foto} alt={manicuristaSeleccionadaForm?.nombre} className="w-6 h-6 rounded-full object-cover border border-[#C5D6BE]" />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-[#E8F0E5] text-[#2E5A44] flex items-center justify-center text-[10px]">💅</span>
                      );
                    })()}
                    <span>{manicuristaSeleccionadaForm?.nombre || 'Seleccionar Manicurista'}</span>
                  </span>
                  <IconChevronDown
                    className={`w-4 h-4 text-[#2E5A44] transition-transform ${
                      menuManiAbierto ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {menuManiAbierto && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#C5D6BE] rounded-2xl shadow-xl p-1.5 space-y-1"
                    >
                      {canchas.map((c) => {
                        const estaSel = c.id === agendarManicuristaId;
                        return (
                          <div
                            key={c.id}
                            onClick={() => {
                              setAgendarManicuristaId(c.id);
                              setMenuManiAbierto(false);
                            }}
                            className={`p-2 rounded-xl flex items-center justify-between cursor-pointer transition ${
                              estaSel
                                ? 'bg-[#E8F0E5] text-[#2E5A44] font-bold'
                                : 'hover:bg-[#F5F8F4] text-[#1C2922]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              {(() => {
                                const foto = (c as any).foto || null;
                                return foto ? (
                                  <img src={foto} alt={c.nombre} className="w-6 h-6 rounded-full object-cover border border-[#C5D6BE] shrink-0" />
                                ) : (
                                  <span className="w-6 h-6 rounded-full bg-[#E8F0E5] text-[#2E5A44] text-[10px] flex items-center justify-center font-bold shrink-0">💅</span>
                                );
                              })()}
                              <span className="text-xs font-semibold">{c.nombre}</span>
                            </div>
                            {estaSel && <IconCheck className="w-4 h-4 text-[#2E5A44]" />}
                          </div>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. MENÚ DESPLEGABLE ELEGANTE: SERVICIO DE UÑAS PRINCIPAL */}
              <div className="relative">
                <label className="font-bold text-[#5A6B60] block mb-1">
                  Servicio Principal
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMenuServicioAbierto(!menuServicioAbierto);
                    setMenuManiAbierto(false);
                    setMenuHoraAbierto(false);
                    setMenuExtrasAbierto(false);
                  }}
                  className="w-full px-3.5 py-2.5 bg-[#F5F8F4] border border-[#C5D6BE] hover:border-[#2E5A44] rounded-xl font-bold text-[#1C2922] flex items-center justify-between transition cursor-pointer text-left shadow-2xs"
                >
                  <div className="truncate pr-2">
                    <span>{servicioSeleccionadoForm?.nombre || 'Seleccionar Servicio'}</span>
                    <span className="text-[11px] font-mono text-[#2E5A44] ml-2">
                      (${obtenerPrecioServicioParaFecha(servicioSeleccionadoForm, agendarFecha).toLocaleString('es-CO')} · {servicioSeleccionadoForm?.duracion} min)
                    </span>
                  </div>
                  <IconChevronDown
                    className={`w-4 h-4 text-[#2E5A44] shrink-0 transition-transform ${
                      menuServicioAbierto ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {menuServicioAbierto && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#C5D6BE] rounded-2xl shadow-xl p-1.5 max-h-56 overflow-y-auto space-y-1"
                    >
                      {servicios.map((s) => {
                        const estaSel = s.id === agendarServicioId;
                        return (
                          <div
                            key={s.id}
                            onClick={() => {
                              setAgendarServicioId(s.id);
                              // Si el servicio estaba como extra, quitarlo de extras
                              setAgendarServiciosExtrasIds((prev) => prev.filter((id) => id !== s.id));
                              setMenuServicioAbierto(false);
                            }}
                            className={`p-2 rounded-xl flex items-center justify-between cursor-pointer transition ${
                              estaSel
                                ? 'bg-[#E8F0E5] text-[#2E5A44] font-bold'
                                : 'hover:bg-[#F5F8F4] text-[#1C2922]'
                            }`}
                          >
                            <div>
                              <p className="font-semibold">{s.nombre}</p>
                              <p className="text-[10px] text-[#5A6B60]">
                                {s.categoria} · {s.duracion} min
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#2E5A44]">
                                ${obtenerPrecioServicioParaFecha(s, agendarFecha).toLocaleString('es-CO')}
                              </span>
                              {estaSel && <IconCheck className="w-4 h-4 text-[#2E5A44]" />}
                            </div>
                          </div>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2B. SERVICIOS EXTRA / ADICIONALES (OPCIONAL) */}
              <div className="bg-[#F5F8F4] border border-[#C5D6BE] rounded-2xl p-3.5 space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#2E5A44] flex items-center gap-1.5">
                      <span>💅 Servicios en la cita</span>
                      <span className="text-[10px] font-bold text-[#2E5A44] bg-[#E8F0E5] px-2 py-0.5 rounded-full border border-[#C5D6BE]">
                        {1 + agendarServiciosExtrasIds.length}
                      </span>
                    </label>
                  </div>

                  {/* Chips de extras seleccionados (arriba donde antes estaba el botón) */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {servicioSeleccionadoForm && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white text-[#1C2922] border border-[#C5D6BE] rounded-full text-xs font-semibold shadow-2xs">
                        <span>✨ {servicioSeleccionadoForm.nombre}</span>
                        <span className="font-mono text-[11px] text-[#5A6B60]">
                          ({servicioSeleccionadoForm.duracion}m · ${obtenerPrecioServicioParaFecha(servicioSeleccionadoForm, agendarFecha).toLocaleString('es-CO')})
                        </span>
                      </span>
                    )}
                    {servicios
                      .filter((s) => agendarServiciosExtrasIds.includes(s.id))
                      .map((extra) => (
                        <span
                          key={extra.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#E8F0E5] text-[#2E5A44] border border-[#C5D6BE] rounded-full text-xs font-semibold shadow-2xs"
                        >
                          <span className="font-bold">+ {extra.nombre}</span>
                          <span className="font-mono text-[10px] text-[#2E5A44]/80">
                            (+{extra.duracion}m · +${obtenerPrecioServicioParaFecha(extra, agendarFecha).toLocaleString('es-CO')})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAgendarServiciosExtrasIds((prev) =>
                                prev.filter((id) => id !== extra.id)
                              )
                            }
                            className="hover:text-red-700 ml-0.5 text-xs font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                </div>

                {/* Botón para agregar otro servicio (intercambiado abajo) */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuExtrasAbierto(!menuExtrasAbierto);
                    setMenuManiAbierto(false);
                    setMenuServicioAbierto(false);
                    setMenuHoraAbierto(false);
                  }}
                  className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-2xs cursor-pointer border ${
                    menuExtrasAbierto
                      ? 'bg-[#2E5A44] text-white border-[#2E5A44]'
                      : 'bg-white hover:bg-[#F0F5EE] text-[#2E5A44] border-[#C5D6BE] hover:border-[#2E5A44]'
                  }`}
                >
                  <span className="text-base leading-none font-extrabold">+</span>
                  <span>Agregar otro servicio</span>
                  <IconChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      menuExtrasAbierto ? 'rotate-180 text-white' : 'text-[#2E5A44]'
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {menuExtrasAbierto && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="bg-white border border-[#C5D6BE] rounded-xl shadow-md p-1.5 max-h-48 overflow-y-auto space-y-1"
                    >
                      {servicios
                        .filter((s) => s.id !== agendarServicioId)
                        .map((s) => {
                          const yaAgregado = agendarServiciosExtrasIds.includes(s.id);
                          return (
                            <div
                              key={s.id}
                              onClick={() => {
                                setAgendarServiciosExtrasIds((prev) =>
                                  yaAgregado
                                    ? prev.filter((id) => id !== s.id)
                                    : [...prev, s.id]
                                );
                              }}
                              className={`p-2.5 rounded-lg flex items-center justify-between text-xs cursor-pointer transition ${
                                yaAgregado
                                  ? 'bg-[#E8F0E5] text-[#2E5A44] font-bold'
                                  : 'hover:bg-[#F5F8F4] text-[#1C2922]'
                              }`}
                            >
                              <div>
                                <p className="font-semibold text-xs">{s.nombre}</p>
                                <p className="text-[10px] text-[#5A6B60]">
                                  {s.categoria} · +{s.duracion} min
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-xs text-[#2E5A44]">
                                  +${obtenerPrecioServicioParaFecha(s, agendarFecha).toLocaleString('es-CO')}
                                </span>
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                                    yaAgregado
                                      ? 'bg-[#2E5A44] text-white'
                                      : 'border border-[#C5D6BE] text-[#5A6B60]'
                                  }`}
                                >
                                  {yaAgregado ? '✓' : '+'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 3. FECHA Y HORA (CON CALENDARIO Y MENÚ ELEGANTE ÓPALO NAILS SPA) */}
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-[#5A6B60] block">Fecha</label>
                    <span className="text-[10px] text-[#C5A059] font-medium">
                      Toca para cambiar de día
                    </span>
                  </div>
                  <SelectorFechaOpalo
                    value={agendarFecha}
                    onChange={(nuevaFecha) => setAgendarFecha(nuevaFecha)}
                    mostrarPildorasRapidas={true}
                    onOpen={() => {
                      setMenuManiAbierto(false);
                      setMenuServicioAbierto(false);
                      setMenuHoraAbierto(false);
                      setMenuExtrasAbierto(false);
                    }}
                  />
                </div>

                {/* Menú Desplegable Hora */}
                <div className="relative">
                  <label className="font-bold text-[#5A6B60] block mb-1">Hora</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuHoraAbierto(!menuHoraAbierto);
                      setMenuManiAbierto(false);
                      setMenuServicioAbierto(false);
                      setMenuExtrasAbierto(false);
                    }}
                    className="w-full px-3.5 py-2.5 bg-[#F5F8F4] border border-[#C5D6BE] hover:border-[#2E5A44] rounded-xl font-bold text-[#1C2922] flex items-center justify-between transition cursor-pointer text-left shadow-2xs"
                  >
                    <span className="flex items-center gap-1.5 font-mono text-[#2E5A44]">
                      <IconClock className="w-4 h-4 text-[#C5A059]" />
                      {agendarHora ? formatearHora12(agendarHora) : 'Seleccionar turno disponible'}
                      {agendarHora && horasConTraslapeAdmin?.has(agendarHora) && (
                        <span className="ml-1 font-sans text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300">
                          Traslape parcial
                        </span>
                      )}
                    </span>
                    <IconChevronDown
                      className={`w-4 h-4 text-[#2E5A44] transition-transform ${
                        menuHoraAbierto ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {menuHoraAbierto && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#C5D6BE] rounded-2xl shadow-xl p-1.5 max-h-48 overflow-y-auto space-y-1"
                      >
                        {horasDisponiblesAgendarAdmin.length === 0 ? (
                          <div className="p-2.5 text-center text-xs text-[#2E5A44] bg-[#F5F8F4] rounded-xl font-medium">
                            {agendarFecha && new Date(`${agendarFecha}T12:00:00-05:00`).getDay() === 0
                              ? 'Los domingos estamos cerrados. Por favor elige un día de Lunes a Sábado 💕'
                              : `No hay horarios disponibles para esta fecha con la duración total (${duracionTotalAdmin} min).`}
                          </div>
                        ) : (
                          horasDisponiblesAgendarAdmin.map((h) => {
                            const estaSel = h === agendarHora;
                            const esTraslape = Boolean(horasConTraslapeAdmin?.has(h));
                            return (
                              <div
                                key={h}
                                onClick={() => {
                                  setAgendarHora(h);
                                  setMenuHoraAbierto(false);
                                }}
                                className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer font-mono text-xs transition ${
                                  estaSel
                                    ? 'bg-[#E8F0E5] text-[#2E5A44] font-bold'
                                    : esTraslape
                                    ? 'hover:bg-amber-50 text-[#1C2922]'
                                    : 'hover:bg-[#F5F8F4] text-[#1C2922]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span>{formatearHora12(h)}</span>
                                  {esTraslape && (
                                    <span className="font-sans text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                                      Traslape
                                    </span>
                                  )}
                                </span>
                                {estaSel && <IconCheck className="w-3.5 h-3.5 text-[#2E5A44]" />}
                              </div>
                            );
                          })
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* 4. DATOS DE LA CLIENTA (CON ASOCIACIÓN AUTOMÁTICA NOMBRE -> TELÉFONO EN VISTA DE ADMINISTRADORAS / ESPECIALISTAS) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-[#5A6B60] block">
                    Nombre de la Clienta
                  </label>
                  {buscandoCliente && (
                    <span className="text-[10px] text-[#2E5A44] flex items-center gap-1 font-medium animate-pulse">
                      <IconLoader2 className="w-3 h-3 animate-spin" /> Buscando clienta...
                    </span>
                  )}
                  {clienteEncontrado && !buscandoCliente && (
                    <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      <IconCheck className="w-3 h-3 text-emerald-600" /> Registrada en sistema
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Ej: Camila Restrepo"
                  value={agendarNombre}
                  onChange={(e) => {
                    setAgendarNombre(e.target.value);
                    if (clienteEncontrado) setClienteEncontrado(null);
                    if (clientaSoloLid) setClientaSoloLid(null);
                  }}
                  className="w-full px-3 py-2 bg-[#F5F8F4] border border-[#C5D6BE] rounded-xl text-[#1C2922] font-medium outline-none focus:border-[#2E5A44]"
                  autoComplete="off"
                  required
                />

                {opcionesClientes.length > 0 ? (
                  <div className="mt-1.5 rounded-xl border border-[#C5D6BE] bg-white shadow-sm overflow-hidden">
                    <div className="px-2.5 py-1.5 bg-[#F5F8F4] border-b border-[#C5D6BE] text-[10px] font-bold text-[#2E5A44] flex items-center gap-1.5">
                      <IconSparkles className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
                      <span>
                        {esCoincidenciaExactaMultiple
                          ? `Se encontraron ${opcionesClientes.length} números registrados con este nombre. Selecciona una opción:`
                          : `Clientas encontradas (${opcionesClientes.length}). Selecciona para completar el número:`}
                      </span>
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-[#E8F0E5]">
                      {opcionesClientes.map((opcion) => (
                        <button
                          key={`${opcion.id}-${opcion.telefonoLocal}`}
                          type="button"
                          onClick={() => seleccionarOpcionCliente(opcion)}
                          className="w-full px-3 py-2 text-left hover:bg-[#E8F0E5] transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-semibold text-[#1C2922] truncate">
                            {opcion.nombre}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#2E5A44] bg-[#F5F8F4] border border-[#C5D6BE] px-2 py-0.5 rounded-lg shrink-0">
                            <IconPhone className="w-3 h-3 text-[#C5A059]" />
                            {opcion.telefonoVisual}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : clienteEncontrado ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-[#2E5A44] bg-[#E8F0E5] px-2.5 py-1.5 rounded-xl mt-1.5 font-medium border border-[#C5D6BE]">
                    <IconSparkles className="w-3.5 h-3.5 text-[#C5A059] shrink-0" />
                    <span>
                      Teléfono encontrado: <strong className="font-mono">{clienteEncontrado.telefonoVisual}</strong> (llenado automáticamente)
                    </span>
                  </div>
                ) : clientaSoloLid ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-xl mt-1.5 font-medium border border-amber-200">
                    <IconAlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Registrada por WhatsApp sin número visible aún · ingresa su celular de 10 dígitos para vincularlo.
                    </span>
                  </div>
                ) : (
                  <p className="text-[10px] text-[#5A6B60] mt-0.5">
                    Al escribir el nombre, se mostrará el número automáticamente si la clienta ya está registrada.
                  </p>
                )}
              </div>

              <div>
                <label className="font-bold text-[#5A6B60] block mb-1">
                  Teléfono WhatsApp (10 dígitos)
                </label>
                <input
                  type="tel"
                  maxLength={13}
                  placeholder="Ej: 300 000 0000"
                  value={agendarTelefono}
                  onChange={(e) => {
                    const nuevoTel = e.target.value;
                    setAgendarTelefono(nuevoTel);
                    if (
                      clienteEncontrado &&
                      normalizarTelefonoLocal(nuevoTel) !== clienteEncontrado.telefonoLocal
                    ) {
                      setClienteEncontrado(null);
                    }
                  }}
                  className="w-full px-3 py-2 bg-[#F5F8F4] border border-[#C5D6BE] rounded-xl text-[#1C2922] font-mono outline-none focus:border-[#2E5A44]"
                  required
                />
              </div>

              {/* 5. RESUMEN EN VIVO TOTAL: TIEMPO Y PRECIO COMBINADO */}
              <div className="bg-[#F5F8F4] border border-[#C5D6BE] rounded-2xl p-3 flex items-center justify-between text-xs shadow-2xs">
                <div>
                  <span className="font-bold text-[#1C2922] block">
                    {1 + agendarServiciosExtrasIds.length} {1 + agendarServiciosExtrasIds.length === 1 ? 'servicio' : 'servicios seleccionados'}
                  </span>
                  <span className="text-[10px] text-[#5A6B60]">
                    Horario: {agendarHora ? formatearHora12(agendarHora) : '--:--'} · {duracionTotalAdmin} min
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#5A6B60] block font-medium">
                    Total a cobrar{esTarifaDesdeDiciembre(agendarFecha) && !esTarifaDesdeDiciembre() ? ' (Tarifa dic)' : ''}:
                  </span>
                  <span className="font-mono font-extrabold text-sm text-[#2E5A44]">
                    ${precioTotalAdmin.toLocaleString('es-CO')} COP
                  </span>
                </div>
              </div>

              {errorAgendar && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-1.5 font-medium">
                  <IconAlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorAgendar}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#5A6B60] font-semibold rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCita || !agendarHora}
                  className="flex-1 py-2.5 bg-[#2E5A44] hover:bg-[#224433] text-white font-bold rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {guardandoCita ? (
                    <>
                      <IconLoader2 className="w-4 h-4 animate-spin" />
                      <span>Agendando...</span>
                    </>
                  ) : (
                    <span>Confirmar Cita</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
