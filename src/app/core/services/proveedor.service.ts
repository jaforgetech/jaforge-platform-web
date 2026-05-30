import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProveedorDto {
  id: number;
  nombre: string;
  contacto?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  notas?: string;
  activo: boolean;
  createdAt?: string;
  updatedAt?: string | null;
}

export interface CreateProveedorRequest {
  nombre: string;
  contacto?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  notas?: string;
}

export interface PagedProveedorResult {
  total: number;
  pagina: number;
  porPagina: number;
  items: ProveedorDto[];
}

@Injectable({ providedIn: 'root' })
export class ProveedorService {
  private readonly API = environment.apiUrl;
  constructor(private http: HttpClient) {}

  async getAll(pagina = 1, porPagina = 50): Promise<PagedProveedorResult> {
    return firstValueFrom(
      this.http.get<PagedProveedorResult>(`${this.API}/proveedores`, {
        params: { pagina: pagina.toString(), porPagina: porPagina.toString() }
      })
    );
  }

  async create(r: CreateProveedorRequest): Promise<ProveedorDto> {
    return firstValueFrom(this.http.post<ProveedorDto>(`${this.API}/proveedores`, r));
  }

  async update(id: number, r: CreateProveedorRequest): Promise<ProveedorDto> {
    return firstValueFrom(this.http.put<ProveedorDto>(`${this.API}/proveedores/${id}`, r));
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/proveedores/${id}`));
  }
}
