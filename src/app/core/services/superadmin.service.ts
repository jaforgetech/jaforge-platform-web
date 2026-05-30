import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

export interface TenantResumenDto {
  id: string; nombre: string; codigoCorto: string; tipoNegocio: string;
  estado: string; activo: boolean; fechaProximoPago?: string;
  montoPlan: number; diasParaVencer: number; fechaRegistro: string;
  totalProductos: number; totalVentas: number; totalCajeros: number; totalOrdenes: number;
  planNombre?: string | null; planId?: number | null;
}

export interface TenantPagoDto {
  id: number; fecha: string; monto: number; metodo: string;
  referencia?: string; periodo?: string; notas?: string; registradoPor?: string; creadoEn: string;
}

export interface TenantDetalleDto extends TenantResumenDto {
  monedaSimbolo: string;
  pagos: TenantPagoDto[];
}

export interface UsuarioEmpresaDto {
  id: string; nombre: string; email: string; rol: string; activo: boolean;
}

export interface UsuarioEmpresaRequest {
  nombre?: string; email?: string; password?: string; rol?: string; activo?: boolean;
}

export interface CajeroEmpresaDto {
  id: string; nombre: string; activo: boolean;
}

@Injectable({ providedIn: 'root' })
export class SuperAdminService {
  private readonly API = environment.apiUrl;
  private readonly TOKEN_KEY = 'vendeapp_superadmin_token';

  constructor(private http: HttpClient, private router: Router) {}

  async login(email: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ token: string; nombre: string; email: string }>(
        `${this.API}/superadmin/login`, { email, password }
      )
    );
    localStorage.setItem(this.TOKEN_KEY, res.token);
    localStorage.setItem('vendeapp_superadmin_user', JSON.stringify(res));
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem('vendeapp_superadmin_user');
    this.router.navigate(['/superadmin/login']);
  }

  getToken(): string | null { return localStorage.getItem(this.TOKEN_KEY); }
  isAuthenticated(): boolean { return !!this.getToken(); }

  getNombre(): string {
    try {
      const u = localStorage.getItem('vendeapp_superadmin_user');
      return u ? JSON.parse(u).nombre : '';
    } catch { return ''; }
  }

  async getEmpresas(): Promise<TenantResumenDto[]> {
    return firstValueFrom(this.http.get<TenantResumenDto[]>(`${this.API}/superadmin/empresas`));
  }

  async getEmpresa(id: string): Promise<TenantDetalleDto> {
    return firstValueFrom(this.http.get<TenantDetalleDto>(`${this.API}/superadmin/empresas/${id}`));
  }

  async createEmpresa(data: any): Promise<TenantDetalleDto> {
    return firstValueFrom(this.http.post<TenantDetalleDto>(`${this.API}/superadmin/empresas`, data));
  }

  async updateEmpresa(id: string, data: any): Promise<TenantDetalleDto> {
    return firstValueFrom(this.http.put<TenantDetalleDto>(`${this.API}/superadmin/empresas/${id}`, data));
  }

  async deleteEmpresa(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.API}/superadmin/empresas/${id}`));
  }

  async addPago(tenantId: string, data: any): Promise<TenantPagoDto> {
    return firstValueFrom(
      this.http.post<TenantPagoDto>(`${this.API}/superadmin/empresas/${tenantId}/pagos`, data)
    );
  }

  async deletePago(tenantId: string, pagoId: number): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.API}/superadmin/empresas/${tenantId}/pagos/${pagoId}`)
    );
  }

  async getUsuariosEmpresa(tenantId: string): Promise<UsuarioEmpresaDto[]> {
    return firstValueFrom(
      this.http.get<UsuarioEmpresaDto[]>(`${this.API}/superadmin/empresas/${tenantId}/usuarios`)
    );
  }

  async createUsuarioEmpresa(tenantId: string, data: UsuarioEmpresaRequest): Promise<UsuarioEmpresaDto> {
    return firstValueFrom(
      this.http.post<UsuarioEmpresaDto>(`${this.API}/superadmin/empresas/${tenantId}/usuarios`, data)
    );
  }

  async updateUsuarioEmpresa(tenantId: string, usuarioId: string, data: UsuarioEmpresaRequest): Promise<UsuarioEmpresaDto> {
    return firstValueFrom(
      this.http.put<UsuarioEmpresaDto>(`${this.API}/superadmin/empresas/${tenantId}/usuarios/${usuarioId}`, data)
    );
  }

  async updateUsuarioPassword(tenantId: string, usuarioId: string, password: string): Promise<void> {
    await firstValueFrom(
      this.http.patch(`${this.API}/superadmin/empresas/${tenantId}/usuarios/${usuarioId}/password`, { password })
    );
  }

  async deleteUsuarioEmpresa(tenantId: string, usuarioId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.API}/superadmin/empresas/${tenantId}/usuarios/${usuarioId}`)
    );
  }

  async getCajerosEmpresa(tenantId: string): Promise<CajeroEmpresaDto[]> {
    return firstValueFrom(
      this.http.get<CajeroEmpresaDto[]>(`${this.API}/superadmin/empresas/${tenantId}/cajeros`)
    );
  }

  async updateCajeroPin(tenantId: string, cajeroId: string, pin: string): Promise<void> {
    await firstValueFrom(
      this.http.patch(`${this.API}/superadmin/empresas/${tenantId}/cajeros/${cajeroId}/pin`, { pin })
    );
  }
}
