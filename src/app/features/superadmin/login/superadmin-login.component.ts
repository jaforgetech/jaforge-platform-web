import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { SuperAdminService } from '../../../core/services/superadmin.service';

@Component({
  selector: 'app-superadmin-login',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatFormFieldModule,
    MatInputModule, MatIconModule, MatProgressSpinnerModule],
  template: `
<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;
            background:linear-gradient(135deg,#1a1a2e 0%,#16213e 50%,#0f3460 100%)">
  <div style="width:100%;max-width:400px;padding:16px">

    <div style="text-align:center;margin-bottom:32px">
      <div style="font-size:2.5rem;margin-bottom:8px">⚡</div>
      <h1 style="color:white;margin:0;font-size:1.8rem;font-weight:700">VendeApp</h1>
      <p style="color:rgba(255,255,255,.6);margin:4px 0 0">Panel de Administración</p>
    </div>

    <div style="background:white;border-radius:16px;padding:32px;box-shadow:0 20px 60px rgba(0,0,0,.3)">
      <h2 style="margin:0 0 24px;color:#1a1a2e;font-size:1.2rem">Acceso restringido</h2>

      <div *ngIf="error" style="background:#fef2f2;color:#dc2626;padding:10px 14px;
           border-radius:8px;margin-bottom:16px;font-size:.875rem;display:flex;gap:8px;align-items:center">
        <mat-icon style="font-size:18px;width:18px;height:18px">error_outline</mat-icon>
        {{ error }}
      </div>

      <mat-form-field appearance="outline" style="width:100%">
        <mat-label>Correo electrónico</mat-label>
        <mat-icon matPrefix>email</mat-icon>
        <input matInput type="email" [(ngModel)]="email" (keyup.enter)="onSubmit()" />
      </mat-form-field>

      <mat-form-field appearance="outline" style="width:100%">
        <mat-label>Contraseña</mat-label>
        <mat-icon matPrefix>lock</mat-icon>
        <input matInput [type]="hidePass ? 'password' : 'text'"
               [(ngModel)]="password" (keyup.enter)="onSubmit()" />
        <button mat-icon-button matSuffix type="button" (click)="hidePass=!hidePass">
          <mat-icon>{{ hidePass ? 'visibility_off' : 'visibility' }}</mat-icon>
        </button>
      </mat-form-field>

      <button mat-raised-button style="width:100%;background:#0f3460;color:white;
              height:48px;font-size:1rem;margin-top:8px"
              type="button" [disabled]="loading" (click)="onSubmit()">
        <mat-spinner diameter="22" *ngIf="loading" style="display:inline-block"></mat-spinner>
        <mat-icon *ngIf="!loading">admin_panel_settings</mat-icon>
        <span style="margin-left:8px">{{ loading ? 'Verificando...' : 'Ingresar' }}</span>
      </button>
    </div>

  </div>
</div>
  `
})
export class SuperAdminLoginComponent {
  private service = inject(SuperAdminService);
  private router  = inject(Router);

  email = '';
  password = '';
  loading = false;
  error = '';
  hidePass = true;

  async onSubmit(): Promise<void> {
    if (!this.email || !this.password) return;
    this.loading = true;
    this.error = '';
    try {
      await this.service.login(this.email, this.password);
      this.router.navigate(['/superadmin/dashboard']);
    } catch {
      this.error = 'Credenciales incorrectas';
    } finally {
      this.loading = false;
    }
  }
}
