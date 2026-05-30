import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { environment } from '../../../environments/environment';
import { SucursalService, SucursalDto } from '../../core/services/sucursal.service';
import { AuthService } from '../../core/services/auth.service';

interface TrasladoResumen {
  id: number; folio: string; estado: string;
  sucursalOrigenId: string; sucursalOrigen: string;
  sucursalDestinoId: string; sucursalDestino: string;
  totalItems: number; createdAt: string; updatedAt?: string;
}

interface TrasladoDetalle {
  id: number; inventarioId: number; nombre: string;
  cantidadEnviada: number; cantidadRecibida?: number;
  diferencia?: number; notas?: string;
}

interface TrasladoFull extends TrasladoResumen {
  notas?: string;
  detalles: TrasladoDetalle[];
}

interface InventarioItem { id: number; nombre: string; categoria: string; stock: number; unidad: string; }

type Vista = 'lista' | 'crear' | 'detalle' | 'recibir';
type PasoCrear = 1 | 2 | 3;

@Component({
  selector: 'app-traslados',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './traslados.component.html',
  styleUrls: ['./traslados.component.scss']
})
export class TrasladosComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  sucursalService = inject(SucursalService);
  auth = inject(AuthService);
  private readonly API = environment.apiUrl;
  private readonly refrescarPorCambioSucursal = () => {
    if (this.vista !== 'lista') {
      this.vista = 'lista';
      this.trasladoActual = null;
    }
    void this.cargarLista();
  };

  // Estado general
  vista: Vista = 'lista';
  loading = false;
  error = '';
  success = '';

  // Lista
  traslados: TrasladoResumen[] = [];
  pendientesRecepcion: TrasladoResumen[] = [];

  // Detalle
  trasladoActual: TrasladoFull | null = null;

  // Crear — wizard
  pasoCrear: PasoCrear = 1;
  sucursales: SucursalDto[] = [];
  sucursalDestinoId = '';
  notasTraslado = '';
  inventario: InventarioItem[] = [];
  inventarioFiltrado: InventarioItem[] = [];
  busquedaInv = '';
  itemsSeleccionados: { inv: InventarioItem; cantidad: number; notas: string }[] = [];

  // Recibir
  recepcion: { detalleId: number; nombre: string; cantidadEnviada: number; cantidadRecibida: number; notas: string }[] = [];

  get puedeCrear(): boolean {
    const rol = this.auth.currentUser()?.rol ?? '';
    return rol === 'owner' || rol === 'admin';
  }

  get sucursalActual(): SucursalDto | null {
    return this.sucursalService.sucursalActiva();
  }

  get estadoClass(): Record<string, string> {
    return {
      borrador: 'badge-gray',
      en_transito: 'badge-blue',
      recibido: 'badge-green',
      con_diferencias: 'badge-orange',
      cancelado: 'badge-red'
    };
  }

  get sucursalDestinoNombre(): string {
    return this.sucursales.find(s => s.id === this.sucursalDestinoId)?.nombre ?? '';
  }

  get pendientesIds(): Set<number> {
    return new Set(this.pendientesRecepcion.map(t => t.id));
  }

  get esSucursalDestinoActual(): boolean {
    return !!this.trasladoActual &&
      !!this.sucursalActual &&
      this.trasladoActual.sucursalDestinoId === this.sucursalActual.id;
  }

  get estadoLabel(): Record<string, string> {
    return {
      borrador: 'Borrador',
      en_transito: 'En tránsito',
      recibido: 'Recibido',
      con_diferencias: 'Con diferencias',
      cancelado: 'Cancelado'
    };
  }

  async ngOnInit(): Promise<void> {
    window.addEventListener('vendeapp:sucursal-changed', this.refrescarPorCambioSucursal);
    await this.sucursalService.cargar();
    await this.cargarLista();
  }

  ngOnDestroy(): void {
    window.removeEventListener('vendeapp:sucursal-changed', this.refrescarPorCambioSucursal);
  }

  async cargarLista(): Promise<void> {
    this.loading = true;
    try {
      const sid = this.sucursalActual?.id;
      const url = sid
        ? `${this.API}/traslados?sucursalId=${sid}`
        : `${this.API}/traslados`;
      this.traslados = await firstValueFrom(this.http.get<TrasladoResumen[]>(url));
      await this.cargarPendientesRecepcion();
      window.dispatchEvent(new Event('vendeapp:traslados-pendientes-changed'));
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cargando traslados';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async cargarPendientesRecepcion(): Promise<void> {
    const sid = this.sucursalActual?.id;
    const url = sid
      ? `${this.API}/traslados/pendientes-recepcion?sucursalId=${sid}`
      : `${this.API}/traslados/pendientes-recepcion`;
    this.pendientesRecepcion = await firstValueFrom(this.http.get<TrasladoResumen[]>(url));
  }

  async abrirDetalle(id: number): Promise<void> {
    this.loading = true;
    try {
      this.trasladoActual = await firstValueFrom(
        this.http.get<TrasladoFull>(`${this.API}/traslados/${id}`)
      );
      this.vista = 'detalle';
    } catch {
      this.error = 'Error cargando detalle';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // ── Crear traslado ──────────────────────────────────────────────

  async abrirCrear(): Promise<void> {
    this.pasoCrear = 1;
    this.sucursalDestinoId = '';
    this.notasTraslado = '';
    this.itemsSeleccionados = [];
    this.busquedaInv = '';
    this.sucursales = this.sucursalService.sucursales()
      .filter(s => s.id !== this.sucursalActual?.id && s.activo);
    this.vista = 'crear';
    this.cdr.detectChanges();
  }

  async irPaso2(): Promise<void> {
    if (!this.sucursalDestinoId) return;
    this.loading = true;
    try {
      const sid = this.sucursalActual?.id;
      const params: Record<string, string> = { porPagina: '2000' };
      if (sid) params['sucursalId'] = sid;
      const resp = await firstValueFrom(
        this.http.get<{ items: InventarioItem[] }>(`${this.API}/inventario`, { params })
      );
      this.inventario = resp.items ?? [];
      this.filtrarInventario();
      this.pasoCrear = 2;
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cargando inventario';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  filtrarInventario(): void {
    const q = this.busquedaInv.toLowerCase();
    const idsYa = new Set(this.itemsSeleccionados.map(i => i.inv.id));
    this.inventarioFiltrado = this.inventario.filter(i =>
      !idsYa.has(i.id) &&
      (!q || i.nombre.toLowerCase().includes(q) || i.categoria.toLowerCase().includes(q))
    );
  }

  get inventarioDisponibleCount(): number {
    return this.inventarioFiltrado.filter(i => i.stock > 0).length;
  }

  agregarItem(inv: InventarioItem): void {
    if (this.itemsSeleccionados.some(i => i.inv.id === inv.id)) return;
    if (inv.stock <= 0) return; // sin stock en origen
    this.itemsSeleccionados.push({ inv, cantidad: 1, notas: '' });
    this.filtrarInventario();
    this.cdr.detectChanges();
  }

  quitarItem(idx: number): void {
    this.itemsSeleccionados.splice(idx, 1);
    this.filtrarInventario();
    this.cdr.detectChanges();
  }

  clampCantidad(item: { inv: InventarioItem; cantidad: number; notas: string }): void {
    if (!item.cantidad || item.cantidad < 1) item.cantidad = 1;
    if (item.cantidad > item.inv.stock) item.cantidad = item.inv.stock;
    this.cdr.detectChanges();
  }

  irPaso3(): void {
    if (this.itemsSeleccionados.length === 0) return;
    // Corregir por si algún valor quedó fuera de rango antes de continuar
    for (const item of this.itemsSeleccionados) {
      if (item.cantidad > item.inv.stock) {
        this.error = `"${item.inv.nombre}" tiene cantidad ${item.cantidad} pero solo hay ${item.inv.stock} en stock`;
        return;
      }
      if (item.cantidad < 1) item.cantidad = 1;
    }
    this.pasoCrear = 3;
    this.cdr.detectChanges();
  }

  async confirmarCrear(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const body = {
        sucursalOrigenId: this.sucursalActual?.id,
        sucursalDestinoId: this.sucursalDestinoId,
        notas: this.notasTraslado || null,
        items: this.itemsSeleccionados.map(i => ({
          inventarioId: i.inv.id,
          cantidad: i.cantidad,
          notas: i.notas || null
        }))
      };
      await firstValueFrom(this.http.post(`${this.API}/traslados`, body));
      this.success = 'Traslado creado exitosamente';
      this.vista = 'lista';
      await this.cargarLista();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error creando traslado';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // ── Enviar ─────────────────────────────────────────────────────

  async enviar(id: number): Promise<void> {
    if (!confirm('¿Confirmar envío del traslado? Se descontará el stock de origen.')) return;
    this.loading = true;
    try {
      await firstValueFrom(this.http.post(`${this.API}/traslados/${id}/enviar`, {}));
      this.success = 'Traslado enviado. La sucursal destino vera una alerta para recibirlo.';
      if (this.trasladoActual?.id === id) await this.abrirDetalle(id);
      else await this.cargarLista();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error enviando traslado';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // ── Recibir ────────────────────────────────────────────────────

  abrirRecibir(): void {
    if (!this.trasladoActual) return;
    if (!this.esSucursalDestinoActual) {
      this.error = `Solo puedes recibir este traslado desde la sucursal destino: ${this.trasladoActual.sucursalDestino}`;
      this.cdr.detectChanges();
      return;
    }
    this.recepcion = this.trasladoActual.detalles.map(d => ({
      detalleId: d.id,
      nombre: d.nombre,
      cantidadEnviada: d.cantidadEnviada,
      cantidadRecibida: d.cantidadEnviada, // pre-fill con lo esperado
      notas: ''
    }));
    this.vista = 'recibir';
    this.cdr.detectChanges();
  }

  async confirmarRecepcion(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const body = {
        items: this.recepcion.map(r => ({
          detalleId: r.detalleId,
          cantidadRecibida: r.cantidadRecibida,
          notas: r.notas || null
        }))
      };
      await firstValueFrom(
        this.http.post(`${this.API}/traslados/${this.trasladoActual!.id}/recibir`, body, {
          params: { sucursalId: this.sucursalActual?.id ?? '' }
        })
      );
      this.success = 'Recepcion confirmada';
      await this.cargarPendientesRecepcion();
      window.dispatchEvent(new Event('vendeapp:traslados-pendientes-changed'));
      await this.abrirDetalle(this.trasladoActual!.id);
      this.vista = 'detalle';
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error confirmando recepción';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  // ── Cancelar ───────────────────────────────────────────────────

  async cancelar(id: number): Promise<void> {
    if (!confirm('¿Cancelar este traslado?')) return;
    try {
      await firstValueFrom(this.http.delete(`${this.API}/traslados/${id}`));
      this.success = 'Traslado cancelado';
      this.vista = 'lista';
      await this.cargarLista();
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cancelando traslado';
    }
    this.cdr.detectChanges();
  }

  volver(): void {
    this.error = '';
    if (this.vista === 'recibir') { this.vista = 'detalle'; return; }
    this.trasladoActual = null;
    this.vista = 'lista';
    this.cdr.detectChanges();
  }

  limpiarMensajes(): void {
    this.error = '';
    this.success = '';
  }
}
