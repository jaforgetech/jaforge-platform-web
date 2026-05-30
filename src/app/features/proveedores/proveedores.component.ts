import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ProveedorService, ProveedorDto, CreateProveedorRequest } from '../../core/services/proveedor.service';
import { TableState } from '../../shared/table/table-state';

@Component({
  selector: 'app-proveedores',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatProgressSpinnerModule],
  templateUrl: './proveedores.component.html',
  styleUrls: ['./proveedores.component.scss']
})
export class ProveedoresComponent implements OnInit {
  private service = inject(ProveedorService);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  proveedores: ProveedorDto[] = [];
  busqueda = '';
  modal = false;
  editando: ProveedorDto | null = null;
  error = '';
  pagina = 1;
  total = 0;
  readonly porPagina = 50;
  proveedorTable = new TableState<ProveedorDto>([
    { key: 'nombre', label: 'Nombre' },
    { key: 'contacto', label: 'Contacto', value: p => p.contacto ?? '' },
    { key: 'telefono', label: 'Telefono', value: p => p.telefono ?? '' },
    { key: 'email', label: 'Email', value: p => p.email ?? '' },
    { key: 'direccion', label: 'Direccion', value: p => p.direccion ?? '' },
    { key: 'createdAt', label: 'Creado' },
    { key: 'updatedAt', label: 'Modificado', value: p => p.updatedAt ?? '' },
    { key: 'acciones', label: 'Acciones', sortable: false }
  ]);

  form: CreateProveedorRequest = this.formVacio();

  get filtrados(): ProveedorDto[] {
    if (!this.busqueda) return this.proveedorTable.sortRows(this.proveedores);
    const q = this.busqueda.toLowerCase();
    const filtrados = this.proveedores.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      (p.contacto ?? '').toLowerCase().includes(q) ||
      (p.email ?? '').toLowerCase().includes(q)
    );
    return this.proveedorTable.sortRows(filtrados);
  }

  get totalPaginas(): number { return Math.max(1, Math.ceil(this.total / this.porPagina)); }

  irPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas || n === this.pagina) return;
    this.pagina = n;
    this.cargar();
  }

  private formVacio(): CreateProveedorRequest {
    return { nombre: '', contacto: '', telefono: '', email: '', direccion: '', notas: '' };
  }

  async ngOnInit() { await this.cargar(); }

  async cargar() {
    this.loading = true;
    try {
      const result = await this.service.getAll(this.pagina, this.porPagina);
      this.proveedores = result.items;
      this.total = result.total;
    } catch { this.error = 'Error cargando proveedores'; }
    finally { this.loading = false; this.cdr.detectChanges(); }
  }

  abrirCrear() {
    this.editando = null;
    this.form = this.formVacio();
    this.modal = true;
    this.cdr.detectChanges();
  }

  abrirEditar(p: ProveedorDto) {
    this.editando = p;
    this.form = { nombre: p.nombre, contacto: p.contacto, telefono: p.telefono,
      email: p.email, direccion: p.direccion, notas: p.notas };
    this.modal = true;
    this.cdr.detectChanges();
  }

  cerrar() { this.modal = false; this.editando = null; this.error = ''; this.cdr.detectChanges(); }

  async guardar() {
    if (!this.form.nombre.trim()) return;
    try {
      if (this.editando) {
        const u = await this.service.update(this.editando.id, this.form);
        const i = this.proveedores.findIndex(p => p.id === this.editando!.id);
        if (i >= 0) this.proveedores[i] = u;
      } else {
        this.proveedores.push(await this.service.create(this.form));
      }
      this.cerrar();
      this.cdr.detectChanges();
    } catch { this.error = 'Error guardando proveedor'; this.cdr.detectChanges(); }
  }

  async eliminar(p: ProveedorDto) {
    if (!confirm(`¿Eliminar "${p.nombre}"?`)) return;
    try {
      await this.service.delete(p.id);
      this.proveedores = this.proveedores.filter(x => x.id !== p.id);
      this.cdr.detectChanges();
    } catch { this.error = 'Error eliminando proveedor'; }
  }
}
