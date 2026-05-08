import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { InventarioService, InventarioDto, CreateInventarioRequest, CategoriaInventarioDto } from '../../core/services/inventario.service';

type Modal = 'none' | 'form' | 'ajuste' | 'categorias';

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatProgressSpinnerModule, MatChipsModule
  ],
  templateUrl: './inventario.component.html',
  styleUrls: ['./inventario.component.scss']
})
export class InventarioComponent implements OnInit {
  private service = inject(InventarioService);
  private cdr = inject(ChangeDetectorRef);

  Math = Math;
  loading = true;
  items: InventarioDto[] = [];
  categorias: CategoriaInventarioDto[] = [];
  busqueda = '';
  filtroEstado = 'todos';
  filtroCategoria = 'todas';
  error = '';

  modal: Modal = 'none';
  editando: InventarioDto | null = null;
  form: CreateInventarioRequest = this.formVacio();

  ajusteCantidad = 0;
  ajusteMotivo = '';
  ajusteItem: InventarioDto | null = null;

  nuevaCategoria = '';

  get itemsFiltrados(): InventarioDto[] {
    return this.items.filter(i => {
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
  }

  get totalItems(): number { return this.items.length; }
  get totalBajoMinimo(): number { return this.items.filter(i => i.bajoMinimo && !i.agotado).length; }
  get totalAgotados(): number { return this.items.filter(i => i.agotado).length; }

  private formVacio(): CreateInventarioRequest {
    return { nombre: '', categoria: '', stock: 0, stockMinimo: 5, unidad: 'unidades', costoUnitario: 0 };
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.loading = true;
    try {
      const [items, cats] = await Promise.all([
        this.service.getAll(),
        this.service.getCategorias()
      ]);
      this.items = items;
      this.categorias = cats;
    } catch {
      this.error = 'Error cargando inventario';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  abrirCrear(): void {
    this.editando = null;
    this.form = this.formVacio();
    this.modal = 'form';
    this.cdr.detectChanges();
  }

  abrirEditar(item: InventarioDto): void {
    this.editando = item;
    this.form = {
      nombre: item.nombre,
      categoria: item.categoria,
      stock: item.stock,
      stockMinimo: item.stockMinimo,
      unidad: item.unidad,
      costoUnitario: item.costoUnitario
    };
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
    this.nuevaCategoria = '';
    this.modal = 'categorias';
    this.cdr.detectChanges();
  }

  cerrarModal(): void {
    this.modal = 'none';
    this.editando = null;
    this.ajusteItem = null;
    this.error = '';
    this.cdr.detectChanges();
  }

  async guardar(): Promise<void> {
    if (!this.form.nombre.trim() || !this.form.categoria) return;
    try {
      if (this.editando) {
        const updated = await this.service.update(this.editando.id, this.form);
        const idx = this.items.findIndex(i => i.id === this.editando!.id);
        if (idx >= 0) this.items[idx] = updated;
      } else {
        const created = await this.service.create(this.form);
        this.items.push(created);
      }
      this.cerrarModal();
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error guardando item';
      this.cdr.detectChanges();
    }
  }

  async ajustarStock(): Promise<void> {
    if (!this.ajusteItem || this.ajusteCantidad === 0) return;
    try {
      const updated = await this.service.ajustarStock(this.ajusteItem.id, {
        cantidad: this.ajusteCantidad,
        motivo: this.ajusteMotivo
      });
      const idx = this.items.findIndex(i => i.id === this.ajusteItem!.id);
      if (idx >= 0) this.items[idx] = updated;
      this.cerrarModal();
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error ajustando stock';
      this.cdr.detectChanges();
    }
  }

  async agregarCategoria(): Promise<void> {
    if (!this.nuevaCategoria.trim()) return;
    try {
      const cat = await this.service.createCategoria(this.nuevaCategoria.trim());
      this.categorias.push(cat);
      this.nuevaCategoria = '';
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error creando categoría';
      this.cdr.detectChanges();
    }
  }

  async eliminarCategoria(cat: CategoriaInventarioDto): Promise<void> {
    if (!confirm(`¿Eliminar categoría "${cat.nombre}"?`)) return;
    try {
      await this.service.deleteCategoria(cat.id);
      this.categorias = this.categorias.filter(c => c.id !== cat.id);
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error eliminando categoría';
      this.cdr.detectChanges();
    }
  }

  async eliminar(item: InventarioDto): Promise<void> {
    if (!confirm(`¿Eliminar "${item.nombre}"?`)) return;
    try {
      await this.service.delete(item.id);
      this.items = this.items.filter(i => i.id !== item.id);
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error eliminando item';
      this.cdr.detectChanges();
    }
  }

  stockClass(item: InventarioDto): string {
    if (item.agotado) return 'agotado';
    if (item.bajoMinimo) return 'bajo';
    return 'ok';
  }
}