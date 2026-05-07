import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-login-cajero',
  standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule],
  template: `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1a237e,#1565c0)">
      <div style="text-align:center;color:white">
        <div style="font-size:48px">🧑‍💼</div>
        <h2>Login Cajero</h2>
        <p>Próximamente — PIN numérico</p>
        <a routerLink="/auth/login">
          <button mat-raised-button>← Volver al login</button>
        </a>
      </div>
    </div>
  `
})
export class LoginCajeroComponent {}
