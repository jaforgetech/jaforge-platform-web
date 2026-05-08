import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../../core/services/auth.service';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

interface CajeroItem { id: string; nombre: string; }
interface NegocioInfo { id: string; nombre: string; monedaSimbolo: string; }
type Paso = 'codigo' | 'cajero' | 'pin';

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
  private readonly API = environment.apiUrl;

  paso: Paso = 'codigo';
  negocio: NegocioInfo | null = null;
  cajeros: CajeroItem[] = [];
  cajeroSeleccionado: CajeroItem | null = null;
  codigoInput = '';
  pin = '';
  loading = false;
  error = '';

  async ngOnInit(): Promise<void> {
    // Si viene con ?tenant= en la URL, saltar directo a cajeros
    const tenantId = this.route.snapshot.queryParamMap.get('tenant');
    if (tenantId) {
      await this.cargarCajerosConTenantId(tenantId);
      return;
    }
    // Si hay tenant en localStorage, saltar a cajeros
    const savedTenant = this.getTenantFromStorage();
    if (savedTenant) {
      this.negocio = savedTenant;
      await this.cargarCajeros(savedTenant.id);
    }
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
    } catch {
      this.error = 'Código de negocio no encontrado';
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private async cargarCajerosConTenantId(tenantId: string): Promise<void> {
    this.loading = true;
    try {
      const lista = await firstValueFrom(
        this.http.get<CajeroItem[]>(`${this.API}/configuracion/cajeros?tenantId=${tenantId}`)
      );
      this.cajeros = lista;
      this.paso = 'cajero';
    } catch {
      this.error = 'Error cargando cajeros';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  private async cargarCajeros(tenantId: string): Promise<void> {
    this.loading = true;
    try {
      const lista = await firstValueFrom(
        this.http.get<CajeroItem[]>(`${this.API}/configuracion/cajeros?tenantId=${tenantId}`)
      );
      this.cajeros = lista;
      this.paso = 'cajero';
    } catch {
      this.error = 'Error cargando cajeros';
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  seleccionarCajero(cajero: CajeroItem): void {
    this.cajeroSeleccionado = cajero;
    this.pin = '';
    this.error = '';
    this.paso = 'pin';
    this.cdr.detectChanges();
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
    if (!this.cajeroSeleccionado || !this.negocio || this.pin.length < 4) return;
    this.loading = true;
    this.error = '';
    try {
      await this.auth.loginCajero({
        tenantId: this.negocio.id,
        cajeroId: this.cajeroSeleccionado.id,
        pin: this.pin
      });
    } catch {
      this.error = 'PIN incorrecto';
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
    this.pin = '';
    this.error = '';
    this.cdr.detectChanges();
  }
}