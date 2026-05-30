import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { CajeroEmpresaDto, SuperAdminService, TenantDetalleDto, UsuarioEmpresaDto } from '../../../core/services/superadmin.service';
import { PlanDto, PlanService } from '../../../core/services/plan.service';
@Component({
  selector: 'app-superadmin-empresa-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule, MatCheckboxModule],
  templateUrl: './superadmin-empresa-detalle.component.html',
styleUrls: ['../superadmin.scss']

})
export class SuperAdminEmpresaDetalleComponent implements OnInit {
  private service = inject(SuperAdminService);
  private planService = inject(PlanService);
  private route   = inject(ActivatedRoute);
  private router  = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  loading = true;
  error = '';
  success = '';
  debugEstado = 'Iniciando detalle';
  empresa: TenantDetalleDto | null = null;
  planes: PlanDto[] = [];
  usuarios: UsuarioEmpresaDto[] = [];
  cajeros: CajeroEmpresaDto[] = [];
  rolesUsuario = [
    { value: 'owner', label: 'Owner' },
    { value: 'admin', label: 'Administrador' },
    { value: 'supervisor', label: 'Supervisor' },
    { value: 'cajero', label: 'Cajero' },
  ];

  // Form estado
  formEstado = { estado: '', fechaProximoPago: '', montoPlan: 0, planId: null as number | null };
  guardando = false;

  // Form pago
  modalPago = false;
  formPago = { fecha: '', monto: 0, metodo: 'transferencia', referencia: '', periodo: '', notas: '', actualizarProximoPago: true };
  agregandoPago = false;
  errorPago = '';
  modalUsuario = false;
  usuarioEditando: UsuarioEmpresaDto | null = null;
  formUsuario = { nombre: '', email: '', password: '', rol: 'admin', activo: true };
  modalPassword = false;
  usuarioClave: UsuarioEmpresaDto | null = null;
  nuevaPassword = '';
  modalPin = false;
  cajeroClave: CajeroEmpresaDto | null = null;
  nuevoPin = '';

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.debugEstado = `Ruta recibida: ${id}`;
    console.log('[DetalleEmpresa] ngOnInit id:', id);
    await this.cargar(id);
  }

  async cargar(id: string): Promise<void> {
    this.loading = true;
    this.error = '';
    this.debugEstado = 'Cargando empresa desde API';
    console.log('[DetalleEmpresa] cargando empresa...');
    try {
      this.empresa = await this.withTimeout(
        this.service.getEmpresa(id),
        10000,
        'La API no respondió al cargar la empresa'
      );
      console.log('[DetalleEmpresa] empresa cargada:', this.empresa);
      this.debugEstado = `Empresa cargada: ${this.empresa.nombre}`;
      this.formEstado = {
        estado: this.empresa.estado,
        fechaProximoPago: this.empresa.fechaProximoPago ?? '',
        montoPlan: Number(this.empresa.montoPlan ?? 0),
        planId: this.empresa.planId == null ? null : Number(this.empresa.planId)
      };
      await this.cargarAccesos();
      this.cargarPlanes();
    } catch (e: any) {
      console.error('Error cargando empresa:', e);
      this.error = e?.message ?? 'Error cargando empresa';
      this.debugEstado = this.error;
    }
    finally {
      this.loading = false;
      console.log('[DetalleEmpresa] loading=false', {
        empresa: !!this.empresa,
        error: this.error,
        debugEstado: this.debugEstado
      });
      this.cdr.detectChanges();
    }
  }

  private async cargarAccesos(): Promise<void> {
    if (!this.empresa) return;
    try {
      const [usuarios, cajeros] = await Promise.all([
        this.service.getUsuariosEmpresa(this.empresa.id),
        this.service.getCajerosEmpresa(this.empresa.id)
      ]);
      this.usuarios = usuarios;
      this.cajeros = cajeros;
      this.cdr.detectChanges();
    } catch (e: any) {
      console.error('Error cargando accesos:', e);
      this.error = 'Empresa cargada, pero no se pudieron cargar los accesos';
    }
  }

  private async cargarPlanes(): Promise<void> {
    try {
      console.log('[DetalleEmpresa] cargando planes...');
      this.planes = (await this.withTimeout(
        this.planService.getPlanes(),
        10000,
        'La API no respondió al cargar los planes'
      )).map(p => ({ ...p, id: Number(p.id), precio: Number(p.precio) }));
      const planId = this.formEstado.planId == null ? null : Number(this.formEstado.planId);
      const planExiste = planId != null && this.planes.some(p => p.id === planId);
      if (planExiste) {
        this.formEstado.planId = planId;
      } else {
        this.formEstado.planId = this.planes.find(p => p.nombre === this.empresa?.planNombre)?.id ?? null;
      }
      this.onPlanChange(this.formEstado.planId);
      console.log('[DetalleEmpresa] planes cargados:', this.planes.length);
      this.cdr.detectChanges();
    } catch (e) {
      console.error('Error cargando planes:', e);
      this.error = 'Empresa cargada, pero no se pudo cargar el catálogo de planes';
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(message)), ms);
    });

    try {
      return await Promise.race([promise, timeout]);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  async guardarEstado(): Promise<void> {
    if (!this.empresa) return;
    this.guardando = true;
    try {
      this.empresa = await this.service.updateEmpresa(this.empresa.id, {
        estado: this.formEstado.estado,
        fechaProximoPago: this.formEstado.fechaProximoPago || null,
        montoPlan: this.formEstado.montoPlan,
        planId: this.formEstado.planId
      });
      this.formEstado = {
        estado: this.empresa.estado,
        fechaProximoPago: this.empresa.fechaProximoPago ?? '',
        montoPlan: Number(this.empresa.montoPlan ?? 0),
        planId: this.empresa.planId == null ? null : Number(this.empresa.planId)
      };
      this.success = 'Cambios guardados';
      setTimeout(() => this.success = '', 3000);
    } catch {
      this.error = 'Error guardando';
    } finally {
      this.guardando = false;
      this.cdr.detectChanges();
    }
  }

  onPlanChange(planId: number | null): void {
    const plan = this.planes.find(p => p.id === planId);
    this.formEstado.montoPlan = Number(plan?.precio ?? this.formEstado.montoPlan ?? 0);
  }

  async agregarPago(): Promise<void> {
    if (!this.empresa || !this.formPago.fecha || !this.formPago.monto) return;
    this.agregandoPago = true;
    this.errorPago = '';
    try {
      const pago = await this.service.addPago(this.empresa.id, this.formPago);
      this.empresa.pagos.unshift(pago);
      if (this.formPago.actualizarProximoPago) {
        await this.cargar(this.empresa.id);
      }
      this.modalPago = false;
      this.resetFormPago();
      this.success = 'Pago registrado';
      setTimeout(() => this.success = '', 3000);
    } catch {
      this.errorPago = 'Error registrando pago';
    } finally {
      this.agregandoPago = false;
      this.cdr.detectChanges();
    }
  }

  abrirRegistrarPago(): void {
    this.resetFormPago();
    this.modalPago = true;
    this.cdr.detectChanges();
  }

  resetFormPago(): void {
    const hoy = new Date().toISOString().slice(0, 10);
    this.formPago = {
      fecha: hoy,
      monto: Number(this.formEstado.montoPlan || this.empresa?.montoPlan || 0),
      metodo: 'transferencia',
      referencia: '',
      periodo: this.inferirPeriodo(this.empresa?.fechaProximoPago || hoy),
      notas: '',
      actualizarProximoPago: true
    };
  }

  get totalPagado(): number {
    return this.empresa?.pagos.reduce((sum, p) => sum + Number(p.monto || 0), 0) ?? 0;
  }

  get ultimoPago() {
    return this.empresa?.pagos[0] ?? null;
  }

  get estadoCobro(): string {
    if (!this.empresa?.fechaProximoPago) return 'Sin vencimiento';
    if (this.empresa.estado !== 'activo') return 'Suspendida';
    if (this.empresa.diasParaVencer < 0) return 'Vencida';
    if (this.empresa.diasParaVencer <= 5) return 'Por vencer';
    return 'Al dia';
  }

  get estadoCobroClass(): string {
    const estado = this.estadoCobro;
    if (estado === 'Al dia') return 'badge-activo';
    if (estado === 'Por vencer') return 'badge-pendiente';
    if (estado === 'Vencida' || estado === 'Suspendida') return 'badge-inactivo';
    return 'badge-neutral';
  }

  inferirPeriodo(fechaIso: string): string {
    const fecha = new Date(`${fechaIso}T00:00:00`);
    if (Number.isNaN(fecha.getTime())) return '';
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return `${meses[fecha.getMonth()]} ${fecha.getFullYear()}`;
  }

  async eliminarPago(pagoId: number): Promise<void> {
    if (!this.empresa || !confirm('¿Eliminar este pago?')) return;
    try {
      await this.service.deletePago(this.empresa.id, pagoId);
      this.empresa.pagos = this.empresa.pagos.filter(p => p.id !== pagoId);
    } catch { this.error = 'Error eliminando pago'; }
  }

  abrirCambiarPassword(usuario: UsuarioEmpresaDto): void {
    this.usuarioClave = usuario;
    this.nuevaPassword = '';
    this.modalPassword = true;
    this.cdr.detectChanges();
  }

  abrirNuevoUsuario(): void {
    this.usuarioEditando = null;
    this.formUsuario = { nombre: '', email: '', password: '', rol: 'admin', activo: true };
    this.modalUsuario = true;
    this.cdr.detectChanges();
  }

  abrirEditarUsuario(usuario: UsuarioEmpresaDto): void {
    this.usuarioEditando = usuario;
    this.formUsuario = {
      nombre: usuario.nombre,
      email: usuario.email,
      password: '',
      rol: usuario.rol,
      activo: usuario.activo
    };
    this.modalUsuario = true;
    this.cdr.detectChanges();
  }

  async guardarUsuario(): Promise<void> {
    if (!this.empresa || !this.formUsuario.nombre.trim() || !this.formUsuario.email.trim()) return;
    if (!this.usuarioEditando && this.formUsuario.password.length < 6) return;
    if (!this.puedeGuardarUsuario()) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      return;
    }

    try {
      if (this.usuarioEditando) {
        const actualizado = await this.service.updateUsuarioEmpresa(
          this.empresa.id,
          this.usuarioEditando.id,
          {
            nombre: this.formUsuario.nombre,
            email: this.formUsuario.email,
            rol: this.formUsuario.rol,
            activo: this.formUsuario.activo
          }
        );
        this.usuarios = this.usuarios.map(u => u.id === actualizado.id ? actualizado : u);
        this.success = 'Usuario actualizado';
      } else {
        const creado = await this.service.createUsuarioEmpresa(this.empresa.id, this.formUsuario);
        this.usuarios = [...this.usuarios, creado];
        this.success = 'Usuario creado';
      }

      this.modalUsuario = false;
      this.usuarioEditando = null;
      this.formUsuario = { nombre: '', email: '', password: '', rol: 'admin', activo: true };
      setTimeout(() => this.success = '', 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? e?.error?.error ?? 'Error guardando usuario';
    } finally {
      this.cdr.detectChanges();
    }
  }

  async cambiarEstadoUsuario(usuario: UsuarioEmpresaDto): Promise<void> {
    if (!this.empresa) return;
    if (usuario.activo && usuario.rol === 'owner' && this.ownersActivos() <= 1) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      this.cdr.detectChanges();
      return;
    }
    try {
      const actualizado = await this.service.updateUsuarioEmpresa(
        this.empresa.id,
        usuario.id,
        { activo: !usuario.activo }
      );
      this.usuarios = this.usuarios.map(u => u.id === actualizado.id ? actualizado : u);
      this.success = actualizado.activo ? 'Usuario activado' : 'Usuario suspendido';
      setTimeout(() => this.success = '', 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? e?.error?.error ?? 'Error cambiando estado del usuario';
    } finally {
      this.cdr.detectChanges();
    }
  }

  async eliminarUsuario(usuario: UsuarioEmpresaDto): Promise<void> {
    if (!this.empresa || !confirm(`Suspender usuario ${usuario.nombre}?`)) return;
    if (usuario.activo && usuario.rol === 'owner' && this.ownersActivos() <= 1) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      this.cdr.detectChanges();
      return;
    }
    try {
      await this.service.deleteUsuarioEmpresa(this.empresa.id, usuario.id);
      this.usuarios = this.usuarios.map(u => u.id === usuario.id ? { ...u, activo: false } : u);
      this.success = 'Usuario suspendido';
      setTimeout(() => this.success = '', 3000);
    } catch (e: any) {
      this.error = e?.error?.message ?? e?.error?.error ?? 'Error suspendiendo usuario';
    } finally {
      this.cdr.detectChanges();
    }
  }

  ownersActivos(): number {
    return this.usuarios.filter(u => u.activo && u.rol === 'owner').length;
  }

  esUltimoOwnerEditado(): boolean {
    return !!this.usuarioEditando
      && this.usuarioEditando.activo
      && this.usuarioEditando.rol === 'owner'
      && this.ownersActivos() <= 1;
  }

  puedeGuardarUsuario(): boolean {
    if (!this.formUsuario.nombre.trim() || !this.formUsuario.email.trim()) return false;
    if (!this.usuarioEditando && this.formUsuario.password.length < 6) return false;
    if (!this.esUltimoOwnerEditado()) return true;
    return this.formUsuario.rol === 'owner' && this.formUsuario.activo;
  }

  async cambiarPasswordUsuario(): Promise<void> {
    if (!this.empresa || !this.usuarioClave || this.nuevaPassword.length < 6) return;
    try {
      await this.service.updateUsuarioPassword(this.empresa.id, this.usuarioClave.id, this.nuevaPassword);
      this.success = 'Contraseña actualizada';
      this.modalPassword = false;
      this.usuarioClave = null;
      this.nuevaPassword = '';
      setTimeout(() => this.success = '', 3000);
    } catch {
      this.error = 'Error actualizando contraseña';
    } finally {
      this.cdr.detectChanges();
    }
  }

  abrirCambiarPin(cajero: CajeroEmpresaDto): void {
    this.cajeroClave = cajero;
    this.nuevoPin = '';
    this.modalPin = true;
    this.cdr.detectChanges();
  }

  async cambiarPinCajero(): Promise<void> {
    if (!this.empresa || !this.cajeroClave || this.nuevoPin.length < 4) return;
    try {
      await this.service.updateCajeroPin(this.empresa.id, this.cajeroClave.id, this.nuevoPin);
      this.success = 'PIN actualizado';
      this.modalPin = false;
      this.cajeroClave = null;
      this.nuevoPin = '';
      setTimeout(() => this.success = '', 3000);
    } catch {
      this.error = 'Error actualizando PIN';
    } finally {
      this.cdr.detectChanges();
    }
  }

  volver(): void { this.router.navigate(['/superadmin/dashboard']); }

  estadoBadgeClass(estado: string): string {
    if (estado === 'activo') return 'badge-activo';
    if (estado === 'suspendido') return 'badge-suspendido';
    return 'badge-inactivo';
  }

  diasClass(dias: number): string {
    if (dias < 0) return 'text-red';
    if (dias <= 5) return 'text-amber';
    return 'text-green';
  }

  get nombreAdmin(): string { return this.service.getNombre(); }
  logout(): void { this.service.logout(); }
}
