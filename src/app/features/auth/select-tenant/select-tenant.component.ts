import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/services/auth.service';
import { TenantDto } from '../../../core/models/auth.models';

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

  icons: Record<string, string> = {
    cafeteria: '☕', farmacia: '💊', ferreteria: '🔧',
    tienda: '🛒', salon: '✂️', otro: '🏪'
  };

  constructor(public auth: AuthService) {}

  ngOnInit() { this.tenants = this.auth.currentUser()?.tenants ?? []; }

  getIcon(tipo: string) { return this.icons[tipo] ?? '🏪'; }

  async select(tenant: TenantDto) {
    this.loading = true; this.selectedId = tenant.id;
    try { await this.auth.switchTenant(tenant.id); }
    catch { this.loading = false; this.selectedId = ''; }
  }

  logout() { this.auth.logout(); }
}
