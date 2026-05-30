import { Component, inject, ChangeDetectorRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';
import { VentaService, VentasResumenDto, VentaDto } from '../../core/services/venta.service';
import { InventarioService, InventarioDto } from '../../core/services/inventario.service';
import { SucursalService } from '../../core/services/sucursal.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent {
  auth = inject(AuthService);
  private ventaService = inject(VentaService);
  private inventarioService = inject(InventarioService);
  private sucursalService = inject(SucursalService);
  private cdr = inject(ChangeDetectorRef);

  constructor() {
    effect(() => {
      this.sucursalService.sucursalActiva(); // suscribe al cambio de sucursal
      void this.cargar();
    });
  }

  loading = true;
  resumenHoy: VentasResumenDto | null = null;
  resumenMes: VentasResumenDto | null = null;
  ultimasVentas: VentaDto[] = [];
  alertasStock: InventarioDto[] = [];
  error = '';

  get hoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  get primerDiaMes(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
  }

  get fechaHoy(): string {
    return new Date().toLocaleDateString('es', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  }

  get simbolo(): string { return this.auth.currentTenant()?.monedaSimbolo ?? 'Q'; }

  get puedeVerFinanzas(): boolean {
    const rol = this.auth.currentUser()?.rol;
    return rol === 'owner' || rol === 'admin';
  }

  fmt(n: number): string {
    return `${this.simbolo} ${(n??0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,',')}`;
  }

  get categoriasList(): { nombre: string; total: number; pct: number }[] {
    if (!this.resumenHoy?.porCategoria) return [];
    const total = this.resumenHoy.totalVentas || 1;
    return Object.entries(this.resumenHoy.porCategoria)
      .map(([nombre, t]) => ({ nombre, total: t, pct: Math.round(t/total*100) }))
      .sort((a,b) => b.total - a.total);
  }

  async cargar(): Promise<void> {
    const sid = this.sucursalService.sucursalActiva()?.id;
    this.loading = true;
    this.cdr.detectChanges();
    try {
      const [r1, r2, u, a] = await Promise.allSettled([
        this.ventaService.getResumen(this.hoy, this.hoy, sid),
        this.ventaService.getResumen(this.primerDiaMes, this.hoy, sid),
        this.ventaService.getUltimas(this.hoy, this.hoy, sid),
        this.inventarioService.getBajoMinimo(sid),
      ]);
      if (r1.status==='fulfilled') this.resumenHoy = r1.value;
      if (r2.status==='fulfilled') this.resumenMes = r2.value;
      if (u.status==='fulfilled')  this.ultimasVentas = u.value.slice(0,5);
      if (a.status==='fulfilled')  this.alertasStock = a.value;
    } catch { this.error = 'Error cargando datos'; }
    finally { this.loading = false; this.cdr.detectChanges(); }
  }
}
