import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { environment } from '../../../environments/environment';

export interface RepartidorDto {
  id: number;
  nombre: string;
  telefono?: string | null;
  activo: boolean;
  notas?: string | null;
  pedidosActivos: number;
}

interface FormRepartidor {
  id: number | null;
  nombre: string;
  telefono: string;
  notas: string;
  activo: boolean;
}

function formVacio(): FormRepartidor {
  return { id: null, nombre: '', telefono: '', notas: '', activo: true };
}

@Component({
  selector: 'app-repartidores',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    MatIconModule, MatButtonModule,
    MatFormFieldModule, MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './repartidores.component.html',
  styleUrls: ['./repartidores.component.scss']
})
export class RepartidoresComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private readonly API = environment.apiUrl;

  loading = false;
  guardando = false;
  error = '';
  success = '';

  repartidores: RepartidorDto[] = [];

  // Modal
  modalAbierto = false;
  form: FormRepartidor = formVacio();

  async ngOnInit() { await this.cargar(); }

  async cargar() {
    this.loading = true;
    this.error = '';
    try {
      const res = await firstValueFrom(
        this.http.get<RepartidorDto[]>(`${this.API}/repartidores`)
      );
      this.repartidores = res;
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error cargando repartidores';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  abrirNuevo() {
    this.form = formVacio();
    this.modalAbierto = true;
    this.cdr.detectChanges();
  }

  abrirEditar(r: RepartidorDto) {
    this.form = {
      id:       r.id,
      nombre:   r.nombre,
      telefono: r.telefono ?? '',
      notas:    r.notas ?? '',
      activo:   r.activo,
    };
    this.modalAbierto = true;
    this.cdr.detectChanges();
  }

  cerrarModal() {
    this.modalAbierto = false;
    this.cdr.detectChanges();
  }

  async guardar() {
    if (!this.form.nombre.trim()) {
      this.error = 'El nombre es requerido.';
      return;
    }

    this.guardando = true;
    this.error = '';
    try {
      const body = {
        nombre:   this.form.nombre.trim(),
        telefono: this.form.telefono.trim() || null,
        notas:    this.form.notas.trim() || null,
        activo:   this.form.activo,
      };

      if (this.form.id) {
        // Editar
        const res = await firstValueFrom(
          this.http.put<RepartidorDto>(`${this.API}/repartidores/${this.form.id}`, body)
        );
        this.repartidores = this.repartidores.map(r => r.id === res.id ? res : r);
        this.success = `Repartidor "${res.nombre}" actualizado`;
      } else {
        // Nuevo
        const res = await firstValueFrom(
          this.http.post<RepartidorDto>(`${this.API}/repartidores`, body)
        );
        this.repartidores = [...this.repartidores, res];
        this.success = `Repartidor "${res.nombre}" agregado`;
      }

      this.cerrarModal();
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error guardando repartidor';
    } finally {
      this.guardando = false;
      this.cdr.detectChanges();
    }
  }

  async toggleActivo(r: RepartidorDto) {
    try {
      const body = {
        nombre:   r.nombre,
        telefono: r.telefono ?? null,
        notas:    r.notas ?? null,
        activo:   !r.activo,
      };
      const res = await firstValueFrom(
        this.http.put<RepartidorDto>(`${this.API}/repartidores/${r.id}`, body)
      );
      this.repartidores = this.repartidores.map(x => x.id === res.id ? res : x);
      this.success = `${res.nombre} ${res.activo ? 'activado' : 'desactivado'}`;
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 2500);
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error actualizando estado';
    } finally {
      this.cdr.detectChanges();
    }
  }

  async eliminar(r: RepartidorDto) {
    if (!confirm(`¿Eliminar a ${r.nombre}? ${r.pedidosActivos > 0 ? 'Tiene entregas activas — solo se desactivará.' : 'Esta acción no se puede deshacer.'}`)) return;
    try {
      const res = await firstValueFrom(
        this.http.delete<{ message: string }>(`${this.API}/repartidores/${r.id}`)
      );
      this.success = res.message;
      await this.cargar();
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error eliminando repartidor';
      this.cdr.detectChanges();
    }
  }

  get esEdicion(): boolean { return !!this.form.id; }
}
