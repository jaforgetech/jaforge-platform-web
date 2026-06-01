import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { environment } from '../../../environments/environment';
import { RepartidorDto } from '../repartidores/repartidores.component';

// ── Interfaces ──────────────────────────────────────────────────────────────

interface DetallePedido { nombre: string; precio: number; cantidad: number; subtotal: number; }
interface PedidoDto {
  id: number; numero: string; estado: string;
  nombreCliente: string; emailCliente: string;
  telefonoCliente?: string | null;
  direccionEntrega?: string | null;
  metodoPago: string; tipoEntrega: string;
  total: number; notas?: string | null;
  createdAt: string;
  detalles: DetallePedido[];
  estadoPago?: string | null;
  pagoProveedor?: string | null;
  repartidorId?: number | null;
  repartidorNombre?: string | null;
}
interface PagedPedidos { total: number; pagina: number; porPagina: number; items: PedidoDto[]; }

interface CobroDto {
  id: number; numero: string; nombreCliente: string;
  metodoPago: string; total: number; referenciaPago?: string | null;
  fechaCobro: string; estado: string; fondoCambio?: number | null;
}
interface CajaOnlineResumen {
  desde: string; hasta: string;
  totalEfectivo: number; totalTransferencia: number;
  totalTarjeta: number; totalGeneral: number;
  totalFondoCambio: number;
  cantidad: number; cobros: CobroDto[];
}

// ── Constantes ──────────────────────────────────────────────────────────────

type EstadoFiltro =
  | 'todos' | 'pendiente' | 'confirmado'
  | 'en_preparacion' | 'listo' | 'en_ruta'
  | 'entregado' | 'cancelado' | 'devolucion';

type VistaActiva = 'pedidos' | 'caja';

const ESTADO_META: Record<string, { label: string; color: string; icon: string }> = {
  pendiente:       { label: 'Pendiente',        color: '#d97706', icon: 'schedule' },
  confirmado:      { label: 'Confirmado',       color: '#2563eb', icon: 'check_circle' }, // legacy
  en_preparacion:  { label: 'En preparación',   color: '#7c3aed', icon: 'inventory_2' },
  listo:           { label: 'Listo para ruta',  color: '#0891b2', icon: 'local_shipping' },
  en_ruta:         { label: 'En ruta',          color: '#2563eb', icon: 'delivery_dining' },
  entregado:       { label: 'Entregado',        color: '#16a34a', icon: 'check_circle' },
  cancelado:       { label: 'Cancelado',        color: '#dc2626', icon: 'cancel' },
  devolucion:      { label: 'Devolución',       color: '#9333ea', icon: 'assignment_return' },
};

const METODO_PAGO_LABEL: Record<string, string> = {
  efectivo_entrega: 'Efectivo al entregar',
  transferencia:    'Transferencia bancaria',
  tarjeta:          'Tarjeta (PayU)',
};

const ESTADO_PAGO_META: Record<string, { label: string; color: string; bg: string }> = {
  pendiente_pago:  { label: 'Pago pendiente',  color: '#92400e', bg: '#fef3c7' },
  aprobado:        { label: 'Pago aprobado',   color: '#166534', bg: '#dcfce7' },
  rechazado:       { label: 'Pago rechazado',  color: '#991b1b', bg: '#fee2e2' },
  pendiente_banco: { label: 'Pendiente banco', color: '#92400e', bg: '#fef9c3' },
};

const TIPO_ENTREGA_LABEL: Record<string, string> = {
  domicilio:       'Entrega a domicilio',
  recoger_tienda:  'Retiro en tienda',
};

function hoy(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── Componente ───────────────────────────────────────────────────────────────

@Component({
  selector: 'app-pedidos-online',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    MatIconModule, MatButtonModule,
    MatSelectModule, MatFormFieldModule, MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './pedidos-online.component.html',
  styleUrls: ['./pedidos-online.component.scss']
})
export class PedidosOnlineComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private readonly API = environment.apiUrl;

  loading = false;
  error = '';
  success = '';

  // Nombre de la tienda (para el ticket de impresión)
  nombreTienda = '';

  // Lista de repartidores activos (para asignación)
  repartidores: RepartidorDto[] = [];
  asignandoRepartidor = false;

  // Vista activa
  vistaActiva: VistaActiva = 'pedidos';

  // ── Lista de pedidos ──────────────────────────────────────────────────────
  pedidos: PedidoDto[] = [];
  total = 0;
  pagina = 1;
  porPagina = 20;
  filtroEstado: EstadoFiltro = 'todos';

  // Modal detalle
  pedidoSeleccionado: PedidoDto | null = null;
  nuevoEstado = '';
  guardandoEstado = false;

  readonly estadosMeta = ESTADO_META;

  // ── Modal Registrar Cobro ─────────────────────────────────────────────────
  cobroModal: { pedido: PedidoDto; referencia: string; fondoCambio: number | null } | null = null;
  registrandoCobro = false;

  // ── Caja Online ───────────────────────────────────────────────────────────
  loadingCaja = false;
  cajaResumen: CajaOnlineResumen | null = null;
  cajaDesde: string = hoy();
  cajaHasta: string = hoy();

  // ── Tabs ──────────────────────────────────────────────────────────────────
  get tabs(): { key: EstadoFiltro; label: string; icon: string }[] {
    return [
      { key: 'todos',          label: 'Todos',           icon: 'list' },
      { key: 'pendiente',      label: 'Pendientes',      icon: 'schedule' },
      { key: 'en_preparacion', label: 'En preparación',  icon: 'inventory_2' },
      { key: 'listo',          label: 'Listo para ruta', icon: 'local_shipping' },
      { key: 'en_ruta',        label: 'En ruta',         icon: 'delivery_dining' },
      { key: 'entregado',      label: 'Entregados',      icon: 'check_circle' },
      { key: 'cancelado',      label: 'Cancelados',      icon: 'cancel' },
      { key: 'devolucion',     label: 'Devoluciones',    icon: 'assignment_return' },
    ];
  }

  get totalPaginas(): number { return Math.ceil(this.total / this.porPagina); }

  async ngOnInit() {
    await Promise.all([this.cargar(), this.cargarNombreTienda(), this.cargarRepartidores()]);
  }

  // ── Repartidores ─────────────────────────────────────────────────────────
  async cargarRepartidores() {
    try {
      const res = await firstValueFrom(
        this.http.get<RepartidorDto[]>(`${this.API}/repartidores`)
      );
      this.repartidores = res.filter(r => r.activo);
    } catch { /* si no hay repartidores configurados, ignorar */ }
  }

  async asignarRepartidor(pedidoId: number, repartidorId: number | null) {
    this.asignandoRepartidor = true;
    try {
      await firstValueFrom(
        this.http.patch(`${this.API}/tienda/admin/pedidos/${pedidoId}/asignar-repartidor`,
          { repartidorId })
      );
      const rep = this.repartidores.find(r => r.id === repartidorId);
      const actualizarPedido = (p: PedidoDto) =>
        p.id === pedidoId
          ? { ...p, repartidorId, repartidorNombre: rep?.nombre ?? null }
          : p;

      this.pedidos = this.pedidos.map(actualizarPedido);
      if (this.pedidoSeleccionado?.id === pedidoId) {
        this.pedidoSeleccionado = {
          ...this.pedidoSeleccionado,
          repartidorId,
          repartidorNombre: rep?.nombre ?? null
        };
      }
      this.success = repartidorId
        ? `Asignado ${rep?.nombre} al pedido`
        : 'Repartidor desasignado';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error asignando repartidor';
    } finally {
      this.asignandoRepartidor = false;
      this.cdr.detectChanges();
    }
  }

  // ── Nombre de tienda (para impresión) ────────────────────────────────────
  async cargarNombreTienda() {
    try {
      const res = await firstValueFrom(
        this.http.get<{ nombreTienda?: string | null }>(`${this.API}/tienda/admin/config`)
      );
      this.nombreTienda = res.nombreTienda ?? 'Mi Tienda Online';
    } catch {
      this.nombreTienda = 'Mi Tienda Online';
    }
  }

  // ── Vista ─────────────────────────────────────────────────────────────────
  async setVista(v: VistaActiva) {
    this.vistaActiva = v;
    if (v === 'caja' && !this.cajaResumen) {
      await this.cargarCaja();
    }
    this.cdr.detectChanges();
  }

  // ── Pedidos ───────────────────────────────────────────────────────────────
  async cargar() {
    this.loading = true;
    this.error = '';
    try {
      const params: Record<string, string> = {
        pagina: this.pagina.toString(),
        porPagina: this.porPagina.toString(),
      };
      if (this.filtroEstado !== 'todos') params['estado'] = this.filtroEstado;

      const res = await firstValueFrom(
        this.http.get<PagedPedidos>(`${this.API}/tienda/admin/pedidos`, { params })
      );
      this.pedidos = res.items;
      this.total = res.total;
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cargando pedidos online';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async setFiltro(f: EstadoFiltro) {
    this.filtroEstado = f;
    this.pagina = 1;
    await this.cargar();
  }

  async irPagina(p: number) {
    this.pagina = p;
    await this.cargar();
  }

  abrirDetalle(p: PedidoDto) {
    this.pedidoSeleccionado = p;
    this.nuevoEstado = p.estado;
    this.cdr.detectChanges();
  }

  cerrarDetalle() {
    this.pedidoSeleccionado = null;
    this.cdr.detectChanges();
  }

  async guardarEstado() {
    if (!this.pedidoSeleccionado || this.nuevoEstado === this.pedidoSeleccionado.estado) return;
    this.guardandoEstado = true;
    try {
      const res = await firstValueFrom(
        this.http.patch<{ id: number; numero: string; estado: string }>(
          `${this.API}/tienda/admin/pedidos/${this.pedidoSeleccionado.id}/estado`,
          { estado: this.nuevoEstado }
        )
      );
      this.pedidoSeleccionado.estado = res.estado;
      this.pedidos = this.pedidos.map(p =>
        p.id === res.id ? { ...p, estado: res.estado } : p
      );
      this.success = `Pedido ${res.numero} → ${this.estadoMeta(res.estado).label}`;
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      if (this.filtroEstado !== 'todos') await this.cargar();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error actualizando estado';
    } finally {
      this.guardandoEstado = false;
      this.cdr.detectChanges();
    }
  }

  // ── Pedidos de domicilio listos para ruta (excluye recoger_tienda) ───────
  get pedidosParaRuta(): PedidoDto[] {
    return this.pedidos.filter(p => p.tipoEntrega !== 'recoger_tienda');
  }

  // ── Despachar pedido (listo → en_ruta + imprimir ticket) ─────────────────
  async despacharPedido(p: PedidoDto) {
    this.guardandoEstado = true;
    try {
      const res = await firstValueFrom(
        this.http.patch<{ id: number; numero: string; estado: string }>(
          `${this.API}/tienda/admin/pedidos/${p.id}/estado`,
          { estado: 'en_ruta' }
        )
      );
      this.pedidos = this.pedidos.map(x =>
        x.id === p.id ? { ...x, estado: 'en_ruta' } : x
      );
      this.success = `Pedido ${res.numero} despachado — imprimiendo ticket…`;
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      // Imprimir ticket individual
      this.imprimirPedido({ ...p, estado: 'en_ruta' });
      // Refrescar lista (el pedido ya no estará en "listo")
      if (this.filtroEstado === 'listo') await this.cargar();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error despachando pedido';
    } finally {
      this.guardandoEstado = false;
      this.cdr.detectChanges();
    }
  }

  // ── Registrar Cobro ───────────────────────────────────────────────────────

  puedeCobrar(p: PedidoDto): boolean {
    return p.metodoPago !== 'tarjeta'
      && p.estadoPago !== 'aprobado'
      && p.estado !== 'cancelado';
  }

  esDomicilioEfectivo(p: PedidoDto): boolean {
    return p.metodoPago === 'efectivo_entrega' && p.tipoEntrega === 'domicilio';
  }

  abrirCobroModal(p: PedidoDto, event?: Event) {
    event?.stopPropagation();
    this.cobroModal = { pedido: p, referencia: '', fondoCambio: null };
    this.cdr.detectChanges();
  }

  cerrarCobroModal() {
    this.cobroModal = null;
    this.cdr.detectChanges();
  }

  async confirmarCobro() {
    if (!this.cobroModal) return;
    this.registrandoCobro = true;
    try {
      const pedidoId = this.cobroModal.pedido.id;
      const ref = this.cobroModal.referencia?.trim() || null;
      const fondo = this.cobroModal.fondoCambio && this.cobroModal.fondoCambio > 0
        ? this.cobroModal.fondoCambio
        : null;

      await firstValueFrom(
        this.http.patch<any>(
          `${this.API}/tienda/admin/pedidos/${pedidoId}/registrar-cobro`,
          { referencia: ref, fondoCambio: fondo }
        )
      );

      const actualizar = (p: PedidoDto) =>
        p.id === pedidoId ? { ...p, estadoPago: 'aprobado' } : p;
      this.pedidos = this.pedidos.map(actualizar);
      if (this.pedidoSeleccionado?.id === pedidoId) {
        this.pedidoSeleccionado = { ...this.pedidoSeleccionado, estadoPago: 'aprobado' };
      }

      this.success = `Cobro registrado para pedido ${this.cobroModal.pedido.numero}`;
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 4000);
      this.cerrarCobroModal();

      if (this.vistaActiva === 'caja') await this.cargarCaja();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error registrando cobro';
      this.cdr.detectChanges();
    } finally {
      this.registrandoCobro = false;
      this.cdr.detectChanges();
    }
  }

  // ── Caja Online ───────────────────────────────────────────────────────────

  async cargarCaja() {
    this.loadingCaja = true;
    this.error = '';
    try {
      const params: Record<string, string> = {
        desde: this.cajaDesde,
        hasta: this.cajaHasta,
      };
      const res = await firstValueFrom(
        this.http.get<CajaOnlineResumen>(`${this.API}/tienda/admin/caja-online`, { params })
      );
      this.cajaResumen = res;
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cargando caja online';
    } finally {
      this.loadingCaja = false;
      this.cdr.detectChanges();
    }
  }

  // ── Impresión ─────────────────────────────────────────────────────────────

  /** CSS compartido para los tickets de impresión */
  private _ticketCss(): string {
    return `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      .ticket {
        font-family: 'Courier New', monospace;
        font-size: 12px; color: #111;
        padding: 20px; max-width: 380px; margin: 0 auto;
      }
      .ticket .header { text-align: center; margin-bottom: 14px; }
      .ticket .tienda-nombre { font-size: 18px; font-weight: bold; letter-spacing: .04em; }
      .ticket .tienda-sub { font-size: 11px; color: #555; margin-top: 2px; }
      .ticket .divider { border: none; border-top: 1px dashed #999; margin: 10px 0; }
      .ticket .divider-solid { border: none; border-top: 2px solid #222; margin: 10px 0; }
      .ticket .numero-pedido {
        text-align: center; font-size: 15px; font-weight: bold;
        letter-spacing: .06em; margin-bottom: 4px;
      }
      .ticket .fecha { text-align: center; font-size: 10px; color: #555; margin-bottom: 10px; }
      .ticket .seccion-titulo {
        font-size: 10px; text-transform: uppercase;
        letter-spacing: .08em; color: #555; margin-bottom: 4px;
      }
      .ticket .info-row {
        display: flex; justify-content: space-between;
        font-size: 11px; margin-bottom: 3px;
      }
      .ticket .info-label { color: #555; }
      .ticket .info-value { font-weight: bold; text-align: right; max-width: 60%; }
      .ticket table {
        width: 100%; border-collapse: collapse;
        font-size: 11px; margin-top: 6px;
      }
      .ticket th {
        font-size: 10px; text-transform: uppercase; letter-spacing: .05em;
        color: #555; padding: 4px 2px; border-bottom: 1px solid #999;
        text-align: left; background: none; border-top: none; border-left: none; border-right: none;
      }
      .ticket th.center, .ticket td.center { text-align: center; }
      .ticket th.right, .ticket td.right { text-align: right; }
      .ticket td {
        padding: 5px 2px; border-bottom: 1px dotted #ddd; vertical-align: top;
        border-top: none; border-left: none; border-right: none;
      }
      .ticket .total-row td {
        border-bottom: none; border-top: 2px solid #222;
        padding-top: 8px; font-weight: bold; font-size: 14px;
      }
      .ticket .fondo-row td {
        border-bottom: none; border-top: 1px dashed #999;
        padding-top: 6px; font-size: 11px; color: #444;
      }
      .ticket .metodo-pago {
        margin-top: 8px; font-size: 11px; background: #f5f5f5;
        padding: 6px 10px; border-radius: 4px;
      }
      .ticket .notas {
        margin-top: 8px; font-size: 11px; font-style: italic;
        color: #444; border-left: 2px solid #999; padding-left: 8px;
      }
      .ticket .footer { text-align: center; margin-top: 16px; font-size: 10px; color: #888; }
      .ticket .firma {
        margin-top: 28px; border-top: 1px solid #999;
        padding-top: 4px; font-size: 10px; color: #888; text-align: center;
      }
    `;
  }

  /** Genera el cuerpo HTML de un ticket (sin wrapper completo) */
  private _ticketBody(p: PedidoDto): string {
    const filas = p.detalles.map(d => `
      <tr>
        <td>${d.nombre}</td>
        <td class="center">${d.cantidad}</td>
        <td class="right">Q ${d.precio.toFixed(2)}</td>
        <td class="right">Q ${d.subtotal.toFixed(2)}</td>
      </tr>`).join('');

    const metodo = METODO_PAGO_LABEL[p.metodoPago] ?? p.metodoPago;
    const entrega = TIPO_ENTREGA_LABEL[p.tipoEntrega] ?? p.tipoEntrega;
    const fecha = new Date(p.createdAt).toLocaleString('es-GT', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    const filaFondo = this.esDomicilioEfectivo(p)
      ? `<tr class="fondo-row"><td colspan="2">💵 Fondo de cambio sugerido</td><td colspan="2" class="right">—</td></tr>`
      : '';

    return `
<div class="ticket">
  <div class="header">
    <div class="tienda-nombre">${this.nombreTienda}</div>
    <div class="tienda-sub">Tienda Online</div>
  </div>
  <hr class="divider-solid">
  <div class="numero-pedido">${p.numero}</div>
  <div class="fecha">${fecha}</div>
  <hr class="divider">

  <div class="seccion-titulo">Cliente</div>
  <div class="info-row">
    <span class="info-label">Nombre</span>
    <span class="info-value">${p.nombreCliente}</span>
  </div>
  ${p.telefonoCliente ? `<div class="info-row"><span class="info-label">Teléfono</span><span class="info-value">${p.telefonoCliente}</span></div>` : ''}
  ${p.emailCliente ? `<div class="info-row"><span class="info-label">Email</span><span class="info-value">${p.emailCliente}</span></div>` : ''}
  <hr class="divider">

  <div class="seccion-titulo">Entrega</div>
  <div class="info-row">
    <span class="info-label">Tipo</span>
    <span class="info-value">${entrega}</span>
  </div>
  ${p.direccionEntrega ? `<div class="info-row"><span class="info-label">Dirección</span><span class="info-value">${p.direccionEntrega}</span></div>` : ''}
  ${p.repartidorNombre ? `<div class="info-row"><span class="info-label">Repartidor</span><span class="info-value">${p.repartidorNombre}</span></div>` : ''}
  <hr class="divider">

  <div class="seccion-titulo">Productos</div>
  <table>
    <thead>
      <tr>
        <th>Producto</th>
        <th class="center">Cant.</th>
        <th class="right">Precio</th>
        <th class="right">Subtotal</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="3" style="text-align:right">TOTAL A COBRAR</td>
        <td class="right">Q ${p.total.toFixed(2)}</td>
      </tr>
      ${filaFondo}
    </tfoot>
  </table>

  <div class="metodo-pago">💳 Pago: <strong>${metodo}</strong></div>
  ${p.notas ? `<div class="notas">Notas: ${p.notas}</div>` : ''}
  <hr class="divider" style="margin-top:16px">
  <div class="firma">Firma / Sello de recibido: ___________________</div>
  <div class="footer">Generado por VendeApp · ${fecha}</div>
</div>`;
  }

  /** Imprime un ticket individual */
  imprimirPedido(p: PedidoDto) {
    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Pedido ${p.numero}</title>
  <style>
    ${this._ticketCss()}
    /* Para impresión individual, el ticket ocupa toda la page */
    body { padding: 20px; }
    .ticket { margin: 0 auto; }
    @media print { body { padding: 0; } @page { margin: 8mm; } }
  </style>
</head>
<body>
  ${this._ticketBody(p)}
  <script>window.onload = () => window.print();<\/script>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=500,height=700');
    if (w) { w.document.write(html); w.document.close(); }
  }

  /**
   * Asignar rutas: agrupa los pedidos de domicilio por repartidor asignado
   * y abre un documento de impresión por cada repartidor.
   */
  asignarRutas() {
    const pedidosDomicilio = this.pedidosParaRuta;
    if (!pedidosDomicilio.length) return;

    // Agrupar por repartidor
    const grupos = new Map<number, { nombre: string; pedidos: PedidoDto[] }>();
    const sinAsignar: PedidoDto[] = [];

    for (const p of pedidosDomicilio) {
      if (!p.repartidorId) {
        sinAsignar.push(p);
      } else {
        if (!grupos.has(p.repartidorId)) {
          grupos.set(p.repartidorId, {
            nombre: p.repartidorNombre ?? `Repartidor ${p.repartidorId}`,
            pedidos: []
          });
        }
        grupos.get(p.repartidorId)!.pedidos.push(p);
      }
    }

    if (grupos.size === 0) {
      this.error = 'Asigna al menos un repartidor a los pedidos antes de generar las rutas.';
      setTimeout(() => { this.error = ''; this.cdr.detectChanges(); }, 5000);
      return;
    }

    // Imprimir un documento por repartidor
    for (const [, grupo] of grupos) {
      this._imprimirDocumentoRuta(grupo.nombre, grupo.pedidos);
    }

    if (sinAsignar.length > 0) {
      this.success = `${grupos.size} ruta(s) generadas · ${sinAsignar.length} pedido(s) sin repartidor omitidos.`;
    } else {
      this.success = `${grupos.size} ruta(s) generadas correctamente.`;
    }
    setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 5000);
    this.cdr.detectChanges();
  }

  /** Genera e imprime un documento (manifiesto + tickets) para un repartidor específico */
  private _imprimirDocumentoRuta(repartidorNombre: string, pedidos: PedidoDto[]) {
    if (!pedidos.length) return;

    const fechaStr = new Date().toLocaleDateString('es-GT', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    const totalGeneral = pedidos.reduce((s, p) => s + p.total, 0);

    const filasManifiesto = pedidos.map((p, i) => `
      <tr>
        <td style="text-align:center;font-weight:600">${i + 1}</td>
        <td><strong>${p.numero}</strong></td>
        <td>
          ${p.nombreCliente}
          ${p.telefonoCliente ? `<br><small style="color:#6b7280">${p.telefonoCliente}</small>` : ''}
        </td>
        <td>${p.direccionEntrega ?? '—'}</td>
        <td style="text-align:right;font-weight:bold">Q ${p.total.toFixed(2)}</td>
        <td>${METODO_PAGO_LABEL[p.metodoPago] ?? p.metodoPago}</td>
        <td style="min-width:130px">___________________________</td>
      </tr>`).join('');

    const tickets = pedidos
      .map(p => this._ticketBody(p))
      .join('<div style="page-break-after:always"></div>');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Ruta ${repartidorNombre} — ${this.nombreTienda}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #111; padding: 20px; }

    /* ── Manifiesto ── */
    .manifest { max-width: 1100px; margin: 0 auto; }
    .manifest-header {
      text-align: center; margin-bottom: 24px;
      padding-bottom: 16px; border-bottom: 2px solid #111;
    }
    .manifest-header h1 { font-size: 22px; font-weight: bold; }
    .manifest-header h2 { font-size: 16px; color: #0369a1; margin-top: 6px; }
    .manifest-header p  { font-size: 11px; color: #6b7280; margin-top: 4px; }
    .rep-badge {
      display: inline-block;
      background: #dbeafe; color: #1d4ed8;
      border: 1px solid #93c5fd;
      border-radius: 6px; padding: 4px 14px;
      font-size: 13px; font-weight: 700; margin-top: 8px;
    }
    .manifest table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .manifest th {
      background: #f3f4f6; font-weight: 600; text-align: left;
      padding: 8px 10px; border: 1px solid #e5e7eb;
      font-size: 10px; text-transform: uppercase;
      letter-spacing: .05em; color: #374151;
    }
    .manifest td { padding: 8px 10px; border: 1px solid #e5e7eb; vertical-align: top; font-size: 11px; }
    .manifest tr:nth-child(even) td { background: #f9fafb; }
    .manifest-total {
      margin-top: 14px; text-align: right;
      font-size: 14px; font-weight: bold;
      padding: 10px 14px; background: #dbeafe;
      border-radius: 6px; border: 1px solid #93c5fd; color: #1e40af;
    }
    .manifest-firmas { display: flex; justify-content: space-between; gap: 24px; margin-top: 36px; }
    .firma-block {
      flex: 1; border-top: 1px solid #999;
      padding-top: 6px; font-size: 10px; color: #6b7280; text-align: center;
    }

    /* ── Tickets ── */
    ${this._ticketCss()}

    /* ── Print ── */
    @media print { body { padding: 0; } @page { margin: 12mm; } }
  </style>
</head>
<body>

<!-- ════ MANIFIESTO ════ -->
<div class="manifest" style="page-break-after:always">
  <div class="manifest-header">
    <h1>${this.nombreTienda}</h1>
    <h2>📋 Manifiesto de Ruta</h2>
    <p>${fechaStr} &nbsp;·&nbsp; ${pedidos.length} pedido(s)</p>
    <div class="rep-badge">🚴 ${repartidorNombre}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:32px;text-align:center">#</th>
        <th>Pedido</th>
        <th>Cliente / Teléfono</th>
        <th>Dirección</th>
        <th style="text-align:right">Total</th>
        <th>Método pago</th>
        <th>Firma de entregado</th>
      </tr>
    </thead>
    <tbody>${filasManifiesto}</tbody>
  </table>

  <div class="manifest-total">Total de ruta: Q ${totalGeneral.toFixed(2)}</div>

  <div class="manifest-firmas">
    <div class="firma-block">Preparado por: _________________________</div>
    <div class="firma-block">${repartidorNombre} — firma de salida: _________________________</div>
    <div class="firma-block">Supervisado por: _________________________</div>
  </div>
</div>

<!-- ════ TICKETS ════ -->
${tickets}

<script>window.onload = () => window.print();<\/script>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=1000,height=800');
    if (w) { w.document.write(html); w.document.close(); }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  estadoMeta(e: string) {
    return ESTADO_META[e] ?? { label: e, color: '#6b7280', icon: 'help' };
  }

  metodoPago(m: string) { return METODO_PAGO_LABEL[m] ?? m; }
  tipoEntrega(t: string) { return TIPO_ENTREGA_LABEL[t] ?? t; }
  estadoPagoMeta(e: string | null | undefined) {
    return e ? (ESTADO_PAGO_META[e] ?? { label: e, color: '#6b7280', bg: '#f3f4f6' }) : null;
  }

  formatFecha(iso: string): string {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('es-GT', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  formatMoneda(n: number): string {
    return 'Q ' + (n ?? 0).toFixed(2);
  }

  metodoPagoIcono(m: string): string {
    const map: Record<string, string> = {
      efectivo_entrega: 'payments',
      transferencia:    'account_balance',
      tarjeta:          'credit_card',
    };
    return map[m] ?? 'payment';
  }

  siguientesEstados(actual: string): string[] {
    const flujo: Record<string, string[]> = {
      pendiente:      ['en_preparacion', 'cancelado'],
      confirmado:     ['en_preparacion', 'cancelado'],  // legacy
      en_preparacion: ['listo', 'cancelado'],
      listo:          ['en_ruta', 'cancelado'],
      en_ruta:        ['entregado', 'devolucion'],
      entregado:      [],
      cancelado:      [],
      devolucion:     [],
    };
    return flujo[actual] ?? [];
  }
}
