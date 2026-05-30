import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LoginRequest { email: string; password: string; }
export interface CajeroLoginRequest { tenantId: string; cajeroId: string; pin: string; cajaNombre: string; }
export interface TenantDto { id: string; nombre: string; tipoNegocio: string; monedaSimbolo: string; rol: string; estado?: string; }
export interface LoginResponse { token: string; nombre: string; rol: string; tenantId?: string; tenants: TenantDto[]; }

export interface RegisterRequest {
  nombreEmpresa: string;
  tipoNegocio: string;
  monedaSimbolo: string;
  nombreAdmin: string;
  email: string;
  password: string;
}

export class AuthError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'AuthError';
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly API = environment.apiUrl;
  private readonly TOKEN_KEY = 'vendeapp_token';
  private readonly USER_KEY  = 'vendeapp_user';

  currentUser  = signal<LoginResponse | null>(this.loadUser());
  currentTenant = signal<TenantDto | null>(this.loadTenant());

  constructor(private http: HttpClient, private router: Router) {}

  async login(request: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.API}/auth/login`, request)
      );
      this.saveSession(response);
      return response;
    } catch (err) {
      throw this.parseError(err, 'Email o contraseña incorrectos.');
    }
  }

  async loginCajero(request: CajeroLoginRequest): Promise<LoginResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.API}/auth/login-cajero`, request)
      );
      this.saveSession(response);
      return response;
    } catch (err) {
      throw this.parseError(err, 'PIN incorrecto o acceso no autorizado.');
    }
  }

  async switchTenant(tenantId: string): Promise<LoginResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.API}/auth/switch-tenant`, { tenantId })
      );
      this.saveSession(response);
      return response;
    } catch (err) {
      throw this.parseError(err, 'No se pudo ingresar a esta empresa.');
    }
  }

  async register(request: RegisterRequest): Promise<LoginResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.API}/auth/register`, request)
      );
      this.saveSession(response);
      return response;
    } catch (err) {
      throw this.parseError(err, 'Error al crear la cuenta. Intenta de nuevo.');
    }
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    localStorage.removeItem('vendeapp_session');
    this.clearSucursalSelection();
    this.currentUser.set(null);
    this.currentTenant.set(null);
    this.router.navigate(['/auth/login']);
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  /** Lee un claim del JWT sin librería extra */
  getJwtClaim(name: string): string | null {
    try {
      const token = this.getToken();
      if (!token) return null;
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload[name] ?? null;
    } catch { return null; }
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  private saveSession(response: LoginResponse): void {
    const previousTenantId = this.currentUser()?.tenantId ?? null;
    localStorage.setItem(this.TOKEN_KEY, response.token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(response));
    this.currentUser.set(response);
    const tenant = response.tenants.find(t => t.id === response.tenantId) ?? null;
    this.currentTenant.set(tenant);
    if (previousTenantId !== response.tenantId) {
      this.clearSucursalSelection();
    }
  }

  private loadUser(): LoginResponse | null {
    try {
      const raw = localStorage.getItem(this.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  private loadTenant(): TenantDto | null {
    const user = this.loadUser();
    if (!user || !user.tenantId) return null;
    return user.tenants.find(t => t.id === user.tenantId) ?? null;
  }

  private parseError(err: unknown, fallback: string): AuthError {
    const e = err as any;
    if (e?.status === 0) return new AuthError('No se pudo conectar al servidor. Verifica tu conexión.');
    if (e?.status === 403 && e?.error?.code === 'TENANT_SUSPENDED') {
      return new AuthError(
        e.error.message ?? 'Esta empresa se encuentra suspendida. Contacta a soporte para reactivar el servicio.',
        'TENANT_SUSPENDED'
      );
    }
    if (e?.status === 500) return new AuthError('Error en el servidor. Contacta al administrador.');
    const serverMsg: string | undefined = e?.error?.message ?? e?.error?.error;
    return new AuthError(serverMsg ?? fallback);
  }

  private clearSucursalSelection(): void {
    for (const key of Object.keys(localStorage)) {
      if (key === 'vendeapp_sucursal_activa' || key.startsWith('vendeapp_sucursal_activa_')) {
        localStorage.removeItem(key);
      }
    }
  }
}
