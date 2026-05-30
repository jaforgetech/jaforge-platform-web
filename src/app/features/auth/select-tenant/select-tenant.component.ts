import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/services/auth.service';
import { TenantDto } from '../../../core/models/auth.models';
import { Router } from '@angular/router';

@Component({
  selector: 'app-select-tenant',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './select-tenant.component.html',
  styleUrls: ['./select-tenant.component.scss']
})
export class SelectTenantComponent implements OnInit {
  tenants: TenantDto[] = [];
  loading = false;
  selectedId = '';
  error = '';

  icons: Record<string, string> = {
    cafeteria: '☕', farmacia: '💊', ferreteria: '🔧',
    tienda: '🛒', salon: '✂️', otro: '🏪'
  };

  constructor(public auth: AuthService, private router: Router) {}

  ngOnInit() {
    const user = this.auth.currentUser();
    if (!user) {
      this.auth.logout();
      return;
    }

    this.tenants = user.tenants ?? [];
    if (this.tenants.length === 0) {
      this.error = 'No tienes empresas asociadas a esta cuenta.';
      return;
    }

    const activas = this.tenants.filter(t => !t.estado || t.estado === 'activo');
    if (!user.tenantId && activas.length === 1) {
      this.select(activas[0]);
    }
  }

  getIcon(tipo: string) { return this.icons[tipo] ?? '🏪'; }

  async select(tenant: TenantDto) {
    if (tenant.estado && tenant.estado !== 'activo') {
      this.error = 'Esta empresa se encuentra suspendida. Contacta a soporte para reactivar el servicio.';
      return;
    }

    this.loading = true; this.selectedId = tenant.id;
    this.error = '';
    try {
      await this.auth.switchTenant(tenant.id);
      this.router.navigate(['/dashboard']);
    }
    catch (e: any) {
      this.error = e?.message ?? 'No se pudo ingresar a esta empresa';
      this.loading = false;
      this.selectedId = '';
    }
  }

  logout() { this.auth.logout(); }
}
