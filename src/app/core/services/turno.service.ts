import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TurnoDto {
  id: number;
  cajero: string;
  nombreCaja: string;
  fecha: string;
  horaApertura: string;
  horaCierre?: string;
  efectivoInicial: number;
  efectivoContado?: number;
  ventasEfectivo: number;
  ventasTarjeta: number;
  diferencia: number;
  estado: string;
}

export interface AbrirTurnoRequest {
  cajero: string;
  nombreCaja: string;
  efectivoInicial: number;
}

export interface CerrarTurnoRequest {
  efectivoContado: number;
  observaciones?: string;
}

@Injectable({ providedIn: 'root' })
export class TurnoService {
  private readonly API = environment.apiUrl;

  constructor(private http: HttpClient) {}

  async getActivo(): Promise<TurnoDto | null> {
    try {
      return await firstValueFrom(
        this.http.get<TurnoDto>(`${this.API}/turnos/activo`)
      );
    } catch {
      return null;
    }
  }

  async abrir(request: AbrirTurnoRequest): Promise<TurnoDto> {
    return firstValueFrom(
      this.http.post<TurnoDto>(`${this.API}/turnos/abrir`, request)
    );
  }

  async cerrar(turnoId: number, request: CerrarTurnoRequest): Promise<TurnoDto> {
    return firstValueFrom(
      this.http.post<TurnoDto>(`${this.API}/turnos/${turnoId}/cerrar`, request)
    );
  }
}