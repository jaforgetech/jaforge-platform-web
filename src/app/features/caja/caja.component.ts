import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';
import { TurnoService, TurnoDto } from '../../core/services/turno.service';
import { OrdenService, OrdenDto } from '../../core/services/orden.service';
import { ProductoService, ProductoDto } from '../../core/services/producto.service';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatCardModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatChipsModule,
    MatDividerModule, MatProgressSpinnerModule
  ],
  templateUrl: './caja.component.html',
  styleUrls: ['./caja.component.scss']
})
export class CajaComponent implements OnInit {
  auth = inject(AuthService);
  private turnoService = inject(TurnoService);
  private ordenService = inject(OrdenService);
  private productoService = inject(ProductoService);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  turno: TurnoDto | null = null;
  ordenActual: OrdenDto | null = null;
  productos: ProductoDto[] = [];
  cajeros: { id: string; nombre: string; activo: boolean }[] = [];
  cajas: { id: string; nombre: string; activo: boolean }[] = [];
  categorias: string[] = [];
  categoriaActiva = 'Todos';
  busqueda = '';
  error = '';

  cajeroNombre = '';
  nombreCaja = '';
  efectivoInicial = 0;

  mostrandoCobro = false;
  metodoPago = 'efectivo';
  efectivoRecibido = 0;

  mostrandoCierre = false;
  efectivoContado = 0;
  observaciones = '';

  mostrandoExito = false;
  ventaExitosa: {
    orden: OrdenDto | null;
    total: number;
    metodoPago: string;
    cambio: number;
    efectivoRecibido: number;
    caja: string;
    cajero: string;
  } = this.ventaExitosaVacia();
  mostrandoVentasTurno = false;
  ordenesTurno: OrdenDto[] = [];

  // Modal anulación
  modalAnular = false;
  ordenAAnular: OrdenDto | null = null;
  motivoAnulacion = '';
  anulando = false;

  get simbolo(): string {
    return this.auth.currentTenant()?.monedaSimbolo ?? 'Q';
  }

  get esCajero(): boolean {
    return this.auth.currentUser()?.rol === 'cajero';
  }

  get cajaFijadaPorLoginPin(): boolean {
    return this.esCajero && !!this.getTokenClaim('caja_nombre');
  }

  fmt(n: number): string {
    return `${this.simbolo} ${(n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  }

  private ventaExitosaVacia() {
    return {
      orden: null,
      total: 0,
      metodoPago: '',
      cambio: 0,
      efectivoRecibido: 0,
      caja: '',
      cajero: ''
    };
  }

  get productosFiltrados(): ProductoDto[] {
    return this.productos.filter(p => {
      const porCategoria = this.categoriaActiva === 'Todos' || p.categoria === this.categoriaActiva;
      const porBusqueda = !this.busqueda ||
        p.nombre.toLowerCase().includes(this.busqueda.toLowerCase());
      return porCategoria && porBusqueda;
    });
  }

  stockEnOrden(productoId: number): number {
    return this.ordenActual?.detalles
      .filter(d => d.productoId === productoId)
      .reduce((s, d) => s + d.cantidad, 0) ?? 0;
  }

  stockDisponibleVenta(producto: ProductoDto): number | null {
    if (producto.inventarioId == null || producto.stockDisponible == null) return null;
    return Math.max(0, producto.stockDisponible - this.stockEnOrden(producto.id));
  }

  puedeAgregarProducto(producto: ProductoDto): boolean {
    const disponible = this.stockDisponibleVenta(producto);
    return disponible === null || disponible > 0;
  }

  productoPorId(productoId: number): ProductoDto | null {
    return this.productos.find(p => p.id === productoId) ?? null;
  }
// Busca esta línea en caja.component.ts:
// mostrandoCierre = false;  (la declaración de la propiedad, aprox línea 57)

// Y reemplaza donde se hace (click)="mostrandoCierre = true" por un método:
async abrirCierre(): Promise<void> {
  try {
    // Recarga el turno para tener ventas actualizadas
    this.turno = await this.turnoService.getActivo();
    this.efectivoContado = this.turno
      ? this.turno.efectivoInicial + this.turno.ventasEfectivo
      : 0;
    this.mostrandoCierre = true;
    this.cdr.detectChanges();
  } catch {
    this.error = 'Error cargando datos del turno';
  }
}
  get totalOrden(): number {
    return this.ordenActual?.detalles.reduce((s, d) => s + d.subtotal, 0) ?? 0;
  }

  get cambio(): number {
    return Math.max(0, this.efectivoRecibido - this.totalOrden);
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  private getTokenClaim(claim: string): string | null {
    const token = this.auth.getToken();
    if (!token) return null;
    try {
      return JSON.parse(atob(token.split('.')[1]))[claim] ?? null;
    } catch { return null; }
  }

  async cargar(): Promise<void> {
    this.loading = true;
    try {
      if (this.esCajero) {
        this.cajeroNombre = this.auth.currentUser()?.nombre ?? '';
        const cajaToken = this.getTokenClaim('caja_nombre');
        this.nombreCaja = cajaToken ?? '';
        this.cajeros = this.cajeroNombre ? [{ id: '', nombre: this.cajeroNombre, activo: true }] : [];
        this.cajas = cajaToken
          ? [{ id: '', nombre: cajaToken, activo: true }]
          : await firstValueFrom(this.http.get<any[]>(`${environment.apiUrl}/configuracion/cajas`));
      } else {
        const [cajeros, cajas] = await Promise.all([
          firstValueFrom(this.http.get<any[]>(`${environment.apiUrl}/configuracion/cajeros`)),
          firstValueFrom(this.http.get<any[]>(`${environment.apiUrl}/configuracion/cajas`))
        ]);
        this.cajeros = cajeros;
        this.cajas = cajas;
      }
      if (!this.cajeroNombre)
        this.cajeroNombre = this.auth.currentUser()?.nombre ?? this.cajeros[0]?.nombre ?? '';
      if (!this.nombreCaja)
        this.nombreCaja = this.getTokenClaim('caja_nombre') ?? this.cajas[0]?.nombre ?? '';
      this.turno = await this.turnoService.getActivo();
      if (this.turno) {
        const [prods, ordenes] = await Promise.all([
          this.cargarProductos(),
          this.ordenService.getAbiertas()
        ]);
        this.ordenActual = ordenes[0] ?? null;
        await this.cargarOrdenesTurno();
      }
    } catch (e) {
      this.error = 'Error cargando la caja';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async abrirTurno(): Promise<void> {
    if (!this.cajeroNombre || !this.nombreCaja) return;
    try {
      this.turno = await this.turnoService.abrir({
        cajero: this.cajeroNombre,
        nombreCaja: this.nombreCaja,
        efectivoInicial: this.efectivoInicial
      });
      await this.cargar();
    } catch (e) {
      this.error = 'Error abriendo turno';
    }
  }

  async nuevaOrden(): Promise<void> {
    try {
      this.ordenActual = await this.ordenService.nueva();
      this.cdr.detectChanges();
    } catch (e) {
      this.error = 'Error creando orden';
    }
  }

  async agregarProducto(producto: ProductoDto): Promise<void> {
    if (!this.puedeAgregarProducto(producto)) {
      this.error = `Sin existencias disponibles para ${producto.nombre}`;
      this.cdr.detectChanges();
      return;
    }
    if (!this.ordenActual) {
      this.ordenActual = await this.ordenService.nueva();
    }
    try {
      this.ordenActual = await this.ordenService.agregarItem(
        this.ordenActual.id, producto.id
      );
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error agregando producto');
    }
  }

  async quitarItem(detalleId: number): Promise<void> {
    if (!this.ordenActual) return;
    try {
      this.ordenActual = await this.ordenService.quitarItem(
        this.ordenActual.id, detalleId
      );
      this.cdr.detectChanges();
    } catch (e) {
      this.error = 'Error quitando item';
    }
  }

  abrirCobro(): void {
    this.mostrandoCobro = true;
    this.efectivoRecibido = this.totalOrden;
    this.cdr.detectChanges();
  }

  async cobrar(): Promise<void> {
    if (!this.ordenActual) return;
    const total = this.totalOrden;
    const cambio = this.cambio;
    const metodo = this.metodoPago;
    const efectivoRecibido = this.efectivoRecibido;
    try {
      const ordenCobrada = await this.ordenService.cobrar(
        this.ordenActual.id, this.metodoPago, this.efectivoRecibido
      );
      this.ordenActual = null;
      this.mostrandoCobro = false;
      this.ventaExitosa = {
        orden: ordenCobrada,
        total,
        metodoPago: metodo,
        cambio,
        efectivoRecibido,
        caja: this.turno?.nombreCaja ?? this.nombreCaja,
        cajero: this.turno?.cajero ?? this.cajeroNombre
      };
      this.mostrandoExito = true;
      await this.cargarProductos();
      await this.cargarOrdenesTurno();
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error procesando cobro');
    }
  }

  async cancelarOrden(): Promise<void> {
    if (!this.ordenActual) return;
    try {
      await this.ordenService.cancelar(this.ordenActual.id);
      this.ordenActual = null;
      this.cdr.detectChanges();
    } catch (e) {
      this.error = 'Error cancelando orden';
    }
  }

  async cargarOrdenesTurno(): Promise<void> {
    if (!this.turno) return;
    try {
      this.ordenesTurno = await this.ordenService.getTurnoActual();
    } catch {
      this.ordenesTurno = [];
    }
  }

  async toggleVentasTurno(): Promise<void> {
    this.mostrandoVentasTurno = !this.mostrandoVentasTurno;
    if (this.mostrandoVentasTurno) await this.cargarOrdenesTurno();
    this.cdr.detectChanges();
  }

  abrirModalAnular(o: OrdenDto): void {
    if (o.estado !== 'cerrada') return;
    this.ordenAAnular = o;
    this.motivoAnulacion = '';
    this.modalAnular = true;
    this.cdr.detectChanges();
  }

  cerrarModalAnular(): void {
    this.modalAnular = false;
    this.ordenAAnular = null;
    this.motivoAnulacion = '';
    this.cdr.detectChanges();
  }

  async confirmarAnulacion(): Promise<void> {
    if (!this.ordenAAnular || this.anulando) return;
    this.anulando = true;
    try {
      const anulada = await this.ordenService.anular(
        this.ordenAAnular.id,
        this.motivoAnulacion.trim() || 'Anulada desde caja'
      );
      const idx = this.ordenesTurno.findIndex(x => x.id === anulada.id);
      if (idx >= 0) this.ordenesTurno[idx] = anulada;
      this.turno = await this.turnoService.getActivo();
      await this.cargarProductos();
      this.cerrarModalAnular();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error anulando orden');
    } finally {
      this.anulando = false;
      this.cdr.detectChanges();
    }
  }

  // Mantenemos el método por compatibilidad (ya no se usa con confirm)
  async anularOrden(o: OrdenDto): Promise<void> {
    this.abrirModalAnular(o);
  }

  async cerrarTurno(): Promise<void> {
    if (!this.turno) return;
    try {
      await this.turnoService.cerrar(this.turno.id, {
        efectivoContado: this.efectivoContado,
        observaciones: this.observaciones
      });
      this.turno = null;
      this.ordenActual = null;
      this.mostrandoCierre = false;
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error cerrando turno');
      this.cdr.detectChanges();
    }
  }

  private getErrorMessage(e: any, fallback: string): string {
    return e?.error?.message ?? e?.error?.error ?? fallback;
  }

  cerrarExito(): void {
    this.mostrandoExito = false;
    this.ventaExitosa = this.ventaExitosaVacia();
    this.cdr.detectChanges();
  }

  imprimirRecibo(): void {
    if (!this.ventaExitosa.orden) return;
    const html = this.generarReciboHtml();
    const win = window.open('', '_blank', 'width=380,height=640');
    if (!win) {
      this.error = 'No se pudo abrir la ventana de impresion';
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 250);
  }

  descargarRecibo(): void {
    if (!this.ventaExitosa.orden) return;
    const texto = this.generarReciboTexto();
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recibo-orden-${this.ventaExitosa.orden.numeroOrden}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private generarReciboTexto(): string {
    const o = this.ventaExitosa.orden!;
    const lines = [
      'VendeApp',
      `Orden #${o.numeroOrden}`,
      `Fecha: ${o.fecha} ${o.horaCierre ?? ''}`.trim(),
      `Caja: ${this.ventaExitosa.caja}`,
      `Cajero: ${this.ventaExitosa.cajero}`,
      '',
      'Detalle',
      ...o.detalles.map(d => `${d.cantidad} x ${d.nombre} @ ${this.fmt(d.precio)} = ${this.fmt(d.subtotal)}`),
      '',
      `Total: ${this.fmt(o.total)}`,
      `Pago: ${this.ventaExitosa.metodoPago}`,
    ];
    if (this.ventaExitosa.metodoPago === 'efectivo') {
      lines.push(`Recibido: ${this.fmt(this.ventaExitosa.efectivoRecibido)}`);
      lines.push(`Cambio: ${this.fmt(this.ventaExitosa.cambio)}`);
    }
    lines.push('', 'Gracias por su compra');
    return lines.join('\n');
  }

  private generarReciboHtml(): string {
    const o = this.ventaExitosa.orden!;
    const detalle = o.detalles.map(d => `
      <tr>
        <td>${this.escapeHtml(d.nombre)}<br><small>${d.cantidad} x ${this.fmt(d.precio)}</small></td>
        <td class="right">${this.fmt(d.subtotal)}</td>
      </tr>
    `).join('');
    const efectivo = this.ventaExitosa.metodoPago === 'efectivo'
      ? `<div class="row"><span>Recibido</span><strong>${this.fmt(this.ventaExitosa.efectivoRecibido)}</strong></div>
         <div class="row"><span>Cambio</span><strong>${this.fmt(this.ventaExitosa.cambio)}</strong></div>`
      : '';
    return `<!doctype html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Recibo orden ${o.numeroOrden}</title>
        <style>
          body { font-family: Arial, sans-serif; width: 280px; margin: 0 auto; padding: 12px; color: #111; }
          h1 { font-size: 18px; text-align: center; margin: 0 0 4px; }
          .muted { color: #555; font-size: 12px; text-align: center; margin-bottom: 10px; }
          .meta { font-size: 12px; border-top: 1px dashed #999; border-bottom: 1px dashed #999; padding: 8px 0; }
          .row { display: flex; justify-content: space-between; gap: 8px; margin: 3px 0; }
          table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; }
          td { padding: 5px 0; border-bottom: 1px dotted #ccc; vertical-align: top; }
          .right { text-align: right; white-space: nowrap; }
          .total { font-size: 16px; border-top: 1px dashed #999; padding-top: 8px; }
          .thanks { text-align: center; margin-top: 12px; font-size: 12px; }
        </style>
      </head>
      <body>
        <h1>VendeApp</h1>
        <div class="muted">Recibo de venta</div>
        <div class="meta">
          <div class="row"><span>Orden</span><strong>#${o.numeroOrden}</strong></div>
          <div class="row"><span>Fecha</span><strong>${o.fecha} ${o.horaCierre ?? ''}</strong></div>
          <div class="row"><span>Caja</span><strong>${this.escapeHtml(this.ventaExitosa.caja)}</strong></div>
          <div class="row"><span>Cajero</span><strong>${this.escapeHtml(this.ventaExitosa.cajero)}</strong></div>
        </div>
        <table>${detalle}</table>
        <div class="row total"><span>Total</span><strong>${this.fmt(o.total)}</strong></div>
        <div class="row"><span>Pago</span><strong>${this.escapeHtml(this.ventaExitosa.metodoPago)}</strong></div>
        ${efectivo}
        <div class="thanks">Gracias por su compra</div>
      </body>
      </html>`;
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  private async cargarProductos(): Promise<{ items: ProductoDto[] }> {
    const prods = await this.productoService.getAll(true, 1, 2000);
    this.productos = prods.items;
    this.categorias = ['Todos', ...new Set(prods.items.map(p => p.categoria))];
    return { items: prods.items };
  }
}
