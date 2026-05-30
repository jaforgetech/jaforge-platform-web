import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, RouterLink,
    MatCardModule, MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  loginForm: FormGroup;
  loading = false;
  hidePassword = true;
  suspendedMessage: string | null = null;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private snackBar: MatSnackBar,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  ngOnInit(): void {
    const notice = localStorage.getItem('vendeapp_auth_notice');
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (notice || reason === 'suspended') {
      this.suspendedMessage = notice ?? 'Esta empresa se encuentra suspendida. Contacta a soporte para reactivar el servicio.';
      localStorage.removeItem('vendeapp_auth_notice');
    }
  }

  get emailError(): string {
    const c = this.loginForm.get('email');
    if (c?.hasError('required')) return 'El email es requerido';
    if (c?.hasError('email')) return 'Ingresa un email válido';
    return '';
  }

  get passwordError(): string {
    const c = this.loginForm.get('password');
    if (c?.hasError('required')) return 'La contraseña es requerida';
    if (c?.hasError('minlength')) return 'Mínimo 6 caracteres';
    return '';
  }

  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading = true;

    try {
      const response = await this.authService.login(this.loginForm.value);

      // Navegar según cantidad de tenants
      if (response.tenants.length > 1 && !response.tenantId) {
        // Multi-tenant: elegir empresa
        this.router.navigate(['/auth/select-tenant']);
      } else {
        // Un solo tenant: ir al dashboard
        this.router.navigate(['/dashboard']);
      }

    } catch (err: any) {
      this.loading = false;

      if (err?.code === 'TENANT_SUSPENDED') {
        this.suspendedMessage = err.message;
        this.loginForm.get('password')?.reset();
        return;
      }

      this.snackBar.open(err?.message ?? 'Ocurrió un error inesperado. Intenta de nuevo.', 'Cerrar', {
        duration: 5000,
        panelClass: ['snack-error'],
        horizontalPosition: 'center',
        verticalPosition: 'top',
      });

      this.loginForm.get('password')?.reset();
    }
  }
}
