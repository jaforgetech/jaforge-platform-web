import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface OrdenCompraDetalleDto {
  id: number;
  inventarioId?: number;
  nombre: string;
  cantidad: number;
  costoUnitario: number;
  subtotal: number;
}

export interface OrdenCompraDto {
  id: number;
  numero: string;
  proveedor?: string;
  estado: string;
  total: number;
  fecha: string;
  fechaEntrega?: string;
  notas?: string;
  sucursalId?: string | null;
  sucursalNombre?: string | null;
  detalles: OrdenCompraDetalleDto[];
  createdAt?: string;
  updatedAt?: string | null;
}

export interface CreateOrdenCompraRequest {
  proveedor?: string;
  fechaEntrega?: string;
  notas?: string;
  sucursalId?: string | null;
  detalles: {
    inventarioId?: number;
    nombre: string;
    cantidad: number;
    costoUnitario: number;
  }[];
}

@Injectable({ providedIn: 'root' })
export class OrdenCompraService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

async getAll(estado?: string, sucursalId?: string): Promise<OrdenCompraDto[]> {
  let params = new HttpParams();
  if (estado) params = params.set('estado', estado);
  if (sucursalId) params = params.set('sucursalId', sucursalId);
  return firstValueFrom(this.http.get<OrdenCompraDto[]>(`${this.API}/ordenes-compra`, { params }));
}

  async getById(id: number): Promise<OrdenCompraDto> {
    return firstValueFrom(
      this.http.get<OrdenCompraDto>(`${this.API}/ordenes-compra/${id}`)
    );
  }

  async create(request: CreateOrdenCompraRequest): Promise<OrdenCompraDto> {
    return firstValueFrom(
      this.http.post<OrdenCompraDto>(`${this.API}/ordenes-compra`, request)
    );
  }

  async confirmar(id: number): Promise<OrdenCompraDto> {
    return firstValueFrom(
      this.http.post<OrdenCompraDto>(`${this.API}/ordenes-compra/${id}/confirmar`, {})
    );
  }

  async recibir(id: number, notas?: string): Promise<OrdenCompraDto> {
    return firstValueFrom(
      this.http.post<OrdenCompraDto>(`${this.API}/ordenes-compra/${id}/recibir`, { notas })
    );
  }

  async cancelar(id: number): Promise<OrdenCompraDto> {
    return firstValueFrom(
      this.http.post<OrdenCompraDto>(`${this.API}/ordenes-compra/${id}/cancelar`, {})
    );
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/ordenes-compra/${id}`));
  }
}
