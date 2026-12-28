import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { obtenerHeadersStaff } from '../../utils/security';
import {
  IconBrandWhatsapp,
  IconX,
  IconRefresh,
  IconExternalLink,
  IconDeviceMobile,
  IconCheck,
  IconAlertCircle,
  IconUnlink,
} from '@tabler/icons-react';

interface WhatsAppStatusData {
  status: 'CONECTADO' | 'ESPERANDO_QR' | 'DESCONECTADO' | 'CONECTANDO' | string;
  qr?: string | null;
  usuarioConectado?: string | null;
  tieneQr?: boolean;
  baileys?: {
    status?: string;
    qr?: string | null;
    usuarioConectado?: string | null;
    modoSoloSalientes?: boolean;
    versionBaileys?: string;
  };
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onStatusChange?: (conectado: boolean) => void;
}

export const WhatsAppVinculacionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onStatusChange,
}) => {
  const [data, setData] = useState<WhatsAppStatusData | null>(null);
  const [cargando, setCargando] = useState(false);
  const [procesandoRelink, setProcesandoRelink] = useState(false);
  const [errorFetch, setErrorFetch] = useState<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const consultarEstado = async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setErrorFetch(null);
    try {
      const res = await fetch(`/api/baileys/status?_t=${Date.now()}`, { headers: obtenerHeadersStaff() });
      if (!res.ok) throw new Error('Error de conexión con el servidor');
      const json: WhatsAppStatusData = await res.json();
      setData(json);

      const statusActual = json.status || json.baileys?.status;
      const estaConectado = statusActual === 'CONECTADO';
      if (onStatusChange) onStatusChange(estaConectado);
    } catch (err: any) {
      if (!silencioso) setErrorFetch(err.message || 'No se pudo consultar el estado');
    } finally {
      if (!silencioso) setCargando(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      consultarEstado(false);
      pollingRef.current = setInterval(() => {
        consultarEstado(true);
      }, 3500);
    } else if (pollingRef.current) {
      clearInterval(pollingRef.current);
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [isOpen]);

  const handleDesvincular = async () => {
    if (!window.confirm('¿Deseas desvincular el número actual de Ópalo Nails Spa? Dejará de enviar confirmaciones y recordatorios hasta escanear un nuevo QR.')) {
      return;
    }
    setProcesandoRelink(true);
    try {
      await fetch('/api/baileys/relink', { method: 'POST', headers: obtenerHeadersStaff() });
      setTimeout(() => consultarEstado(false), 1500);
    } catch (e) {
      console.error('Error desvinculando WhatsApp:', e);
    } finally {
      setProcesandoRelink(false);
    }
  };

  if (!isOpen) return null;

  const statusActual = data?.status || data?.baileys?.status || 'CONSULTANDO';
  const qrActual = data?.qr || data?.baileys?.qr || null;
  const usuarioActual = data?.usuarioConectado || data?.baileys?.usuarioConectado || null;
  const estaConectado = statusActual === 'CONECTADO';
  const esperandoQr = statusActual === 'ESPERANDO_QR' && !!qrActual;
  const qrImageUrl = qrActual
    ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrActual)}`
    : null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="bg-white rounded-3xl max-w-md w-full p-6 border border-[#C8DBC1] shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#EBF2E7] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#EBF2E7] text-[#3A5233] flex items-center justify-center">
                <IconBrandWhatsapp className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[#243320]">WhatsApp Ópalo (Baileys v7)</h3>
                <p className="text-[11px] text-[#5E7358]">
                  Solo confirmaciones y recordatorios de citas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-[#5E7358] hover:bg-[#EBF2E7] cursor-pointer"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#F4F8F2] border border-[#DCE8D6] p-3 text-xs text-[#3A5233]">
            <strong>Modo solo salientes activo:</strong> Este número no responde mensajes de clientas;
            únicamente envía confirmaciones y recordatorios automáticos de sus citas.
          </div>

          {errorFetch && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3 flex items-center gap-2 text-xs text-red-700">
              <IconAlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorFetch}</span>
            </div>
          )}

          {estaConectado ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white mx-auto flex items-center justify-center">
                <IconCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="font-bold text-emerald-900">¡WhatsApp conectado!</p>
                {usuarioActual && (
                  <p className="text-xs text-emerald-700 mt-1 break-all">{usuarioActual}</p>
                )}
              </div>
              <button
                type="button"
                onClick={handleDesvincular}
                disabled={procesandoRelink}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
              >
                <IconUnlink className="w-4 h-4" />
                {procesandoRelink ? 'Desvinculando...' : 'Desvincular número'}
              </button>
            </div>
          ) : esperandoQr && qrImageUrl ? (
            <div className="text-center space-y-3">
              <div className="inline-block p-3 bg-white rounded-2xl border border-[#C8DBC1] shadow-sm">
                <img src={qrImageUrl} alt="Código QR WhatsApp Ópalo Nails Spa" className="w-56 h-56 mx-auto rounded-lg" />
              </div>
              <div className="flex items-center justify-center gap-2 text-xs text-[#4A6642]">
                <IconDeviceMobile className="w-4 h-4" />
                <span>WhatsApp → Dispositivos vinculados → Vincular dispositivo</span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F8FAF7] border border-[#DCE8D6] p-6 text-center space-y-2">
              <IconRefresh className={`w-6 h-6 mx-auto text-[#4A6642] ${cargando ? 'animate-spin' : ''}`} />
              <p className="text-sm font-semibold text-[#243320]">Estado: {statusActual}</p>
              <p className="text-xs text-[#5E7358]">Generando código QR de vinculación...</p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-[#EBF2E7]">
            <a
              href="/qr"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4A6642] hover:underline"
            >
              Abrir pantalla completa
              <IconExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => consultarEstado(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#EBF2E7] text-[#3A5233] hover:bg-[#DCE8D6] cursor-pointer"
            >
              <IconRefresh className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
