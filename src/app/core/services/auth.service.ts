import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, LoginResponse, CajeroLoginRequest, TenantDto } from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly API = environment.apiUrl;

  currentUser = signal<LoginResponse | null>(null);
  currentTenant = signal<TenantDto | null>(null);
  isAuthenticated = signal(false);

  constructor(private http: HttpClient, private router: Router) {
    this.loadFromStorage();
  }

  async login(request: LoginRequest): Promise<LoginResponse> {
    const response = await firstValueFrom(
      this.http.post<LoginResponse>(`${this.API}/auth/login`, request)
    );
    this.setSession(response);
    if (response.tenants.length === 1) {
      this.currentTenant.set(response.tenants[0]);
      localStorage.setItem('vendeapp_tenant', JSON.stringify(response.tenants[0])); // ← NUEVO
      this.router.navigate(['/dashboard']);
    } else {
      this.router.navigate(['/auth/select-tenant']);
    }
    return response;
  }

  async loginCajero(request: CajeroLoginRequest): Promise<LoginResponse> {
    const response = await firstValueFrom(
      this.http.post<LoginResponse>(`${this.API}/auth/login-cajero`, request)
    );
    this.setSession(response);
    this.currentTenant.set(response.tenants[0]);
    localStorage.setItem('vendeapp_tenant', JSON.stringify(response.tenants[0])); // ← NUEVO
    this.router.navigate(['/caja']);
    return response;
  }

  async switchTenant(tenantId: string): Promise<void> {
    const response = await firstValueFrom(
      this.http.post<LoginResponse>(`${this.API}/auth/switch-tenant`, { tenantId })
    );
    this.setSession(response);
    const tenant = response.tenants.find(t => t.id === tenantId) ?? null;
    this.currentTenant.set(tenant);
    if (tenant) localStorage.setItem('vendeapp_tenant', JSON.stringify(tenant)); // ← NUEVO
    this.router.navigate(['/dashboard']);
  }

  logout(): void {
    localStorage.removeItem('vendeapp_session');
    localStorage.removeItem('vendeapp_tenant'); // ← NUEVO
    this.currentUser.set(null);
    this.currentTenant.set(null);
    this.isAuthenticated.set(false);
    this.router.navigate(['/auth/login']);
  }

  getToken(): string | null {
    return this.currentUser()?.token ?? null;
  }

  hasRole(...roles: string[]): boolean {
    const rol = this.currentUser()?.rol;
    return rol ? roles.includes(rol) : false;
  }

  private setSession(response: LoginResponse): void {
    this.currentUser.set(response);
    this.isAuthenticated.set(true);
    localStorage.setItem('vendeapp_session', JSON.stringify(response));
  }

  private loadFromStorage(): void {
    const saved = localStorage.getItem('vendeapp_session');
    if (saved) {
      try {
        const session: LoginResponse = JSON.parse(saved);
        this.currentUser.set(session);
        this.isAuthenticated.set(true);
        if (session.tenants?.length === 1) {
          this.currentTenant.set(session.tenants[0]);
        } else {
          // ← NUEVO: restaurar tenant guardado
          const savedTenant = localStorage.getItem('vendeapp_tenant');
          if (savedTenant) this.currentTenant.set(JSON.parse(savedTenant));
        }
      } catch { localStorage.removeItem('vendeapp_session'); }
    }
  }
}