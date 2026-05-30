import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../../core/services/auth.service';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';

interface CajeroItem { id: string; nombre: string; sucursalId?: string | null; sucursalNombre?: string | null; }
interface CajaItem { id: string; nombre: string; ocupada?: boolean; turnoId?: number; cajero?: string; sucursalId?: string | null; sucursalNombre?: string | null; }
interface NegocioInfo { id: string; nombre: string; monedaSimbolo: string; }
interface TurnoAbiertoInfo { id: number; nombreCaja: string; cajero: string; }
type Paso = 'codigo' | 'cajero' | 'caja' | 'pin';

@Component({
  selector: 'app-login-cajero',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule,
    MatFormFieldModule, MatInputModule
  ],
  templateUrl: './login-cajero.component.html',
  styleUrls: ['./login-cajero.component.scss']
})
export class LoginCajeroComponent implements OnInit {
  private auth = inject(AuthService);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router); 
  private readonly API = environment.apiUrl;

  paso: Paso = 'codigo';
  negocio: NegocioInfo | null = null;
  cajeros: CajeroItem[] = [];
  cajas: CajaItem[] = [];
  cajeroSeleccionado: CajeroItem | null = null;
  cajaSeleccionada: CajaItem | null = null;
  codigoInput = '';
  pin = '';
  loading = false;
  error = '';

async ngOnInit(): Promise<void> {
  // Si viene con ?tenant= en la URL, saltar directo a cajeros
  const tenantId = this.route.snapshot.queryParamMap.get('tenant');
  if (tenantId) {
    await this.cargarCajerosConTenantId(tenantId);
  }
  // NO cargar tenant del localStorage — siempre pedir código
}

  private getTenantFromStorage(): NegocioInfo | null {
    try {
      const t = localStorage.getItem('vendeapp_tenant');
      if (t) {
        const parsed = JSON.parse(t);
        return { id: parsed.id, nombre: parsed.nombre, monedaSimbolo: parsed.monedaSimbolo ?? 'Q' };
      }
    } catch {}
    return null;
  }

  async buscarNegocio(): Promise<void> {
    if (!this.codigoInput.trim()) return;
    this.loading = true;
    this.error = '';
    try {
      const negocio = await firstValueFrom(
        this.http.get<NegocioInfo>(`${this.API}/auth/negocio/${this.codigoInput.trim().toUpperCase()}`)
      );
      this.negocio = negocio;
      await this.cargarCajeros(negocio.id);
    } catch (e: any) {
      this.error = e?.message ?? 'Código de negocio no encontrado';
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private async cargarCajerosConTenantId(tenantId: string): Promise<void> {
    this.loading = true;
    try {
      const [cajerosList, cajasList] = await Promise.all([
        firstValueFrom(this.http.get<CajeroItem[]>(`${this.API}/configuracion/cajeros?tenantId=${tenantId}`)),
        this.cargarCajasEstado(tenantId)
      ]);
      this.cajeros = cajerosList;
      this.cajas = cajasList;
      this.paso = 'cajero';
    } catch {
      this.error = 'Error cargando datos';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private async cargarCajeros(tenantId: string): Promise<void> {
    this.loading = true;
    try {
      const [cajerosList, cajasList] = await Promise.all([
        firstValueFrom(this.http.get<CajeroItem[]>(`${this.API}/configuracion/cajeros?tenantId=${tenantId}`)),
        this.cargarCajasEstado(tenantId)
      ]);
      this.cajeros = cajerosList;
      this.cajas = cajasList;
      this.paso = 'cajero';
    } catch {
      this.error = 'Error cargando datos';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  async seleccionarCajero(cajero: CajeroItem): Promise<void> {
    this.cajeroSeleccionado = cajero;
    this.cajaSeleccionada = null;
    this.error = '';
    if (!this.negocio) {
      this.paso = 'caja';
      this.cdr.detectChanges();
      return;
    }

    this.loading = true;
    this.cdr.detectChanges();
    try {
      const turno = await firstValueFrom(
        this.http.get<TurnoAbiertoInfo | null>(`${this.API}/auth/cajero-turno-abierto`, {
          params: { tenantId: this.negocio.id, cajeroId: cajero.id }
        })
      );
      if (turno?.nombreCaja) {
        this.cajaSeleccionada = {
          id: '',
          nombre: turno.nombreCaja
        };
        this.paso = 'pin';
      } else {
        this.filtrarCajasPorCajero();
        this.paso = 'caja';
      }
    } catch (e: any) {
      if (e?.status !== 204 && e?.status !== 404) {
        this.error = e?.error?.message ?? 'Error consultando turno abierto';
      }
      this.paso = 'caja';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private filtrarCajasPorCajero(): void {
    const sucursalId = this.cajeroSeleccionado?.sucursalId;
    if (!sucursalId) return;
    this.cajas = this.cajas.filter(c => !c.sucursalId || c.sucursalId === sucursalId);
  }

  seleccionarCaja(caja: CajaItem): void {
    if (this.cajaOcupadaPorOtro(caja)) {
      this.error = `${caja.nombre} tiene un turno abierto por ${caja.cajero}. Debe cerrarse antes de usarla.`;
      this.cdr.detectChanges();
      return;
    }
    this.cajaSeleccionada = caja;
    this.pin = '';
    this.error = '';
    this.paso = 'pin';
    this.cdr.detectChanges();
  }

  cajaOcupadaPorOtro(caja: CajaItem): boolean {
    return !!caja.ocupada
      && !!caja.cajero
      && caja.cajero.trim().toLowerCase() !== (this.cajeroSeleccionado?.nombre ?? '').trim().toLowerCase();
  }

  cajaConTurnoDelCajero(caja: CajaItem): boolean {
    return !!caja.ocupada
      && !!caja.cajero
      && caja.cajero.trim().toLowerCase() === (this.cajeroSeleccionado?.nombre ?? '').trim().toLowerCase();
  }

  private cargarCajasEstado(tenantId: string): Promise<CajaItem[]> {
    return firstValueFrom(this.http.get<CajaItem[]>(`${this.API}/auth/cajas-estado`, {
      params: { tenantId }
    }));
  }

  presionar(digit: string): void {
    if (this.pin.length >= 6) return;
    this.pin += digit;
    if (this.pin.length >= 4) this.intentarLogin();
  }

  borrar(): void {
    this.pin = this.pin.slice(0, -1);
    this.error = '';
    this.cdr.detectChanges();
  }

  limpiar(): void {
    this.pin = '';
    this.error = '';
    this.cdr.detectChanges();
  }

async intentarLogin(): Promise<void> {
  if (!this.cajeroSeleccionado || !this.negocio || !this.cajaSeleccionada || this.pin.length < 4) return;
  this.loading = true;
  this.error = '';
  try {
    await this.auth.loginCajero({
      tenantId: this.negocio.id,
      cajeroId: this.cajeroSeleccionado.id,
      pin: this.pin,
      cajaNombre: this.cajaSeleccionada.nombre
    });
    this.router.navigate(['/caja']);
  } catch (e: any) {
    this.error = e?.message ?? 'PIN incorrecto';
    this.pin = '';
    this.loading = false;
    this.cdr.detectChanges();
  }
}

  volverACodigo(): void {
    this.paso = 'codigo';
    this.negocio = null;
    this.cajeros = [];
    this.codigoInput = '';
    this.error = '';
    this.cdr.detectChanges();
  }

  volverACajeros(): void {
    this.paso = 'cajero';
    this.cajeroSeleccionado = null;
    this.cajaSeleccionada = null;
    this.pin = '';
    this.error = '';
    this.cdr.detectChanges();
  }

  volverACajas(): void {
    this.paso = 'caja';
    this.cajaSeleccionada = null;
    this.pin = '';
    this.error = '';
    this.cdr.detectChanges();
  }
}
