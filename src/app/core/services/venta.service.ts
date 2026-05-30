import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface VentaDto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  costo: number;
  metodoPago: string;
  fecha: string;
  hora: string;
}

export interface VentasResumenDto {
  totalVentas: number;
  totalCosto: number;
  utilidad: number;
  numVentas: number;
  margenPromedio: number;
  porCategoria: Record<string, number>;
  porMetodoPago: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class VentaService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getResumen(desde?: string, hasta?: string, sucursalId?: string): Promise<VentasResumenDto> {
    let params = new HttpParams();
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);
    if (sucursalId) params = params.set('sucursalId', sucursalId);
    return firstValueFrom(
      this.http.get<VentasResumenDto>(`${this.API}/ventas/resumen`, { params })
    );
  }

  async getUltimas(desde?: string, hasta?: string, sucursalId?: string): Promise<VentaDto[]> {
    let params = new HttpParams();
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);
    if (sucursalId) params = params.set('sucursalId', sucursalId);
    return firstValueFrom(
      this.http.get<VentaDto[]>(`${this.API}/ventas`, { params })
    );
  }
}
