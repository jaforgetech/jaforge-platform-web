import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface InventarioDto {
  id: number;
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;
  unidad: string;
  costoUnitario: number;
  bajoMinimo: boolean;
  agotado: boolean;
}

export interface CreateInventarioRequest {
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;
  unidad: string;
  costoUnitario: number;
}

export interface AjustarStockRequest {
  cantidad: number;
  motivo: string;
}

export interface CategoriaInventarioDto {
  id: number;
  nombre: string;
  orden: number;
}

@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getAll(): Promise<InventarioDto[]> {
    return firstValueFrom(
      this.http.get<InventarioDto[]>(`${this.API}/inventario`)
    );
  }

  async getBajoMinimo(): Promise<InventarioDto[]> {
    return firstValueFrom(
      this.http.get<InventarioDto[]>(`${this.API}/inventario/bajo-minimo`)
    );
  }

  async create(request: CreateInventarioRequest): Promise<InventarioDto> {
    return firstValueFrom(
      this.http.post<InventarioDto>(`${this.API}/inventario`, request)
    );
  }

  async update(id: number, request: CreateInventarioRequest): Promise<InventarioDto> {
    return firstValueFrom(
      this.http.put<InventarioDto>(`${this.API}/inventario/${id}`, request)
    );
  }

  async ajustarStock(id: number, request: AjustarStockRequest): Promise<InventarioDto> {
    return firstValueFrom(
      this.http.patch<InventarioDto>(`${this.API}/inventario/${id}/ajustar`, request)
    );
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/inventario/${id}`));
  }

  // ── Categorías ──
  async getCategorias(): Promise<CategoriaInventarioDto[]> {
    return firstValueFrom(
      this.http.get<CategoriaInventarioDto[]>(`${this.API}/inventario/categorias`)
    );
  }

  async createCategoria(nombre: string): Promise<CategoriaInventarioDto> {
    return firstValueFrom(
      this.http.post<CategoriaInventarioDto>(`${this.API}/inventario/categorias`, JSON.stringify(nombre), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  }

  async deleteCategoria(id: number): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(`${this.API}/inventario/categorias/${id}`)
    );
  }
}