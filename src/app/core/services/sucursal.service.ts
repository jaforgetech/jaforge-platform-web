import { Injectable, signal, inject, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { PlanService } from './plan.service';

export interface SucursalDto {
  id: string;
  nombre: string;
  codigo?: string | null;
  direccion?: string | null;
  esPrincipal: boolean;
  esCentroDistribucion: boolean;
  activo: boolean;
}

@Injectable({ providedIn: 'root' })
export class SucursalService {
  private readonly API = environment.apiUrl;
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private planService = inject(PlanService);

  private readonly STORAGE_KEY = 'vendeapp_sucursal_activa';
  private loadedTenantId: string | null = null;
  private loadedMultisucursal: boolean | null = null;

  sucursales = signal<SucursalDto[]>([]);
  sucursalActiva = signal<SucursalDto | null>(null);
  cargando = signal(false);
  /** true cuando la sucursal viene del JWT (rol no-owner con sucursal asignada) */
  sucursalFija = signal(false);

  /** Nombre a mostrar en el switcher */
  readonly label = computed(() =>
    this.sucursalActiva()?.nombre ?? 'Todas las sucursales'
  );

  async cargar(): Promise<void> {
    const tenantId = this.getTenantId();
    const limites = this.planService.limites() ?? await this.planService.getLimites();
    const multisucursal = !!limites.sucursalesHabilitadas;

    if (this.loadedTenantId === tenantId &&
        this.loadedMultisucursal === multisucursal &&
        this.sucursales().length > 0) return;

    this.sucursales.set([]);
    this.sucursalActiva.set(null);
    this.sucursalFija.set(false);
    this.loadedTenantId = tenantId;
    this.loadedMultisucursal = multisucursal;

    this.cargando.set(true);
    try {
      const lista = await firstValueFrom(
        this.http.get<SucursalDto[]>(`${this.API}/configuracion/sucursales`)
      );
      if (!multisucursal) {
        const principal = lista.find(s => s.activo && s.esPrincipal) ?? lista.find(s => s.activo) ?? lista[0] ?? null;
        const operativas = principal ? [principal] : [];
        this.sucursales.set(operativas);
        this.sucursalFija.set(false);
        this.setSucursal(principal);
        return;
      }

      this.sucursales.set(lista);

      const rol = this.auth.currentUser()?.rol ?? '';
      const esLibre = rol === 'owner' || rol === 'admin';

      if (!esLibre) {
        const jwtSucursalId = this.auth.getJwtClaim('sucursal_id');
        if (jwtSucursalId) {
          const fija = lista.find(s => s.id === jwtSucursalId);
          if (fija) {
            this.sucursalActiva.set(fija);
            this.sucursalFija.set(true);
            this.saveToStorage(fija);
            return;
          }
        }
      }

      this.sucursalFija.set(false);
      if (lista.length > 0) {
        const guardada = this.loadFromStorage();
        const guardadaValida = guardada ? lista.find(s => s.id === guardada.id) ?? null : null;
        const seleccion = guardadaValida ?? lista.find(s => s.esPrincipal) ?? lista[0];
        this.setSucursal(seleccion);
      }
    } catch {
      // silencioso
    } finally {
      this.cargando.set(false);
    }
  }

  setSucursal(s: SucursalDto | null): void {
    if (this.sucursalFija()) return;
    this.sucursalActiva.set(s);
    if (s) this.saveToStorage(s);
    else this.removeFromStorage();
    window.dispatchEvent(new CustomEvent('vendeapp:sucursal-changed', {
      detail: { sucursalId: s?.id ?? null }
    }));
  }

  clear(): void {
    this.sucursales.set([]);
    this.sucursalActiva.set(null);
    this.sucursalFija.set(false);
    this.loadedTenantId = null;
    this.loadedMultisucursal = null;
    this.removeFromStorage();
  }

  private getTenantId(): string | null {
    return this.auth.currentUser()?.tenantId
      ?? this.auth.currentTenant()?.id
      ?? this.auth.getJwtClaim('tenant_id')
      ?? this.auth.getJwtClaim('tenantId');
  }

  private storageKey(): string {
    const tenantId = this.getTenantId();
    return tenantId ? `${this.STORAGE_KEY}_${tenantId}` : this.STORAGE_KEY;
  }

  private saveToStorage(sucursal: SucursalDto): void {
    localStorage.removeItem(this.STORAGE_KEY);
    localStorage.setItem(this.storageKey(), JSON.stringify(sucursal));
  }

  private removeFromStorage(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    const tenantId = this.getTenantId();
    if (tenantId) localStorage.removeItem(`${this.STORAGE_KEY}_${tenantId}`);
  }

  private loadFromStorage(): SucursalDto | null {
    try {
      const raw = localStorage.getItem(this.storageKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
