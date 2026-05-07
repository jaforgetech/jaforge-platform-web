import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
export class LoginComponent {
  loginForm: FormGroup;
  loading = false;
  hidePassword = true;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private snackBar: MatSnackBar
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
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
      await this.authService.login(this.loginForm.value);
    } catch (err: any) {
      // Detener spinner inmediatamente
      this.loading = false;

      // Determinar mensaje según el tipo de error
      let mensaje = 'Ocurrió un error inesperado. Intenta de nuevo.';

      if (err?.status === 401) {
        mensaje = 'Email o contraseña incorrectos.';
      } else if (err?.status === 0) {
        mensaje = 'No se pudo conectar al servidor. Verifica tu conexión.';
      } else if (err?.status === 500) {
        mensaje = 'Error en el servidor. Contacta al administrador.';
      } else if (err?.error?.message) {
        mensaje = err.error.message;
      }

      // Mostrar snackbar de error
      this.snackBar.open(mensaje, 'Cerrar', {
        duration: 5000,
        panelClass: ['snack-error'],
        horizontalPosition: 'center',
        verticalPosition: 'top',
      });

      // Limpiar campo de contraseña para que vuelva a intentar
      this.loginForm.get('password')?.reset();
    }
  }
}