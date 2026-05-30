import { Component, inject, ChangeDetectorRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PlanService, LimitesDto } from '../../core/services/plan.service';
import { SucursalService } from '../../core/services/sucursal.service';

interface ReporteCategoriaDto { categoria: string; total: number; cantidad: number; porcentaje: number; }
interface ReporteProductoDto { nombre: string; cantidad: number; total: number; margen: number; }
interface ReporteDto {
  desde: string; hasta: string;
  totalVentas: number; totalCosto: number; totalGastos: number;
  costoFijo: number; utilidadBruta: number; utilidadNeta: number;
  numVentas: number;
  porCategoria: ReporteCategoriaDto[];
  topProductos: ReporteProductoDto[];
  porMetodoPago: Record<string, number>;
}

interface TurnoDto {
  id: number;
  cajero: string;
  nombreCaja: string;
  fecha: string;
  horaApertura: string;
  horaCierre?: string;
  efectivoInicial: number;
  efectivoContado?: number;
  ventasEfectivo: number;
  ventasTarjeta: number;
  diferencia: number;
  estado: string;
  observaciones?: string;
}

type Vista = 'resumen' | 'categorias' | 'productos' | 'metodos' | 'turnos';
type SortDir = 'asc' | 'desc';

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatProgressSpinnerModule
  ],
  templateUrl: './reportes.component.html',
  styleUrls: ['./reportes.component.scss']
})
export class ReportesComponent {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private planService = inject(PlanService);
  private sucursalService = inject(SucursalService);
  private readonly API = environment.apiUrl;

  constructor() {
    effect(() => {
      this.sucursalService.sucursalActiva(); // suscribe al cambio de sucursal
      void this.generar();
    });
  }

  loading = false;
  reporte: ReporteDto | null = null;
  turnos: TurnoDto[] = [];
  limites: LimitesDto | null = null;
  error = '';
  vista: Vista = 'resumen';
  sortKey = '';
  sortDir: SortDir = 'desc';

  columnas: Record<Exclude<Vista, 'resumen'>, { key: string; label: string }[]> = {
    categorias: [
      { key: 'categoria', label: 'Categoria' },
      { key: 'total', label: 'Ventas' },
      { key: 'cantidad', label: 'Unidades' },
      { key: 'porcentaje', label: '% total' },
      { key: 'participacion', label: 'Participacion' },
    ],
    productos: [
      { key: 'rank', label: '#' },
      { key: 'nombre', label: 'Producto' },
      { key: 'cantidad', label: 'Unidades' },
      { key: 'total', label: 'Ventas' },
      { key: 'margen', label: 'Margen' },
    ],
    metodos: [
      { key: 'metodo', label: 'Metodo' },
      { key: 'total', label: 'Total' },
      { key: 'pct', label: '% total' },
    ],
    turnos: [
      { key: 'fecha', label: 'Fecha' },
      { key: 'nombreCaja', label: 'Caja' },
      { key: 'cajero', label: 'Cajero' },
      { key: 'horaApertura', label: 'Apertura' },
      { key: 'horaCierre', label: 'Cierre' },
      { key: 'efectivoInicial', label: 'Efectivo inicial' },
      { key: 'ventasEfectivo', label: 'Ventas efectivo' },
      { key: 'ventasTarjeta', label: 'Ventas tarjeta' },
      { key: 'efectivoContado', label: 'Contado' },
      { key: 'diferencia', label: 'Diferencia' },
      { key: 'estado', label: 'Estado' },
      { key: 'observaciones', label: 'Observaciones' },
    ],
  };

  columnasVisibles: Record<string, boolean> = Object.values(this.columnas)
    .flat()
    .reduce((acc, c) => ({ ...acc, [c.key]: true }), {});

  // Filtros de fecha
  hoy = this.fechaStr(new Date());
  primerDiaMes = this.primerDia();
  desde = this.primerDiaMes;
  hasta = this.hoy;

  // Períodos rápidos
  periodos = [
    { label: 'Hoy', desde: () => this.hoy, hasta: () => this.hoy },
    { label: 'Esta semana', desde: () => this.inicioSemana(), hasta: () => this.hoy },
    { label: 'Este mes', desde: () => this.primerDiaMes, hasta: () => this.hoy },
    { label: 'Mes anterior', desde: () => this.primerDiaMesAnterior(), hasta: () => this.ultimoDiaMesAnterior() },
  ];

  private fechaStr(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  private primerDia(): string {
    const d = new Date(); d.setDate(1);
    return this.fechaStr(d);
  }

  private inicioSemana(): string {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay());
    return this.fechaStr(d);
  }

  private primerDiaMesAnterior(): string {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-1);
    return this.fechaStr(d);
  }

  private ultimoDiaMesAnterior(): string {
    const d = new Date(); d.setDate(0);
    return this.fechaStr(d);
  }

  get margenTotal(): number {
    if (!this.reporte || this.reporte.totalVentas === 0) return 0;
    return (this.reporte.utilidadBruta / this.reporte.totalVentas) * 100;
  }

  get metodosList(): { metodo: string; total: number; pct: number }[] {
    if (!this.reporte) return [];
    const total = this.reporte.totalVentas || 1;
    return Object.entries(this.reporte.porMetodoPago)
      .map(([metodo, t]) => ({ metodo, total: t, pct: Math.round(t / total * 100) }))
      .sort((a, b) => b.total - a.total);
  }

  get excelDisponible(): boolean {
    return !!this.limites?.excelHabilitado;
  }

  get categoriasOrdenadas(): ReporteCategoriaDto[] {
    return this.sortRows(this.reporte?.porCategoria ?? []);
  }

  get productosOrdenados(): (ReporteProductoDto & { rank: number })[] {
    return this.sortRows((this.reporte?.topProductos ?? []).map((p, index) => ({ ...p, rank: index + 1 })));
  }

  get metodosOrdenados(): { metodo: string; total: number; pct: number }[] {
    return this.sortRows(this.metodosList);
  }

  get turnosOrdenados(): TurnoDto[] {
    return this.sortRows(this.turnos);
  }

  get turnosCerrados(): number {
    return this.turnos.filter(t => t.estado === 'cerrado').length;
  }

  get totalVentasTurnos(): number {
    return this.turnos.reduce((s, t) => s + t.ventasEfectivo + t.ventasTarjeta, 0);
  }

  get diferenciaTurnos(): number {
    return this.turnos.reduce((s, t) => s + t.diferencia, 0);
  }

  async setPeriodo(p: { label: string; desde: () => string; hasta: () => string }): Promise<void> {
    this.desde = p.desde();
    this.hasta = p.hasta();
    await this.generar();
  }

  async generar(): Promise<void> {
    const sid = this.sucursalService.sucursalActiva()?.id;
    this.loading = true;
    this.error = '';
    try {
      const params: Record<string, string> = { desde: this.desde, hasta: this.hasta };
      if (sid) params['sucursalId'] = sid;
      const turnosParams: Record<string, string> = { desde: this.desde, hasta: this.hasta };
      if (sid) turnosParams['sucursalId'] = sid;
      this.reporte = await firstValueFrom(
        this.http.get<ReporteDto>(`${this.API}/reportes`, { params })
      );
      this.turnos = await firstValueFrom(
        this.http.get<TurnoDto[]>(`${this.API}/turnos/historial`, { params: turnosParams })
      );
      this.limites = await this.planService.getLimites();
    } catch {
      this.error = 'Error generando reporte';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  fmt(n: number): string {
    return `Q ${(n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  }

  barWidth(val: number, max: number): number {
    return max > 0 ? Math.round((val / max) * 100) : 0;
  }

  setVista(v: Vista): void {
    this.vista = v;
    this.sortKey = '';
    this.sortDir = 'desc';
  }

  columnasVista(): { key: string; label: string }[] {
    return this.vista === 'resumen' ? [] : this.columnas[this.vista];
  }

  visible(key: string): boolean {
    return this.columnasVisibles[key] !== false;
  }

  toggleColumna(key: string): void {
    this.columnasVisibles[key] = !this.visible(key);
  }

  ordenar(key: string): void {
    if (key === 'participacion') key = 'porcentaje';
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
      return;
    }
    this.sortKey = key;
    this.sortDir = 'asc';
  }

  sortIcon(key: string): string {
    const normalized = key === 'participacion' ? 'porcentaje' : key;
    if (this.sortKey !== normalized) return 'unfold_more';
    return this.sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  private sortRows<T extends Record<string, any>>(rows: T[]): T[] {
    if (!this.sortKey) return rows;
    const dir = this.sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[this.sortKey];
      const bv = b[this.sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return -1 * dir;
      if (bv == null) return 1 * dir;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), 'es', { numeric: true }) * dir;
    });
  }

  exportarExcel(): void {
    if (!this.reporte) return;
    if (!this.excelDisponible) {
      this.error = 'Exportar Excel esta disponible desde el plan Estandar.';
      return;
    }

    const html = `
      <html><head><meta charset="utf-8"></head><body>
      <h2>VendeApp - Reporte ${this.desde} a ${this.hasta}</h2>
      ${this.tablaHtml('Resumen', [
        ['Ventas totales', this.reporte.totalVentas],
        ['Costo de ventas', this.reporte.totalCosto],
        ['Gastos operativos', this.reporte.totalGastos],
        ['Costo fijo', this.reporte.costoFijo],
        ['Utilidad bruta', this.reporte.utilidadBruta],
        ['Utilidad neta', this.reporte.utilidadNeta],
        ['Transacciones', this.reporte.numVentas],
      ])}
      ${this.tablaHtml('Categorias', this.reporte.porCategoria.map(c => [c.categoria, c.total, c.cantidad, c.porcentaje]))}
      ${this.tablaHtml('Top productos', this.reporte.topProductos.map(p => [p.nombre, p.cantidad, p.total, p.margen]))}
      ${this.tablaHtml('Metodos de pago', this.metodosList.map(m => [m.metodo, m.total, m.pct]))}
      ${this.tablaHtml('Turnos', this.turnos.map(t => [t.fecha, t.nombreCaja, t.cajero, t.horaApertura, t.horaCierre ?? '', t.efectivoInicial, t.ventasEfectivo, t.ventasTarjeta, t.efectivoContado ?? '', t.diferencia, t.estado, t.observaciones ?? '']))}
      </body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vendeapp-reporte-${this.desde}-${this.hasta}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private tablaHtml(titulo: string, rows: any[][]): string {
    const tr = rows.map(r => `<tr>${r.map(c => `<td>${this.escapeHtml(String(c ?? ''))}</td>`).join('')}</tr>`).join('');
    return `<h3>${titulo}</h3><table border="1" cellspacing="0" cellpadding="4">${tr}</table>`;
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
  }
}
