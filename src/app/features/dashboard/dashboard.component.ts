import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { MatChipsModule } from '@angular/material/chips';
import { AuthService } from '../../core/services/auth.service';
import { VentaService, VentasResumenDto, VentaDto } from '../../core/services/venta.service';
import { InventarioService, InventarioDto } from '../../core/services/inventario.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, RouterLink,
    MatCardModule, MatButtonModule, MatIconModule,
    MatProgressSpinnerModule, MatDividerModule, MatChipsModule
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit {
  auth = inject(AuthService);
  private ventaService = inject(VentaService);
  private inventarioService = inject(InventarioService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  resumenHoy: VentasResumenDto | null = null;
  resumenMes: VentasResumenDto | null = null;
  ultimasVentas: VentaDto[] = [];
  alertasStock: InventarioDto[] = [];
  error = '';

get hoy(): string {
  // Usar hora local, no UTC
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
  get primerDiaMes(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }

  get fechaHoy(): string {
    return new Date().toLocaleDateString('es-GT', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  }

  get simbolo(): string {
    return this.auth.currentTenant()?.monedaSimbolo ?? 'Q';
  }

  fmt(n: number): string {
    return `${this.simbolo} ${(n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  }

  get categoriasList(): { nombre: string; total: number; pct: number }[] {
    if (!this.resumenHoy?.porCategoria) return [];
    const total = this.resumenHoy.totalVentas || 1;
    return Object.entries(this.resumenHoy.porCategoria)
      .map(([nombre, t]) => ({ nombre, total: t, pct: Math.round(t / total * 100) }))
      .sort((a, b) => b.total - a.total);
  }

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  async cargarDatos(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    try {
      const [resHoy, resMes, ultimas, alertas] = await Promise.allSettled([
        this.ventaService.getResumen(this.hoy, this.hoy),
        this.ventaService.getResumen(this.primerDiaMes, this.hoy),
        this.ventaService.getUltimas(this.hoy, this.hoy),
        this.inventarioService.getBajoMinimo(),
      ]);

      if (resHoy.status === 'fulfilled') this.resumenHoy = resHoy.value;
      if (resMes.status === 'fulfilled') this.resumenMes = resMes.value;
      if (ultimas.status === 'fulfilled') this.ultimasVentas = ultimas.value.slice(0, 5);
      if (alertas.status === 'fulfilled') this.alertasStock = alertas.value;

    } catch (e) {
      this.error = 'Error cargando datos del dashboard';
    } finally {
      this.loading = false;
      this.cdr.detectChanges(); // ← fuerza re-render
    }
  }
}