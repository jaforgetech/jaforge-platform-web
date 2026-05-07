import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { inject } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, MatButtonModule],
  template: `
    <div style="padding:40px;font-family:sans-serif">
      <h1>⚡ VendeApp Dashboard</h1>
      <p>Bienvenido, <strong>{{ auth.currentUser()?.nombre }}</strong></p>
      <p>Negocio: <strong>{{ auth.currentTenant()?.nombre }}</strong></p>
      <p>Rol: <strong>{{ auth.currentUser()?.rol }}</strong></p>
      <br>
      <button mat-raised-button color="warn" (click)="auth.logout()">Cerrar sesión</button>
    </div>
  `
})
export class DashboardComponent {
  auth = inject(AuthService);
}
