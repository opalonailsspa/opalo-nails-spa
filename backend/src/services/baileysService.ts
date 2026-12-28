import makeWASocket, {
  DisconnectReason,
  WASocket,
  proto,
  WAMessage,
  jidNormalizedUser,
  isJidGroup,
  isJidBroadcast,
  Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
// @ts-ignore
import qrcode from 'qrcode-terminal';
import { BotResponse } from '../bot/whatsappFlow.js';
import { BotExclusionsService } from './botExclusionsService.js';
import { WaAuthStateService, AuthStateHandle } from './waAuthStateService.js';
import { InstanceLockService } from './instanceLockService.js';
import { NotificationService } from './notificationService.js';

export type BaileysConnectionStatus =
  | 'DESCONECTADO'
  | 'ESPERANDO_CANDADO'
  | 'ESPERANDO_QR'
  | 'CONECTANDO'
  | 'CONECTADO'
  | 'SESION_EXPIRADA_401'
  | 'BLOQUEADO_O_INCOMPATIBLE';

/**
 * Servicio WhatsApp Baileys v7 para Ópalo Nails Spa (Pereira, Colombia).
 *
 * MODO SOLO SALIENTES (Confirmaciones y Recordatorios):
 * - No responde automáticamente a mensajes entrantes de clientas.
 * - Su única función es enviar mensajes de confirmación de cita, cambios de estado y recordatorios.
 * - Persiste la sesión de forma resiliente en Supabase (`wa_auth_keys`) y evita
 *   colisiones entre instancias con `InstanceLockService` (`wa_instance_lock`).
 */
export class BaileysService {
  private static socket: WASocket | null = null;
  private static authHandle: AuthStateHandle | null = null;
  private static qrCode: string | null = null;
  private static statusConexion: BaileysConnectionStatus = 'DESCONECTADO';
  private static mensajeStore = new Map<string, proto.IMessage>();
  private static readonly MAX_MENSAJE_STORE = 1000;
  private static fallosPermanentesEnvio = new Map<string, number>();

  public static eventosDebug: Array<{ hora: string; tipo: string; detalle: any }> = [];
  public static lidToPhoneMap: Map<string, string> = new Map();

  private static isStarting = false;
  private static isShuttingDown = false;
  private static intentosReconexion = 0;
  private static reconectarTimeout: NodeJS.Timeout | null = null;
  private static unsubProcess: (() => void) | null = null;
  private static ultimoSyncLids = 0;

  public static readonly MODO_SOLO_SALIENTES = true;

  public static addDebugEvent(tipo: string, detalle: any) {
    this.eventosDebug.unshift({
      hora: new Date().toLocaleTimeString('es-CO', { timeZone: 'America/Bogota' }),
      tipo,
      detalle,
    });
    if (this.eventosDebug.length > 50) this.eventosDebug.pop();
  }

  public static getWhitelist(): string[] {
    return [];
  }

  public static estaEnListaBlanca(_telefonoLimpio: string): boolean {
    return true;
  }

  private static delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private static claveNormalizada(tel: string): string {
    let d = String(tel || '').replace(/\D/g, '');
    if (d.length === 10 && d.startsWith('3')) d = `57${d}`;
    return d;
  }

  private static registrarMensajeStore(keyId: string | null | undefined, msg: proto.IMessage | null | undefined): void {
    if (!keyId || !msg) return;
    if (this.mensajeStore.size >= this.MAX_MENSAJE_STORE) {
      const oldestKey = this.mensajeStore.keys().next().value;
      if (oldestKey) this.mensajeStore.delete(oldestKey);
    }
    this.mensajeStore.set(keyId, msg);
  }

  public static esFalloPermanenteEnvio(tel: string): boolean {
    const clave = this.claveNormalizada(tel);
    const ts = this.fallosPermanentesEnvio.get(clave);
    if (!ts) return false;
    if (Date.now() - ts > 10 * 60 * 1000) {
      this.fallosPermanentesEnvio.delete(clave);
      return false;
    }
    return true;
  }

  public static async sincronizarLids(forzar: boolean = false): Promise<void> {
    try {
      if (!this.socket || this.statusConexion !== 'CONECTADO') return;
      const ahora = Date.now();
      if (!forzar && ahora - this.ultimoSyncLids < 20000) return;
      this.ultimoSyncLids = ahora;

      const phones = Array.from(this.lidToPhoneMap.values())
        .map((n) => n.replace(/\D/g, ''))
        .filter((n) => {
          const ten = n.length >= 10 ? n.slice(-10) : '';
          return ten.startsWith('3') && ten.length === 10;
        })
        .map((n) => `57${n.slice(-10)}`);

      const uniquePhones = Array.from(new Set(phones));
      if (uniquePhones.length === 0) return;

      const results = await this.socket.onWhatsApp(...uniquePhones);
      if (Array.isArray(results)) {
        this.addDebugEvent('SYNC_LIDS_SUCCESS', { count: results.length });
        for (const r of results as any[]) {
          if (r?.lid && r?.jid) {
            const lidId = String(r.lid).split('@')[0].replace(/\D/g, '');
            const phoneId = String(r.jid).split('@')[0].replace(/\D/g, '');
            if (lidId && phoneId) this.lidToPhoneMap.set(lidId, phoneId);
          }
        }
      }
    } catch (errSync: any) {
      this.addDebugEvent('SYNC_LIDS_ERROR', { error: errSync?.message || String(errSync) });
    }
  }

  private static limpiarSocketActual(): void {
    const prev = this.socket;
    this.socket = null;
    if (!prev) return;
    try {
      prev.ev.removeAllListeners('connection.update');
      prev.ev.removeAllListeners('creds.update');
      prev.ev.removeAllListeners('messages.upsert');
      prev.end(undefined);
    } catch {
      // Ignorar errores al cerrar socket previo
    }
  }

  private static calcularBackoffMs(intento: number): number {
    const base = Math.min(60_000, 2000 * Math.pow(2, Math.min(intento, 5)));
    const jitter = Math.floor(Math.random() * 1000);
    return base + jitter;
  }

  private static clasificarDesconexion(statusCode?: number): {
    accion: 'RECONECTAR_INMEDIATO' | 'RECONECTAR_BACKOFF' | 'DETENER_ALERTA_401' | 'CEDER_SESION_440' | 'DETENER_ALERTA_CRITICA';
    motivo: string;
  } {
    if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
      return { accion: 'DETENER_ALERTA_401', motivo: 'Sesión cerrada desde el teléfono (401). Requiere escanear nuevo QR.' };
    }
    if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
      return { accion: 'CEDER_SESION_440', motivo: 'Sesión reemplazada por otra conexión activa (440).' };
    }
    if (statusCode === DisconnectReason.forbidden || statusCode === 403 || statusCode === 405) {
      return { accion: 'DETENER_ALERTA_CRITICA', motivo: `Acceso restringido por WhatsApp (${statusCode}).` };
    }
    if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
      return { accion: 'RECONECTAR_INMEDIATO', motivo: 'Reinicio requerido tras escaneo QR (515).' };
    }
    return { accion: 'RECONECTAR_BACKOFF', motivo: `Conexión cerrada (${statusCode ?? 'desconocido'}).` };
  }

  private static programarReconexion(ms: number, motivo: string): void {
    if (this.isShuttingDown) return;
    if (this.reconectarTimeout) clearTimeout(this.reconectarTimeout);
    console.log(`[Baileys v7] 🔁 Reconectando en ${Math.round(ms / 1000)}s — ${motivo}`);
    this.reconectarTimeout = setTimeout(() => {
      this.reconectarTimeout = null;
      if (!this.isShuttingDown) void this.iniciar();
    }, ms);
  }

  private static registrarHooksApagado(): void {
    if (this.unsubProcess) return;
    const handler = () => {
      this.isShuttingDown = true;
      if (this.reconectarTimeout) {
        clearTimeout(this.reconectarTimeout);
        this.reconectarTimeout = null;
      }
      this.limpiarSocketActual();
      void InstanceLockService.release();
    };
    process.once('SIGTERM', handler);
    process.once('SIGINT', handler);
    this.unsubProcess = () => {
      process.off('SIGTERM', handler);
      process.off('SIGINT', handler);
    };
  }

  /**
   * Inicializa el socket de Baileys v7 para Ópalo Nails Spa.
   */
  public static async iniciar(): Promise<void> {
    if (this.isStarting || this.isShuttingDown) return;
    this.isStarting = true;
    this.registrarHooksApagado();

    // Despachador desacoplado para NotificationService
    NotificationService.registerDispatcher({
      sendDirectMessage: (telefono, mensaje, botones) =>
        BaileysService.enviarMensajeDirecto(telefono, mensaje, botones),
      registerLidMapping: (lid, phone) => {
        const lidClean = String(lid || '').split('@')[0].replace(/\D/g, '');
        const phoneClean = String(phone || '').split('@')[0].replace(/\D/g, '');
        if (lidClean && phoneClean) this.lidToPhoneMap.set(lidClean, phoneClean);
      },
    });

    try {
      this.statusConexion = 'ESPERANDO_CANDADO';
      const tieneCandado = await InstanceLockService.acquire();
      if (!tieneCandado) {
        this.addDebugEvent('LOCK_BUSY', { ownerId: InstanceLockService.getOwnerId() });
        this.programarReconexion(15_000, 'Otra instancia posee el candado activo');
        return;
      }

      this.statusConexion = 'CONECTANDO';
      this.limpiarSocketActual();

      const authHandle = await WaAuthStateService.load('opalo_primary');
      this.authHandle = authHandle;

      const logger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' });
      const sock = makeWASocket({
        auth: authHandle.state,
        printQRInTerminal: false,
        logger,
        browser: Browsers.ubuntu('Chrome'),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        getMessage: async (key) => {
          if (!key?.id) return undefined;
          return this.mensajeStore.get(key.id);
        },
      });

      this.socket = sock;

      sock.ev.on('creds.update', () => {
        void authHandle.saveCreds().catch((err: any) => {
          console.error('[Baileys v7] Error guardando credenciales:', err?.message || err);
        });
      });

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.qrCode = qr;
          this.statusConexion = 'ESPERANDO_QR';
          this.addDebugEvent('QR_GENERADO', { longitud: qr.length });
          console.log('[Baileys v7] 📲 Nuevo código QR generado para Ópalo Nails Spa. Ábrelo en /qr o desde el Panel Admin.');
          try {
            qrcode.generate(qr, { small: true });
          } catch {
            // Ignorar error de renderizado ASCII en terminal
          }
        }

        if (connection === 'open') {
          this.qrCode = null;
          this.intentosReconexion = 0;
          this.statusConexion = 'CONECTADO';
          const user = sock.user?.id ? jidNormalizedUser(sock.user.id) : 'Conectado';
          this.addDebugEvent('CONECTADO', { user, modo: 'SOLO_SALIENTES' });
          console.log(`[Baileys v7] ✅ Ópalo Nails Spa conectado como ${user} (Modo: Solo confirmaciones y recordatorios).`);
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
          const decision = this.clasificarDesconexion(statusCode);
          this.addDebugEvent('DESCONECTADO', { statusCode, ...decision });
          console.warn(`[Baileys v7] ⚠️ ${decision.motivo}`);

          if (decision.accion === 'DETENER_ALERTA_401') {
            this.statusConexion = 'SESION_EXPIRADA_401';
            this.qrCode = null;
            await authHandle.clearAll().catch(() => {});
            this.programarReconexion(3000, 'Regenerando QR limpio tras cierre de sesión (401)');
          } else if (decision.accion === 'CEDER_SESION_440') {
            this.statusConexion = 'DESCONECTADO';
            await InstanceLockService.release().catch(() => {});
            this.programarReconexion(20_000, decision.motivo);
          } else if (decision.accion === 'DETENER_ALERTA_CRITICA') {
            this.statusConexion = 'BLOQUEADO_O_INCOMPATIBLE';
            this.qrCode = null;
          } else if (decision.accion === 'RECONECTAR_INMEDIATO') {
            this.statusConexion = 'CONECTANDO';
            this.programarReconexion(1500, decision.motivo);
          } else {
            this.statusConexion = 'DESCONECTADO';
            this.intentosReconexion += 1;
            const espera = this.calcularBackoffMs(this.intentosReconexion);
            this.programarReconexion(espera, decision.motivo);
          }
        }
      });

      // MODO SOLO SALIENTES: No se responde automáticamente a ningún mensaje entrante.
      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' || !Array.isArray(messages)) return;
        for (const msg of messages) {
          if (!msg?.key?.remoteJid) continue;
          if (msg.key.fromMe) continue;
          if (isJidGroup(msg.key.remoteJid) || isJidBroadcast(msg.key.remoteJid)) continue;
          this.addDebugEvent('IGNORADO_SOLO_SALIENTES', {
            from: msg.key.remoteJid,
            motivo: 'Bot configurado únicamente para confirmaciones y recordatorios de citas',
          });
        }
      });
    } catch (err: any) {
      this.statusConexion = 'DESCONECTADO';
      this.addDebugEvent('ERROR_INICIO', { error: err?.message || String(err) });
      console.error('[Baileys v7] ❌ Error inicializando Baileys:', err?.message || err);
      this.intentosReconexion += 1;
      this.programarReconexion(this.calcularBackoffMs(this.intentosReconexion), 'Reintento tras error de arranque');
    } finally {
      this.isStarting = false;
    }
  }

  public static async reconectarSuave(): Promise<void> {
    if (this.reconectarTimeout) {
      clearTimeout(this.reconectarTimeout);
      this.reconectarTimeout = null;
    }
    this.intentosReconexion = 0;
    this.limpiarSocketActual();
    await this.delay(800);
    await this.iniciar();
  }

  public static async desvincularYReiniciar(): Promise<void> {
    if (this.reconectarTimeout) {
      clearTimeout(this.reconectarTimeout);
      this.reconectarTimeout = null;
    }
    try {
      await this.socket?.logout();
    } catch {
      // Ignorar si el socket ya estaba cerrado
    }
    this.limpiarSocketActual();
    this.qrCode = null;
    this.statusConexion = 'DESCONECTADO';
    if (this.authHandle) {
      await this.authHandle.clearAll().catch(() => {});
    }
    await InstanceLockService.release().catch(() => {});
    await this.delay(1200);
    await this.iniciar();
  }

  /**
   * Mantenido únicamente por compatibilidad con el endpoint de simulación.
   * En Ópalo Nails Spa el bot opera en MODO SOLO SALIENTES y no responde mensajes.
   */
  public static async procesarMensajeEntrante(_msg: WAMessage): Promise<void> {
    this.addDebugEvent('IGNORADO_SOLO_SALIENTES', {
      motivo: 'Bot de Ópalo Nails Spa solo envía confirmaciones y recordatorios de citas',
    });
  }

  private static convertirRespuestaATexto(respuesta: string | BotResponse, botones?: Array<{ id: string; title: string }>): string {
    if (typeof respuesta === 'string') {
      if (botones && botones.length > 0) {
        const opciones = botones.map((b, i) => `${i + 1}. ${b.title}`).join('\n');
        return `${respuesta}\n\n${opciones}`;
      }
      return respuesta;
    }
    return (respuesta as any).texto || (respuesta as any).text || '';
  }

  /**
   * Envía una confirmación de cita o recordatorio directo vía WhatsApp (Baileys v7).
   */
  public static async enviarMensajeDirecto(
    to: string,
    message: string | BotResponse,
    botones?: Array<{ id: string; title: string }>
  ): Promise<boolean> {
    if (!this.socket || this.statusConexion !== 'CONECTADO') {
      console.warn('[Baileys v7] ⚠️ No se puede enviar mensaje: socket no conectado.');
      return false;
    }

    const cleanPhone = this.claveNormalizada(to);
    if (!cleanPhone || cleanPhone.length < 10) {
      console.warn('[Baileys v7] ⚠️ Número de destino inválido:', to);
      return false;
    }

    if (await BotExclusionsService.esNumeroExcluido(cleanPhone)) {
      console.log(`[Baileys v7] 🔇 Envío omitido: ${cleanPhone} está en lista de exclusión.`);
      return false;
    }

    const texto = this.convertirRespuestaATexto(message, botones).trim();
    if (!texto) return false;

    try {
      let jid = `${cleanPhone}@s.whatsapp.net`;
      try {
        const check = await this.socket.onWhatsApp(cleanPhone);
        const entry = Array.isArray(check) ? (check[0] as any) : null;
        if (entry && entry.exists === false) {
          console.warn(`[Baileys v7] ⚠️ El número ${cleanPhone} no está registrado en WhatsApp.`);
          this.fallosPermanentesEnvio.set(cleanPhone, Date.now());
          return false;
        }
        if (entry?.jid) {
          jid = entry.jid;
        }
      } catch {
        // Fallback silencioso al JID estándar
      }

      const sent = await this.socket.sendMessage(jid, { text: texto });
      this.registrarMensajeStore(sent?.key?.id, sent?.message);
      this.addDebugEvent('MENSAJE_SALIENTE_ENVIADO', { to: cleanPhone, chars: texto.length });
      return true;
    } catch (err: any) {
      const msgErr = err?.message || String(err);
      this.addDebugEvent('ERROR_ENVIO', { to: cleanPhone, error: msgErr });
      console.error(`[Baileys v7] ❌ Error enviando mensaje a ${cleanPhone}:`, msgErr);
      return false;
    }
  }

  public static async detenerPorApagado(): Promise<void> {
    this.isShuttingDown = true;
    if (this.reconectarTimeout) {
      clearTimeout(this.reconectarTimeout);
      this.reconectarTimeout = null;
    }
    this.limpiarSocketActual();
    await InstanceLockService.release().catch(() => {});
  }

  public static getEstado() {
    const user = this.socket?.user?.id ? jidNormalizedUser(this.socket.user.id) : null;
    const wsAbierto = this.statusConexion === 'CONECTADO' && !!this.socket;
    return {
      status: this.statusConexion,
      tieneQr: !!this.qrCode,
      qr: this.qrCode,
      usuarioConectado: user,
      wsAbierto,
      ultimoPingOkHaceSeg: wsAbierto ? 0 : null,
      ultimoEventoHaceSeg: null as number | null,
      uptimeConexionSeg: wsAbierto ? Math.round(process.uptime()) : 0,
      modoSoloSalientes: true,
      versionBaileys: '7.x',
      descripcionModo: 'Solo envío de confirmaciones y recordatorios de citas (sin respuestas automáticas).',
    };
  }
}
