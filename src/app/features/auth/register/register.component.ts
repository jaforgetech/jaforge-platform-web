import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, RouterLink,
    MatCardModule, MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule, MatSelectModule,
    MatProgressSpinnerModule, MatDividerModule
  ],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss']
})
export class RegisterComponent {
  private fb      = inject(FormBuilder);
  private auth    = inject(AuthService);
  private router  = inject(Router);

  loading = false;
  error   = '';
  hidePassword = true;
  paso = 1; // 1 = empresa, 2 = admin

  form = this.fb.group({
    // Paso 1 — Empresa
    nombreEmpresa:  ['', [Validators.required, Validators.minLength(3)]],
    tipoNegocio:    ['restaurante', Validators.required],
    monedaSimbolo:  ['Q', Validators.required],
    // Paso 2 — Admin
    nombreAdmin:    ['', [Validators.required, Validators.minLength(3)]],
    email:          ['', [Validators.required, Validators.email]],
    password:       ['', [Validators.required, Validators.minLength(8)]],
  });

  tiposNegocio = [
    { value: 'restaurante',  label: '🍽️  Restaurante / Cafetería' },
    { value: 'tienda',       label: '🛒  Tienda / Abarrotería' },
    { value: 'farmacia',     label: '💊  Farmacia' },
    { value: 'ferreteria',   label: '🔧  Ferretería' },
    { value: 'ropa',         label: '👗  Boutique / Ropa' },
    { value: 'electronica',  label: '📱  Electrónica' },
    { value: 'servicios',    label: '🛠️  Servicios' },
    { value: 'otro',         label: '📦  Otro' },
  ];

  monedas = [
    { value: 'Q',  label: 'Q — Quetzal (Guatemala)' },
    { value: '$',  label: '$ — Dólar (USD)' },
    { value: '₡',  label: '₡ — Colón (Costa Rica)' },
    { value: 'L',  label: 'L — Lempira (Honduras)' },
  ];

  siguientePaso(): void {
    const { nombreEmpresa, tipoNegocio, monedaSimbolo } = this.form.controls;
    if (nombreEmpresa.invalid || tipoNegocio.invalid || monedaSimbolo.invalid) {
      nombreEmpresa.markAsTouched();
      tipoNegocio.markAsTouched();
      monedaSimbolo.markAsTouched();
      return;
    }
    this.paso = 2;
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.error   = '';

    try {
      const v = this.form.value;
      await this.auth.register({
        nombreEmpresa: v.nombreEmpresa!,
        tipoNegocio:   v.tipoNegocio!,
        monedaSimbolo: v.monedaSimbolo!,
        nombreAdmin:   v.nombreAdmin!,
        email:         v.email!,
        password:      v.password!,
      });
      this.router.navigate(['/dashboard']);
    } catch (e: any) {
      this.error = e?.message ?? 'Error al crear la cuenta. Intenta de nuevo.';
    } finally {
      this.loading = false;
    }
  }
}
