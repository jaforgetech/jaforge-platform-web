import { Component, inject, ChangeDetectorRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { InventarioService, InventarioDto, CreateInventarioRequest, CategoriaInventarioDto, MovimientoDto } from '../../core/services/inventario.service';
import { ProductoService, ProductoDto } from '../../core/services/producto.service';
import { OrdenService, OrdenDto } from '../../core/services/orden.service';
import { OrdenCompraService, OrdenCompraDto } from '../../core/services/orden-compra.service';
import { AuthService } from '../../core/services/auth.service';
import { SucursalService } from '../../core/services/sucursal.service';
import { TableState } from '../../shared/table/table-state';

type Modal = 'none' | 'form' | 'ajuste' | 'categorias' | 'kardex';
interface SucursalConfigDto { id: string; nombre: string; codigo?: string | null; esCentroDistribucion: boolean; activo: boolean; }

// ── Interfaces para modales del kardex ───────────────────────────────────────
interface KardexTrasladoDetalle { id: number; nombre: string; cantidadEnviada: number; cantidadRecibida?: number; }
interface KardexTrasladoDto { id: number; folio: string; estado: string; sucursalOrigen: string; sucursalDestino: string; notas?: string; createdAt: string; detalles: KardexTrasladoDetalle[]; }
interface KardexPedidoDetalle { nombre: string; precio: number; cantidad: number; subtotal: number; }
interface KardexPedidoOnlineDto { id: number; numero: string; estado: string; nombreCliente: string; emailCliente: string; metodoPago: string; tipoEntrega: string; total: number; notas?: string; createdAt: string; detalles: KardexPedidoDetalle[]; }

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule],
  templateUrl: './inventario.component.html',
  styleUrls: ['./inventario.component.scss']
})
export class InventarioComponent {
  private service = inject(InventarioService);
  private http = inject(HttpClient);
  private productoService = inject(ProductoService);
  private ordenService = inject(OrdenService);
  private ordenCompraService = inject(OrdenCompraService);
  private auth = inject(AuthService);
  private sucursalService = inject(SucursalService);
  private cdr = inject(ChangeDetectorRef);
  private readonly API = environment.apiUrl;

  constructor() {
    effect(() => {
      this.sucursalService.sucursalActiva(); // suscribe al cambio de sucursal
      void this.cargar();
    });
  }

  Math = Math;
  loading = true;
  items: InventarioDto[] = [];
  categorias: CategoriaInventarioDto[] = [];
  productos: ProductoDto[] = [];
  sucursales: SucursalConfigDto[] = [];
  busqueda = '';
  filtroEstado = 'todos';
  filtroCategoria = 'todas';
  error = '';
  inventarioTable = new TableState<InventarioDto>([
    { key: 'nombre', label: 'Producto' },
    { key: 'categoria', label: 'Categoria' },
    { key: 'stock', label: 'Stock' },
    { key: 'stockMinimo', label: 'Minimo' },
    { key: 'unidad', label: 'Unidad' },
    { key: 'sucursalNombre', label: 'Sucursal', value: item => item.sucursalNombre ?? 'Sin sucursal' },
    { key: 'costoUnitario', label: 'Costo unit.' },
    { key: 'estado', label: 'Estado', value: item => item.agotado ? 'Agotado' : item.bajoMinimo ? 'Bajo minimo' : 'En orden' },
    { key: 'createdAt', label: 'Creado' },
    { key: 'updatedAt', label: 'Modificado', value: item => item.updatedAt ?? '' },
    { key: 'acciones', label: 'Acciones', sortable: false }
  ]);

  modal: Modal = 'none';
  editando: InventarioDto | null = null;
  form: CreateInventarioRequest = this.formVacio();

  ajusteCantidad = 0;
  ajusteMotivo = '';
  ajusteItem: InventarioDto | null = null;
  nuevaCategoria = '';

  // Kardex
  kardexItem: InventarioDto | null = null;
  kardexMovimientos: MovimientoDto[] = [];
  kardexLoading = false;
  kardexTotal = 0;
  kardexPagina = 1;

  // Modal detalle Orden (venta)
  ordenModal: OrdenDto | null = null;
  ordenLoading = false;

  // Modal detalle Orden de Compra
  ordenCompraModal: OrdenCompraDto | null = null;
  ordenCompraLoading = false;

  // Modal detalle Traslado
  trasladoModal: KardexTrasladoDto | null = null;
  trasladoLoading = false;

  // Modal detalle Pedido Online
  pedidoOnlineModal: KardexPedidoOnlineDto | null = null;
  pedidoOnlineLoading = false;

  get itemsFiltrados(): InventarioDto[] {
    const filtrados = this.items.filter(i => {
      const porBusqueda = !this.busqueda ||
        i.nombre.toLowerCase().includes(this.busqueda.toLowerCase()) ||
        i.categoria.toLowerCase().includes(this.busqueda.toLowerCase());
      const porEstado = this.filtroEstado === 'todos' ||
        (this.filtroEstado === 'bajo' && i.bajoMinimo && !i.agotado) ||
        (this.filtroEstado === 'agotado' && i.agotado) ||
        (this.filtroEstado === 'ok' && !i.bajoMinimo);
      const porCategoria = this.filtroCategoria === 'todas' ||
        i.categoria === this.filtroCategoria;
      return porBusqueda && porEstado && porCategoria;
    });
    return this.inventarioTable.sortRows(filtrados);
  }

  get totalItems(): number { return this.items.length; }
  get totalBajoMinimo(): number { return this.items.filter(i => i.bajoMinimo && !i.agotado).length; }
  get totalAgotados(): number { return this.items.filter(i => i.agotado).length; }
  get sucursalActiva() { return this.sucursalService.sucursalActiva(); }
  get puedeVerFinanzas(): boolean {
    const rol = this.auth.currentUser()?.rol;
    return rol === 'owner' || rol === 'admin';
  }

  private formVacio(): CreateInventarioRequest {
    return { nombre: '', categoria: '', stock: 0, stockMinimo: 5, unidad: 'unidades', costoUnitario: 0, productoId: null, sucursalId: this.sucursalService.sucursalActiva()?.id ?? null };
  }

  async cargar(): Promise<void> {
    const sid = this.sucursalService.sucursalActiva()?.id;
    this.loading = true;
    try {
      const [inv, cats, prods, sucursales] = await Promise.all([
        this.service.getAll(1, 2000, sid),
        this.service.getCategorias(),
        this.productoService.getAll(false, 1, 2000),
        this.cargarSucursales()
      ]);
      this.items = inv.items;
      this.categorias = cats;
      this.productos = prods.items.filter(p => !p.inventarioId);
      this.sucursales = sucursales;
    } catch { this.error = 'Error cargando inventario'; }
    finally { this.loading = false; this.cdr.detectChanges(); }
  }

  abrirCrear(): void {
    this.editando = null;
    this.form = this.formVacio();
    this.modal = 'form';
    this.cdr.detectChanges();
  }

  abrirEditar(item: InventarioDto): void {
    this.editando = item;
    this.form = { nombre: item.nombre, categoria: item.categoria, stock: item.stock,
      stockMinimo: item.stockMinimo, unidad: item.unidad, costoUnitario: item.costoUnitario, productoId: null, sucursalId: item.sucursalId ?? null };
    this.modal = 'form';
    this.cdr.detectChanges();
  }

  abrirAjuste(item: InventarioDto): void {
    this.ajusteItem = item;
    this.ajusteCantidad = 0;
    this.ajusteMotivo = '';
    this.modal = 'ajuste';
    this.cdr.detectChanges();
  }

  abrirCategorias(): void {
    this.modal = 'categorias';
    this.cdr.detectChanges();
  }

  async abrirKardex(item: InventarioDto): Promise<void> {
    this.kardexItem = item;
    this.kardexPagina = 1;
    this.kardexMovimientos = [];
    this.modal = 'kardex';
    await this.cargarKardex();
  }

  async cargarKardex(): Promise<void> {
    if (!this.kardexItem) return;
    this.kardexLoading = true;
    this.cdr.detectChanges();
    try {
      const res = await this.service.getMovimientos(this.kardexItem.id, this.kardexPagina);
      this.kardexMovimientos = res.movimientos;
      this.kardexTotal = res.total;
    } catch { this.error = 'Error cargando kardex'; }
    finally { this.kardexLoading = false; this.cdr.detectChanges(); }
  }

  // ── Detalle Orden (venta) ──
  async verOrden(referenciaId: number): Promise<void> {
    this.ordenLoading = true;
    this.ordenModal = null;
    try {
      this.ordenModal = await this.ordenService.getById(referenciaId);
    } catch {
      this.error = 'Error cargando detalle de orden';
    } finally {
      this.ordenLoading = false;
      this.cdr.detectChanges();
    }
  }

  cerrarOrdenModal(): void {
    this.ordenModal = null;
    this.ordenLoading = false;
    this.cdr.detectChanges();
  }

  // ── Detalle Orden de Compra ──
  async verOrdenCompra(referenciaId: number): Promise<void> {
    this.ordenCompraLoading = true;
    this.ordenCompraModal = null;
    try {
      this.ordenCompraModal = await this.ordenCompraService.getById(referenciaId);
    } catch {
      this.error = 'Error cargando detalle de orden de compra';
    } finally {
      this.ordenCompraLoading = false;
      this.cdr.detectChanges();
    }
  }

  cerrarOrdenCompraModal(): void {
    this.ordenCompraModal = null;
    this.ordenCompraLoading = false;
    this.cdr.detectChanges();
  }

  // ── Detalle Traslado ──
  async verTraslado(referenciaId: number): Promise<void> {
    this.trasladoLoading = true;
    this.trasladoModal = null;
    try {
      this.trasladoModal = await firstValueFrom(
        this.http.get<KardexTrasladoDto>(`${this.API}/traslados/${referenciaId}`)
      );
    } catch {
      this.error = 'Error cargando detalle del traslado';
    } finally {
      this.trasladoLoading = false;
      this.cdr.detectChanges();
    }
  }

  cerrarTrasladoModal(): void {
    this.trasladoModal = null;
    this.trasladoLoading = false;
    this.cdr.detectChanges();
  }

  // ── Detalle Pedido Online ──
  async verPedidoOnline(referenciaId: number): Promise<void> {
    this.pedidoOnlineLoading = true;
    this.pedidoOnlineModal = null;
    try {
      this.pedidoOnlineModal = await firstValueFrom(
        this.http.get<KardexPedidoOnlineDto>(`${this.API}/tienda/admin/pedidos/${referenciaId}`)
      );
    } catch {
      this.error = 'Error cargando detalle del pedido online';
    } finally {
      this.pedidoOnlineLoading = false;
      this.cdr.detectChanges();
    }
  }

  cerrarPedidoOnlineModal(): void {
    this.pedidoOnlineModal = null;
    this.pedidoOnlineLoading = false;
    this.cdr.detectChanges();
  }

  onProductoChange(productoId: number | null): void {
    const p = this.productos.find(x => x.id === productoId);
    if (!p) return;
    this.form.nombre = p.nombre;
    this.form.categoria = p.categoria;
    this.form.unidad = p.unidadMedida || 'unidad';
    this.form.costoUnitario = p.costo || 0;
  }

  cerrarModal(): void {
    this.modal = 'none';
    this.editando = null;
    this.ajusteItem = null;
    this.kardexItem = null;
    this.error = '';
    this.cdr.detectChanges();
  }

  async guardar(): Promise<void> {
    if (!this.form.nombre.trim() || !this.form.categoria) return;
    try {
      const sucursalId = this.editando
        ? this.form.sucursalId
        : this.sucursalService.sucursalActiva()?.id ?? this.form.sucursalId ?? null;
      const data = this.puedeVerFinanzas ? { ...this.form, sucursalId } : { ...this.form, costoUnitario: 0, sucursalId };
      if (this.editando) {
        const u = await this.service.update(this.editando.id, data);
        const i = this.items.findIndex(x => x.id === this.editando!.id);
        if (i >= 0) this.items[i] = u;
      } else {
        await this.service.create(data);
        await this.cargar();
      }
      this.cerrarModal(); this.cdr.detectChanges();
    } catch { this.error = 'Error guardando item'; this.cdr.detectChanges(); }
  }

  async ajustarStock(): Promise<void> {
    if (!this.ajusteItem || this.ajusteCantidad === 0) return;
    try {
      const u = await this.service.ajustarStock(this.ajusteItem.id, {
        cantidad: this.ajusteCantidad, motivo: this.ajusteMotivo
      });
      const i = this.items.findIndex(x => x.id === this.ajusteItem!.id);
      if (i >= 0) this.items[i] = u;
      this.cerrarModal(); this.cdr.detectChanges();
    } catch { this.error = 'Error ajustando stock'; this.cdr.detectChanges(); }
  }

  async agregarCategoria(): Promise<void> {
    if (!this.nuevaCategoria.trim()) return;
    try {
      this.categorias.push(await this.service.createCategoria(this.nuevaCategoria.trim()));
      this.nuevaCategoria = ''; this.cdr.detectChanges();
    } catch { this.error = 'Error creando categoría'; }
  }

  async eliminarCategoria(cat: CategoriaInventarioDto): Promise<void> {
    if (!confirm(`¿Eliminar categoría "${cat.nombre}"?`)) return;
    try {
      await this.service.deleteCategoria(cat.id);
      this.categorias = this.categorias.filter(c => c.id !== cat.id);
      this.cdr.detectChanges();
    } catch { this.error = 'Error eliminando categoría'; }
  }

  async eliminar(item: InventarioDto): Promise<void> {
    if (!confirm(`¿Eliminar "${item.nombre}"?`)) return;
    try {
      await this.service.delete(item.id);
      this.items = this.items.filter(i => i.id !== item.id);
      this.cdr.detectChanges();
    } catch { this.error = 'Error eliminando item'; }
  }

  stockClass(item: InventarioDto): string {
    if (item.agotado) return 'agotado';
    if (item.bajoMinimo) return 'bajo';
    return 'ok';
  }

  tipoIcon(tipo: string): string {
    if (tipo === 'entrada') return 'arrow_downward';
    if (tipo === 'salida') return 'arrow_upward';
    return 'swap_vert';
  }

  tipoClass(tipo: string): string {
    if (tipo === 'entrada') return 'green';
    if (tipo === 'salida') return 'red';
    return 'amber';
  }

  motivoLabel(motivo: string): string {
    const map: Record<string, string> = {
      venta:               'Venta',
      venta_online:        'Venta online',
      compra:              'Compra',
      ajuste_manual:       'Ajuste manual',
      apertura:            'Stock inicial',
      traslado_sucursal:   'Traslado',
      traslado:            'Traslado',
      anulacion_venta:     'Anulación venta',
      cancelacion_pedido:  'Cancelación pedido',
    };
    return map[motivo] ?? motivo;
  }

  estadoPedidoLabel(e: string): string {
    const m: Record<string, string> = {
      pendiente: 'Pendiente', confirmado: 'Confirmado',
      en_preparacion: 'En preparación', listo: 'Listo',
      entregado: 'Entregado', cancelado: 'Cancelado'
    };
    return m[e] ?? e;
  }

  estadoPedidoClass(e: string): string {
    if (e === 'entregado') return 'green';
    if (e === 'cancelado') return 'red';
    if (e === 'pendiente') return 'amber';
    return 'blue';
  }

  estadoTrasladoClass(e: string): string {
    if (e === 'recibido') return 'green';
    if (e === 'cancelado') return 'red';
    if (e === 'enviado') return 'blue';
    return 'amber';
  }

  private async cargarSucursales(): Promise<SucursalConfigDto[]> {
    try {
      return await firstValueFrom(this.http.get<SucursalConfigDto[]>(`${this.API}/configuracion/sucursales`));
    } catch {
      return [];
    }
  }

  formatFecha(fecha: string): string {
    return new Date(fecha).toLocaleString('es', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }
}
