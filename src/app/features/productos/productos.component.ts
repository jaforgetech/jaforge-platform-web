import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ProductoService, ProductoDto, CreateProductoRequest, CategoriaProductoDto } from '../../core/services/producto.service';
import { InventarioService, InventarioDto } from '../../core/services/inventario.service';
import { AuthService } from '../../core/services/auth.service';
import { PlanService, LimitesDto } from '../../core/services/plan.service';
import { TableState } from '../../shared/table/table-state';

type Modal = 'none' | 'form' | 'vincular';

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatSlideToggleModule,
    MatProgressSpinnerModule, MatCheckboxModule
  ],
  templateUrl: './productos.component.html',
  styleUrls: ['./productos.component.scss']
})
export class ProductosComponent implements OnInit {
  private productoService = inject(ProductoService);
  private inventarioService = inject(InventarioService);
  private auth = inject(AuthService);
  private planService = inject(PlanService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  productos: ProductoDto[] = [];
  inventarioItems: InventarioDto[] = [];
  categorias: CategoriaProductoDto[] = [];
  busqueda = '';
  error = '';
  limites: LimitesDto | null = null;
  pagina = 1;
  total = 0;
  readonly porPagina = 50;
  private buscarTimer: ReturnType<typeof setTimeout> | null = null;
  productoTable = new TableState<ProductoDto>([
    { key: 'sku', label: 'SKU' },
    { key: 'nombre', label: 'Nombre' },
    { key: 'marca', label: 'Marca', value: p => p.marca ?? '' },
    { key: 'categoria', label: 'Categoria' },
    { key: 'precio', label: 'Precio' },
    { key: 'costo', label: 'Costo' },
    { key: 'margen', label: 'Margen' },
    { key: 'unidadMedida', label: 'Unidad' },
    { key: 'inventarioId', label: 'Stock', value: p => this.getInventarioNombre(p.inventarioId) },
    { key: 'disponible', label: 'Estado', value: p => p.disponible ? 'Activo' : 'Inactivo' },
    { key: 'createdAt', label: 'Creado' },
    { key: 'updatedAt', label: 'Modificado', value: p => p.updatedAt ?? '' },
    { key: 'acciones', label: 'Acciones', sortable: false }
  ]);

  modal: Modal = 'none';
  editando: ProductoDto | null = null;
  vinculando: ProductoDto | null = null;
  inventarioIdSeleccionado: number | null = null;

  form: CreateProductoRequest & { disponible: boolean } = this.formVacio();

  get productosFiltrados(): ProductoDto[] { return this.productoTable.sortRows(this.productos); }

  get puedeVerFinanzas(): boolean {
    const rol = this.auth.currentUser()?.rol;
    return rol === 'owner' || rol === 'admin';
  }

  get productosLimitAlcanzado(): boolean { return !!this.limites?.productosLimitAlcanzado; }

  get totalPaginas(): number { return Math.max(1, Math.ceil(this.total / this.porPagina)); }

  onBusqueda(): void {
    if (this.buscarTimer) clearTimeout(this.buscarTimer);
    this.buscarTimer = setTimeout(() => { this.pagina = 1; this.cargar(); }, 400);
  }

  clearBusqueda(): void { this.busqueda = ''; this.pagina = 1; this.cargar(); }

  irPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas || n === this.pagina) return;
    this.pagina = n;
    this.cargar();
  }

  private formVacio(): CreateProductoRequest & { disponible: boolean } {
    return {
      nombre: '', categoria: '', precio: 0, costo: 0,
      sku: '', marca: '', unidadMedida: 'unidad',
      peso: undefined, volumen: undefined,
      controlLote: false, controlSerie: false, disponible: true,
      imagenUrl: null, descripcion: null
    };
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.loading = true;
    try {
      const [prods, inv, cats] = await Promise.all([
        this.productoService.getAll(false, this.pagina, this.porPagina, this.busqueda || undefined),
        this.inventarioService.getAll(1, 2000),
        this.productoService.getCategorias()
      ]);
      this.productos = prods.items;
      this.total = prods.total;
      this.inventarioItems = inv.items;
      this.categorias = cats;
      this.limites = await this.planService.getLimites();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error cargando productos');
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  abrirCrear(): void {
    if (this.productosLimitAlcanzado) {
      this.error = 'Tu plan ya alcanzo el limite de productos. Actualiza tu plan para agregar mas.';
      return;
    }
    this.editando = null;
    this.form = this.formVacio();
    this.modal = 'form';
    this.cdr.markForCheck();
  }

  abrirEditar(p: ProductoDto): void {
    this.editando = p;
    this.form = {
      nombre: p.nombre, categoria: p.categoria,
      precio: p.precio, costo: p.costo,
      sku: p.sku ?? '', marca: p.marca ?? '',
      unidadMedida: p.unidadMedida ?? 'unidad',
      peso: p.peso, volumen: p.volumen,
      controlLote: p.controlLote, controlSerie: p.controlSerie,
      disponible: p.disponible,
      imagenUrl: p.imagenUrl ?? null,
      descripcion: p.descripcion ?? null
    };
    this.modal = 'form';
    this.cdr.markForCheck();
  }

  abrirVincular(p: ProductoDto): void {
    this.vinculando = p;
    this.inventarioIdSeleccionado = p.inventarioId ?? null;
    this.modal = 'vincular';
    this.cdr.markForCheck();
  }

  cerrarModal(): void {
    this.modal = 'none';
    this.editando = null;
    this.vinculando = null;
    this.error = '';
    this.cdr.markForCheck();
  }

  async guardar(): Promise<void> {
    if (!this.form.nombre.trim()) return;
    try {
      const data = this.puedeVerFinanzas ? this.form : { ...this.form, costo: undefined };
      if (this.editando) {
        await this.productoService.update(this.editando.id, data);
      } else {
        await this.productoService.create({ ...this.form, costo: this.puedeVerFinanzas ? this.form.costo : 0 });
      }
      this.cerrarModal();
      await this.cargar();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error guardando producto');
      this.cdr.markForCheck();
    }
  }

  async guardarVinculo(): Promise<void> {
    if (!this.vinculando) return;
    try {
      await this.productoService.vincularInventario(this.vinculando.id, this.inventarioIdSeleccionado);
      const idx = this.productos.findIndex(p => p.id === this.vinculando!.id);
      if (idx >= 0) this.productos[idx] = { ...this.productos[idx], inventarioId: this.inventarioIdSeleccionado ?? undefined };
      this.cerrarModal();
      this.cdr.markForCheck();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error vinculando inventario');
      this.cdr.markForCheck();
    }
  }

  async eliminar(p: ProductoDto): Promise<void> {
    if (!confirm(`¿Eliminar "${p.nombre}"?`)) return;
    try {
      await this.productoService.delete(p.id);
      await this.cargar();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error eliminando producto');
      this.cdr.markForCheck();
    }
  }

  private getErrorMessage(e: any, fallback: string): string {
    if (e?.error?.code === 'TENANT_SUSPENDED') {
      return e.error.message ?? e.error.error ?? 'Esta empresa se encuentra suspendida. Contacta a soporte para reactivar el servicio.';
    }
    return e?.error?.message ?? e?.error?.error ?? fallback;
  }

  getInventarioNombre(id?: number | null): string {
    if (!id) return '—';
    return this.inventarioItems.find(i => i.id === id)?.nombre ?? '—';
  }

  margenClass(m: number = 0): string {
    if (m >= 40) return 'ok';
    if (m >= 20) return 'medio';
    return 'bajo';
  }
}
