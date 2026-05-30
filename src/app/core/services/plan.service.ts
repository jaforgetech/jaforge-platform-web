import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PlanDto {
  id: number;
  nombre: string;
  precio: number;
  maxCajas: number;
  maxCajeros: number;
  maxProductos: number;
  maxSucursales: number;
  felHabilitado: boolean;
  excelHabilitado: boolean;
  sucursalesHabilitadas: boolean;
}

export interface LimitesDto {
  plan: string;
  precio: number;
  maxCajas: number; usadoCajas: number;
  maxCajeros: number; usadoCajeros: number;
  maxProductos: number; usadoProductos: number;
  maxSucursales: number; usadoSucursales: number;
  felHabilitado: boolean;
  excelHabilitado: boolean;
  sucursalesHabilitadas: boolean;
  cajasLimitAlcanzado: boolean;
  cajerosLimitAlcanzado: boolean;
  productosLimitAlcanzado: boolean;
  sucursalesLimitAlcanzado: boolean;
}

@Injectable({ providedIn: 'root' })
export class PlanService {
  private readonly API = environment.apiUrl;
  private http = inject(HttpClient);

  limites = signal<LimitesDto | null>(null);

  async getPlanes(): Promise<PlanDto[]> {
    return firstValueFrom(this.http.get<PlanDto[]>(`${this.API}/planes`));
  }

  async getLimites(): Promise<LimitesDto> {
    const data = await firstValueFrom(this.http.get<LimitesDto>(`${this.API}/planes/limites`));
    this.limites.set(data);
    return data;
  }

  getNombrePlan(nombre: string): string {
    const map: Record<string, string> = {
      basico: 'Básico',
      estandar: 'Estándar',
      pro: 'Pro',
      enterprise: 'Enterprise'
    };
    return map[nombre] ?? nombre;
  }

  getPlanColor(nombre: string): string {
    const map: Record<string, string> = {
      basico: '#6b7280',
      estandar: '#2563eb',
      pro: '#7c3aed',
      enterprise: '#d97706'
    };
    return map[nombre] ?? '#6b7280';
  }

  getPlanEmoji(nombre: string): string {
    const map: Record<string, string> = {
      basico: '🌱',
      estandar: '⭐',
      pro: '🚀',
      enterprise: '🏆'
    };
    return map[nombre] ?? '📦';
  }
}
