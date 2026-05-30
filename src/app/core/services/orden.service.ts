import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface OrdenDetalleDto {
  id: number;
  productoId: number;
  nombre: string;
  precio: number;
  costo: number;
  cantidad: number;
  subtotal: number;
}

export interface OrdenDto {
  id: number;
  numeroOrden: number;
  estado: string;
  total: number;
  metodoPago?: string;
  fecha: string;
  horaApertura: string;
  horaCierre?: string;
  detalles: OrdenDetalleDto[];
}

@Injectable({ providedIn: 'root' })
export class OrdenService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getAbiertas(): Promise<OrdenDto[]> {
    return firstValueFrom(
      this.http.get<OrdenDto[]>(`${this.API}/ordenes/abiertas`)
    );
  }

  async getById(ordenId: number): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.get<OrdenDto>(`${this.API}/ordenes/${ordenId}`)
    );
  }

  async getTurnoActual(): Promise<OrdenDto[]> {
    return firstValueFrom(
      this.http.get<OrdenDto[]>(`${this.API}/ordenes/turno-actual`)
    );
  }

  async nueva(): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.post<OrdenDto>(`${this.API}/ordenes`, {})
    );
  }

  async agregarItem(ordenId: number, productoId: number, cantidad = 1): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.post<OrdenDto>(`${this.API}/ordenes/${ordenId}/items`, { productoId, cantidad })
    );
  }

  async quitarItem(ordenId: number, detalleId: number): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.delete<OrdenDto>(`${this.API}/ordenes/${ordenId}/items/${detalleId}`)
    );
  }

  async cobrar(ordenId: number, metodoPago: string, efectivoRecibido = 0): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.post<OrdenDto>(`${this.API}/ordenes/${ordenId}/cobrar`, { metodoPago, efectivoRecibido })
    );
  }

  async cancelar(ordenId: number): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(`${this.API}/ordenes/${ordenId}`)
    );
  }

  async anular(ordenId: number, motivo?: string): Promise<OrdenDto> {
    return firstValueFrom(
      this.http.post<OrdenDto>(`${this.API}/ordenes/${ordenId}/anular`, { motivo })
    );
  }
}
