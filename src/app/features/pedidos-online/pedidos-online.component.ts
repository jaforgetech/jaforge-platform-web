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

// ── Interfaces ──────────────────────────────────────────────────────────────

interface DetallePedido { nombre: string; precio: number; cantidad: number; subtotal: number; }
interface PedidoDto {
  id: number; numero: string; estado: string;
  nombreCliente: string; emailCliente: string;
  metodoPago: string; tipoEntrega: string;
  total: number; notas?: string | null;
  createdAt: string;
  detalles: DetallePedido[];
  estadoPago?: string | null;
  pagoProveedor?: string | null;
}
interface PagedPedidos { total: number; pagina: number; porPagina: number; items: PedidoDto[]; }

interface CobroDto {
  id: number; numero: string; nombreCliente: string;
  metodoPago: string; total: number; referenciaPago?: string | null;
  fechaCobro: string; estado: string;
}
interface CajaOnlineResumen {
  desde: string; hasta: string;
  totalEfectivo: number; totalTransferencia: number;
  totalTarjeta: number; totalGeneral: number;
  cantidad: number; cobros: CobroDto[];
}

// ── Constantes ──────────────────────────────────────────────────────────────

type EstadoFiltro = 'todos' | 'pendiente' | 'confirmado' | 'en_preparacion' | 'listo' | 'entregado' | 'cancelado';
type VistaActiva = 'pedidos' | 'caja';

const ESTADOS_VALIDOS = ['pendiente','confirmado','en_preparacion','listo','entregado','cancelado'];

const ESTADO_META: Record<string, { label: string; color: string; icon: string }> = {
  pendiente:       { label: 'Pendiente',       color: '#d97706', icon: 'schedule' },
  confirmado:      { label: 'Confirmado',      color: '#2563eb', icon: 'check_circle' },
  en_preparacion:  { label: 'En preparación',  color: '#7c3aed', icon: 'inventory_2' },
  listo:           { label: 'Listo',           color: '#059669', icon: 'done_all' },
  entregado:       { label: 'Entregado',       color: '#16a34a', icon: 'local_shipping' },
  cancelado:       { label: 'Cancelado',       color: '#dc2626', icon: 'cancel' },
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
  readonly estadosValidos = ESTADOS_VALIDOS;

  // ── Modal Registrar Cobro ─────────────────────────────────────────────────
  cobroModal: { pedido: PedidoDto; referencia: string } | null = null;
  registrandoCobro = false;

  // ── Caja Online ───────────────────────────────────────────────────────────
  loadingCaja = false;
  cajaResumen: CajaOnlineResumen | null = null;
  cajaDesde: string = hoy();
  cajaHasta: string = hoy();

  // ── Tabs ──────────────────────────────────────────────────────────────────
  get tabs(): { key: EstadoFiltro; label: string; icon: string }[] {
    return [
      { key: 'todos',          label: 'Todos',          icon: 'list' },
      { key: 'pendiente',      label: 'Pendientes',     icon: 'schedule' },
      { key: 'confirmado',     label: 'Confirmados',    icon: 'check_circle' },
      { key: 'en_preparacion', label: 'En preparación', icon: 'inventory_2' },
      { key: 'listo',          label: 'Listos',         icon: 'done_all' },
      { key: 'entregado',      label: 'Entregados',     icon: 'local_shipping' },
      { key: 'cancelado',      label: 'Cancelados',     icon: 'cancel' },
    ];
  }

  get totalPaginas(): number { return Math.ceil(this.total / this.porPagina); }

  async ngOnInit() { await this.cargar(); }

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

  // ── Registrar Cobro ───────────────────────────────────────────────────────

  /** Determina si un pedido puede cobrar manualmente */
  puedeCobrar(p: PedidoDto): boolean {
    return p.metodoPago !== 'tarjeta'
      && p.estadoPago !== 'aprobado'
      && p.estado !== 'cancelado';
  }

  abrirCobroModal(p: PedidoDto, event?: Event) {
    event?.stopPropagation();
    this.cobroModal = { pedido: p, referencia: '' };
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

      await firstValueFrom(
        this.http.patch<any>(
          `${this.API}/tienda/admin/pedidos/${pedidoId}/registrar-cobro`,
          { referencia: ref }
        )
      );

      // Actualizar el pedido local
      const actualizar = (p: PedidoDto) =>
        p.id === pedidoId ? { ...p, estadoPago: 'aprobado' } : p;
      this.pedidos = this.pedidos.map(actualizar);
      if (this.pedidoSeleccionado?.id === pedidoId) {
        this.pedidoSeleccionado = { ...this.pedidoSeleccionado, estadoPago: 'aprobado' };
      }

      this.success = `Cobro registrado para pedido ${this.cobroModal.pedido.numero}`;
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 4000);
      this.cerrarCobroModal();

      // Refrescar caja si está visible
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
    const d = new Date(iso);
    return d.toLocaleDateString('es-GT', {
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
      pendiente:      ['confirmado', 'cancelado'],
      confirmado:     ['en_preparacion', 'cancelado'],
      en_preparacion: ['listo', 'cancelado'],
      listo:          ['entregado', 'cancelado'],
      entregado:      [],
      cancelado:      [],
    };
    return flujo[actual] ?? [];
  }
}
