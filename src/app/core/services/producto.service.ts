import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProductoDto {
  id: number;
  sku?: string;
  nombre: string;
  categoria: string;
  marca?: string;
  unidadMedida: string;
  peso?: number;
  volumen?: number;
  precio: number;
  costo: number;
  margen: number;
  disponible: boolean;
  controlLote: boolean;
  controlSerie: boolean;
  inventarioId?: number | null;
  stockDisponible?: number | null;
  sucursalId?: string | null;
  sucursalNombre?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
  imagenUrl?: string | null;
  descripcion?: string | null;
}

export interface CreateProductoRequest {
  nombre: string;
  categoria: string;
  precio: number;
  costo: number;
  sku?: string;
  marca?: string;
  unidadMedida?: string;
  peso?: number;
  volumen?: number;
  controlLote?: boolean;
  controlSerie?: boolean;
  imagenUrl?: string | null;
  descripcion?: string | null;
}

export interface UpdateProductoRequest {
  nombre?: string;
  categoria?: string;
  precio?: number;
  costo?: number;
  disponible?: boolean;
  sku?: string;
  marca?: string;
  unidadMedida?: string;
  peso?: number;
  volumen?: number;
  controlLote?: boolean;
  controlSerie?: boolean;
  imagenUrl?: string | null;
  descripcion?: string | null;
}

export interface CategoriaProductoDto { id: number; nombre: string; orden: number; createdAt?: string; updatedAt?: string | null; }

export interface PagedResult<T> { total: number; pagina: number; porPagina: number; items: T[]; }

@Injectable({ providedIn: 'root' })
export class ProductoService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getAll(
    soloDisponible = false,
    pagina = 1,
    porPagina = 50,
    buscar = ''
  ): Promise<PagedResult<ProductoDto>> {
    const params: Record<string, string> = {
      pagina: pagina.toString(),
      porPagina: porPagina.toString()
    };
    if (soloDisponible) params['soloDisponible'] = 'true';
    if (buscar) params['buscar'] = buscar;
    return firstValueFrom(
      this.http.get<PagedResult<ProductoDto>>(`${this.API}/productos`, { params })
    );
  }

  async getCategorias(): Promise<CategoriaProductoDto[]> {
    return firstValueFrom(this.http.get<CategoriaProductoDto[]>(`${this.API}/categorias`));
  }

  async getById(id: number): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.get<ProductoDto>(`${this.API}/productos/${id}`)
    );
  }

  async create(data: CreateProductoRequest): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.post<ProductoDto>(`${this.API}/productos`, data)
    );
  }

  async update(id: number, data: UpdateProductoRequest): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.patch<ProductoDto>(`${this.API}/productos/${id}`, data)
    );
  }

  async vincularInventario(id: number, inventarioId: number | null): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.patch<ProductoDto>(`${this.API}/productos/${id}/inventario`, { inventarioId })
    );
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/productos/${id}`));
  }
}
