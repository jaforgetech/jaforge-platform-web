import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';
import { TurnoService, TurnoDto } from '../../core/services/turno.service';
import { OrdenService, OrdenDto } from '../../core/services/orden.service';
import { ProductoService, ProductoDto } from '../../core/services/producto.service';

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatCardModule,
    MatFormFieldModule, MatInputModule, MatChipsModule,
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
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  turno: TurnoDto | null = null;
  ordenActual: OrdenDto | null = null;
  productos: ProductoDto[] = [];
  categorias: string[] = [];
  categoriaActiva = 'Todos';
  busqueda = '';
  error = '';

  cajeroNombre = '';
  nombreCaja = 'Caja 1';
  efectivoInicial = 0;

  mostrandoCobro = false;
  metodoPago = 'efectivo';
  efectivoRecibido = 0;

  mostrandoCierre = false;
  efectivoContado = 0;
  observaciones = '';

  mostrandoExito = false;
  ventaExitosa = { total: 0, metodoPago: '', cambio: 0 };

  get simbolo(): string {
    return this.auth.currentTenant()?.monedaSimbolo ?? 'Q';
  }

  fmt(n: number): string {
    return `${this.simbolo} ${(n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  }

  get productosFiltrados(): ProductoDto[] {
    return this.productos.filter(p => {
      const porCategoria = this.categoriaActiva === 'Todos' || p.categoria === this.categoriaActiva;
      const porBusqueda = !this.busqueda ||
        p.nombre.toLowerCase().includes(this.busqueda.toLowerCase());
      return porCategoria && porBusqueda;
    });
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

  async cargar(): Promise<void> {
    this.loading = true;
    try {
      this.turno = await this.turnoService.getActivo();
      if (this.turno) {
        const [prods, ordenes] = await Promise.all([
          this.productoService.getAll(true),
          this.ordenService.getAbiertas()
        ]);
        this.productos = prods;
        this.categorias = ['Todos', ...new Set(prods.map(p => p.categoria))];
        this.ordenActual = ordenes[0] ?? null;
      }
    } catch (e) {
      this.error = 'Error cargando la caja';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async abrirTurno(): Promise<void> {
    if (!this.cajeroNombre.trim()) return;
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
    if (!this.ordenActual) {
      this.ordenActual = await this.ordenService.nueva();
    }
    try {
      this.ordenActual = await this.ordenService.agregarItem(
        this.ordenActual.id, producto.id
      );
      this.cdr.detectChanges();
    } catch (e) {
      this.error = 'Error agregando producto';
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
    try {
      await this.ordenService.cobrar(
        this.ordenActual.id, this.metodoPago, this.efectivoRecibido
      );
      this.ordenActual = null;
      this.mostrandoCobro = false;
      this.ventaExitosa = { total, metodoPago: metodo, cambio };
      this.mostrandoExito = true;
      this.cdr.detectChanges();
    } catch (e) {
      this.error = 'Error procesando cobro';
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
    } catch (e) {
      this.error = 'Error cerrando turno';
    }
  }
}