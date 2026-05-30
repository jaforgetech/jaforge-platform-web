import { Component, inject, ChangeDetectorRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { OrdenCompraService, OrdenCompraDto, CreateOrdenCompraRequest } from '../../core/services/orden-compra.service';
import { InventarioService, InventarioDto } from '../../core/services/inventario.service';
import { ProveedorService, ProveedorDto } from '../../core/services/proveedor.service';
import { AuthService } from '../../core/services/auth.service';
import { SucursalService } from '../../core/services/sucursal.service';
import { TableState } from '../../shared/table/table-state';

type Modal = 'none' | 'form' | 'detalle' | 'recibir';
type Filtro = 'todos' | 'borrador' | 'confirmada' | 'recibida' | 'cancelada';

@Component({
  selector: 'app-ordenes-compra',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatProgressSpinnerModule
  ],
  templateUrl: './ordenes-compra.component.html',
  styleUrls: ['./ordenes-compra.component.scss']
})
export class OrdenesCompraComponent {
  private service = inject(OrdenCompraService);
  private inventarioService = inject(InventarioService);
  private proveedorService = inject(ProveedorService);
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  sucursalService = inject(SucursalService);

  loading = true;
  ordenes: OrdenCompraDto[] = [];
  inventarioItems: InventarioDto[] = [];
  proveedores: ProveedorDto[] = [];
  filtro: Filtro = 'todos';
  error = '';
  ordenesTable = new TableState<OrdenCompraDto>([
    { key: 'numero', label: 'Numero' },
    { key: 'proveedor', label: 'Proveedor', value: o => o.proveedor ?? '' },
    { key: 'sucursal', label: 'Sucursal', value: o => o.sucursalNombre ?? '' },
    { key: 'fecha', label: 'Fecha' },
    { key: 'items', label: 'Items', value: o => o.detalles.length },
    { key: 'total', label: 'Total' },
    { key: 'estado', label: 'Estado' },
    { key: 'createdAt', label: 'Creado' },
    { key: 'updatedAt', label: 'Modificado', value: o => o.updatedAt ?? '' }
  ]);

  modal: Modal = 'none';
  ordenSeleccionada: OrdenCompraDto | null = null;
  notasRecepcion = '';

  // Form nueva orden
  form: CreateOrdenCompraRequest = this.formVacio();
  nuevoDetalle = { 
    inventarioId: undefined as number | undefined, 
    nombre: '', 
    cantidad: 1, 
    costoUnitario: 0 
  };

  get ordenesFiltradas(): OrdenCompraDto[] {
    const filtradas = this.filtro === 'todos'
      ? this.ordenes
      : this.ordenes.filter(o => o.estado === this.filtro);
    return this.ordenesTable.sortRows(filtradas);
  }

  get totalForm(): number {
    return this.form.detalles.reduce((s, d) => s + d.cantidad * d.costoUnitario, 0);
  }

  get puedeVerFinanzas(): boolean {
    const rol = this.auth.currentUser()?.rol;
    return rol === 'owner' || rol === 'admin';
  }

  get sucursalRequeridaSinSeleccion(): boolean {
    return this.sucursalService.sucursales().length > 0 && !this.form.sucursalId;
  }

  constructor() {
    void this.sucursalService.cargar();
    effect(() => {
      this.sucursalService.sucursalActiva();
      void this.cargar();
    });
  }

  private formVacio(): CreateOrdenCompraRequest {
    return {
      proveedor: '',
      fechaEntrega: undefined,
      notas: '',
      sucursalId: this.sucursalService.sucursalActiva()?.id ?? null,
      detalles: []
    };
  }

  async cargar(): Promise<void> {
    this.loading = true;
    const sid = this.sucursalService.sucursalActiva()?.id;
    try {
      const [ordenes, inv, proveedores] = await Promise.all([
        this.service.getAll(undefined, sid),
        this.inventarioService.getAll(1, 2000, sid),
        this.proveedorService.getAll(1, 500)
      ]);
      this.ordenes = ordenes;
      this.inventarioItems = inv.items;
      this.proveedores = proveedores.items;
    } catch {
      this.error = 'Error cargando órdenes de compra';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  abrirNueva(): void {
    this.form = this.formVacio();
    this.nuevoDetalle = { inventarioId: undefined, nombre: '', cantidad: 1, costoUnitario: 0 };
    this.modal = 'form';
    this.cdr.markForCheck();
  }

  async onSucursalDestinoChange(): Promise<void> {
    this.form.detalles = [];
    this.nuevoDetalle = { inventarioId: undefined, nombre: '', cantidad: 1, costoUnitario: 0 };
    try {
      const inv = await this.inventarioService.getAll(1, 2000, this.form.sucursalId ?? undefined);
      this.inventarioItems = inv.items;
    } catch {
      this.error = 'Error cargando inventario de la sucursal';
    } finally {
      this.cdr.markForCheck();
    }
  }

  abrirDetalle(o: OrdenCompraDto): void {
    this.ordenSeleccionada = o;
    this.modal = 'detalle';
    this.cdr.markForCheck();
  }

  abrirRecibir(o: OrdenCompraDto): void {
    this.ordenSeleccionada = o;
    this.notasRecepcion = '';
    this.modal = 'recibir';
    this.cdr.markForCheck();
  }

  cerrarModal(): void {
    this.modal = 'none';
    this.ordenSeleccionada = null;
    this.error = '';
    this.cdr.markForCheck();
  }

  onInventarioChange(id: number | null): void {
    if (!id) {
      this.nuevoDetalle.nombre = '';
      this.nuevoDetalle.costoUnitario = 0;
      return;
    }
    if (id) {
      const item = this.inventarioItems.find(i => i.id === id);
      if (item) {
        if (!this.form.sucursalId && item.sucursalId) {
          this.form.sucursalId = item.sucursalId;
        }
        this.nuevoDetalle.nombre = item.nombre;
        this.nuevoDetalle.costoUnitario = this.puedeVerFinanzas ? item.costoUnitario : 0;
      }
    }
  }

  agregarDetalle(): void {
    if (!this.nuevoDetalle.nombre.trim() || this.nuevoDetalle.cantidad <= 0 || !this.nuevoDetalle.inventarioId) {
      this.error = 'Selecciona un item de inventario';
      this.cdr.markForCheck();
      return;
    }
    this.form.detalles.push({
      ...this.nuevoDetalle,
      costoUnitario: this.puedeVerFinanzas ? this.nuevoDetalle.costoUnitario : 0
    });
    this.nuevoDetalle = { inventarioId: undefined, nombre: '', cantidad: 1, costoUnitario: 0 };
    this.cdr.markForCheck();
  }

  quitarDetalle(idx: number): void {
    this.form.detalles.splice(idx, 1);
    this.cdr.markForCheck();
  }

  async guardar(): Promise<void> {
    if (!this.form.proveedor) { this.error = 'Selecciona un proveedor'; return; }
    if (!this.form.sucursalId) { this.error = 'Selecciona la sucursal destino'; return; }
    if (this.form.detalles.length === 0) { this.error = 'Agrega al menos un producto'; return; }
    try {
      const request = this.puedeVerFinanzas
        ? this.form
        : {
            ...this.form,
            detalles: this.form.detalles.map(d => ({ ...d, costoUnitario: 0 }))
          };
      const created = await this.service.create(request);
      this.ordenes.unshift(created);
      this.cerrarModal();
      this.cdr.markForCheck();
    } catch {
      this.error = 'Error creando orden de compra';
      this.cdr.markForCheck();
    }
  }

  async confirmar(o: OrdenCompraDto): Promise<void> {
    try {
      const updated = await this.service.confirmar(o.id);
      this.reemplazar(updated);
      this.cdr.markForCheck();
    } catch { this.error = 'Error confirmando orden'; }
  }

  async recibir(): Promise<void> {
    if (!this.ordenSeleccionada) return;
    try {
      const updated = await this.service.recibir(this.ordenSeleccionada.id, this.notasRecepcion);
      this.reemplazar(updated);
      this.cerrarModal();
      this.cdr.markForCheck();
    } catch { this.error = 'Error recibiendo orden'; }
  }

  async cancelar(o: OrdenCompraDto): Promise<void> {
    if (!confirm(`¿Cancelar orden ${o.numero}?`)) return;
    try {
      const updated = await this.service.cancelar(o.id);
      this.reemplazar(updated);
      this.cdr.markForCheck();
    } catch { this.error = 'Error cancelando orden'; }
  }

  private reemplazar(o: OrdenCompraDto): void {
    const idx = this.ordenes.findIndex(x => x.id === o.id);
    if (idx >= 0) this.ordenes[idx] = o;
  }

  estadoClass(estado: string): string {
    const map: Record<string, string> = {
      borrador: 'gris', confirmada: 'azul', recibida: 'verde', cancelada: 'rojo'
    };
    return map[estado] ?? 'gris';
  }

  getInventarioNombre(id?: number | null): string {
    if (!id) return '—';
    return this.inventarioItems.find(i => i.id === id)?.nombre ?? '—';
  }
}
