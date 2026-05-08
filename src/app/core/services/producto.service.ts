import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProductoDto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  costo: number;
  margenPorcentual: number;
  disponible: boolean;
}

@Injectable({ providedIn: 'root' })
export class ProductoService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getAll(soloDisponible = false): Promise<ProductoDto[]> {
    return firstValueFrom(
      this.http.get<ProductoDto[]>(`${this.API}/productos`, {
        params: soloDisponible ? { soloDisponible: 'true' } : {}
      })
    );
  }

  async getById(id: number): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.get<ProductoDto>(`${this.API}/productos/${id}`)
    );
  }

  async create(data: Partial<ProductoDto>): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.post<ProductoDto>(`${this.API}/productos`, data)
    );
  }

  async update(id: number, data: Partial<ProductoDto>): Promise<ProductoDto> {
    return firstValueFrom(
      this.http.put<ProductoDto>(`${this.API}/productos/${id}`, data)
    );
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(`${this.API}/productos/${id}`)
    );
  }
}