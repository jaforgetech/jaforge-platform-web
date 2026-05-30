import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PlanService, LimitesDto } from '../../core/services/plan.service';
import { TableState } from '../../shared/table/table-state';

type Tab = 'empresa' | 'plan' | 'sucursales' | 'cajeros' | 'usuarios' | 'cajas' | 'categorias' | 'tienda';

interface SucursalConfigDto { id: string; nombre: string; codigo?: string | null; direccion?: string | null; esPrincipal: boolean; esCentroDistribucion: boolean; esEcommerce: boolean; activo: boolean; createdAt?: string; updatedAt?: string | null; }
interface TiendaConfigDto { id?: number | null; slug?: string | null; sucursalId?: string | null; nombreTienda?: string | null; descripcion?: string | null; logoUrl?: string | null; bannerUrl?: string | null; colorPrimario: string; activa: boolean; whatsApp?: string | null; telefono?: string | null; email?: string | null; direccion?: string | null; }
interface CajeroConfigDto { id: string; nombre: string; activo: boolean; sucursalId?: string | null; sucursalNombre?: string | null; }
interface CajaConfigDto { id: string; nombre: string; activo: boolean; sucursalId?: string | null; sucursalNombre?: string | null; }
interface UsuarioConfigDto { id: string; nombre: string; email: string; rol: string; activo: boolean; sucursalId?: string | null; sucursalNombre?: string | null; }
interface CreateCajeroRequest { nombre: string; pin: string; sucursalId?: string | null; }
interface UsuarioForm { nombre: string; email: string; password: string; rol: string; activo: boolean; sucursalId?: string | null; }

@Component({
  selector: 'app-configuracion',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule,
    MatProgressSpinnerModule, MatSlideToggleModule],
  templateUrl: './configuracion.component.html',
  styleUrls: ['./configuracion.component.scss']
})
export class ConfiguracionComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private planService = inject(PlanService);
  private readonly API = environment.apiUrl;

  tab: Tab = 'empresa';
  loading = false;
  error = '';
  success = '';

  // Empresa
  empresa = {
    nombreNegocio: '', tipoNegocio: '',
    monedaSimbolo: 'Q', monedaNombre: 'Quetzal',
    impuestoPct: 0, costoFijo: 0,
    codigocorto: '',
    sucursalesActivas: false
  };

  // Plan
  limites: LimitesDto | null = null;

  // Sucursales
  sucursales: SucursalConfigDto[] = [];
  modalSucursal = false;
  sucursalEditando: SucursalConfigDto | null = null;
  formSucursal = { nombre: '', codigo: '', direccion: '', esCentroDistribucion: false, activo: true };

  // Cajeros
  cajeros: CajeroConfigDto[] = [];
  modalCajero = false;
  formCajero: CreateCajeroRequest = { nombre: '', pin: '' };
  modalPin = false;
  cajeroClave: CajeroConfigDto | null = null;
  nuevoPin = '';

  // Usuarios
  usuarios: UsuarioConfigDto[] = [];
  rolesUsuario = [
    { value: 'owner', label: 'Owner' },
    { value: 'admin', label: 'Administrador' },
    { value: 'supervisor', label: 'Supervisor' },
    { value: 'cajero', label: 'Cajero' },
  ];
  modalUsuario = false;
  usuarioEditando: UsuarioConfigDto | null = null;
  formUsuario: UsuarioForm = { nombre: '', email: '', password: '', rol: 'admin', activo: true };
  modalPassword = false;
  usuarioClave: UsuarioConfigDto | null = null;
  nuevaPassword = '';

  // Cajas
  cajas: CajaConfigDto[] = [];
  modalCaja = false;
  formCaja = { nombre: '', sucursalId: null as string | null };

  // Categorías productos
  categorias: { id: number; nombre: string; orden: number; createdAt?: string; updatedAt?: string | null }[] = [];
  nuevaCategoria = '';
  categoriasTable = new TableState<{ id: number; nombre: string; orden: number; createdAt?: string; updatedAt?: string | null }>([
    { key: 'nombre', label: 'Nombre' },
    { key: 'orden', label: 'Orden' },
    { key: 'createdAt', label: 'Creado', value: c => c.createdAt ?? '' },
    { key: 'updatedAt', label: 'Modificado', value: c => c.updatedAt ?? '' }
  ]);

  // Categorías inventario
  categoriasInv: { id: number; nombre: string; orden: number; createdAt?: string; updatedAt?: string | null }[] = [];
  nuevaCatInv = '';
  categoriasInvTable = new TableState<{ id: number; nombre: string; orden: number; createdAt?: string; updatedAt?: string | null }>([
    { key: 'nombre', label: 'Nombre' },
    { key: 'orden', label: 'Orden' },
    { key: 'createdAt', label: 'Creado', value: c => c.createdAt ?? '' },
    { key: 'updatedAt', label: 'Modificado', value: c => c.updatedAt ?? '' }
  ]);

  get categoriasOrdenadas() { return this.categoriasTable.sortRows(this.categorias); }
  get categoriasInvOrdenadas() { return this.categoriasInvTable.sortRows(this.categoriasInv); }

  // Tienda Online
  tiendaConfig: TiendaConfigDto = { colorPrimario: '#1a237e', activa: false };
  tiendaSaving = false;
  tiendaUrlBase = ''; // filled from window.location on load

  get tiendaUrl(): string {
    const slug = this.tiendaConfig.slug?.trim();
    if (!slug) return '';
    // Use the storefront domain or fallback to API host for preview
    return `https://tienda.vendeapp.com/${slug}`;
  }

  async ngOnInit() {
    await Promise.all([this.cargarEmpresa(), this.cargarLimites()]);
  }

  async cargarEmpresa() {
    this.loading = true;
    try {
      const data: any = await firstValueFrom(this.http.get(`${this.API}/configuracion`));
      this.empresa = {
        nombreNegocio: data.nombreNegocio ?? '',
        tipoNegocio:   data.tipoNegocio ?? '',
        monedaSimbolo: data.monedaSimbolo ?? 'Q',
        monedaNombre:  data.monedaNombre ?? 'Quetzal',
        impuestoPct:   data.impuestoPct ?? 0,
        costoFijo:     data.costoFijo ?? 0,
        codigocorto:   data.codigoCorto ?? '',
        sucursalesActivas: data.sucursalesActivas ?? false,
      };
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando configuracion'); }
    finally { this.loading = false; this.cdr.detectChanges(); }
  }

  async cargarLimites() {
    try {
      this.limites = await this.planService.getLimites();
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.error || this.getErrorMessage(e, 'Error cargando limites del plan'); }
  }

  async guardarEmpresa() {
    try {
      await firstValueFrom(this.http.put(`${this.API}/configuracion`, this.empresa));
      this.success = 'Configuración guardada';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error guardando'); }
  }

  async setTab(t: Tab) {
    this.tab = t;
    this.error = '';
    if (t === 'cajeros' && this.cajeros.length === 0) await this.cargarCajeros();
    if (t === 'usuarios' && this.usuarios.length === 0) await this.cargarUsuarios();
    if (t === 'cajas' && this.cajas.length === 0) await this.cargarCajas();
    if (t === 'sucursales' && this.sucursales.length === 0) await this.cargarSucursales();
    if (t === 'categorias' && this.categorias.length === 0) await this.cargarCategorias();
    if (t === 'tienda') await this.cargarTienda();
    this.cdr.detectChanges();
  }

  getPlanNombre(): string { return this.planService.getNombrePlan(this.limites?.plan ?? ''); }
  getPlanColor(): string { return this.planService.getPlanColor(this.limites?.plan ?? ''); }
  getPlanEmoji(): string { return this.planService.getPlanEmoji(this.limites?.plan ?? ''); }

  getPorcentaje(usado: number, max: number): number {
    if (max === -1) return 0;
    return Math.min(100, Math.round((usado / max) * 100));
  }

  getDisponible(usado: number, max: number): string {
    if (max === -1) return 'Ilimitado';
    return `${Math.max(0, max - usado)} disponibles`;
  }

  getUsoTexto(usado: number, max: number): string {
    if (max === -1) return `${usado} usados / ilimitado`;
    return `${usado} usados de ${max}`;
  }

  isLimiteAlcanzado(usado: number, max: number): boolean {
    return max !== -1 && usado >= max;
  }

  getBarColor(pct: number): string {
    if (pct >= 100) return '#dc2626';
    if (pct >= 75) return '#d97706';
    return '#16a34a';
  }

  get cajasLimitAlcanzado(): boolean { return !!this.limites?.cajasLimitAlcanzado; }
  get cajerosLimitAlcanzado(): boolean { return !!this.limites?.cajerosLimitAlcanzado; }
  get sucursalesHabilitadasPorPlan(): boolean { return !!this.limites?.sucursalesHabilitadas; }
  get sucursalesLimitAlcanzado(): boolean { return !!this.limites?.sucursalesLimitAlcanzado; }
  get usaSucursales(): boolean { return this.sucursalesHabilitadasPorPlan && this.empresa.sucursalesActivas; }

  async cargarSucursales() {
    try {
      this.sucursales = await firstValueFrom(this.http.get<SucursalConfigDto[]>(`${this.API}/configuracion/sucursales`));
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando sucursales'); }
    this.cdr.detectChanges();
  }

  abrirNuevaSucursal(): void {
    this.sucursalEditando = null;
    this.formSucursal = { nombre: '', codigo: '', direccion: '', esCentroDistribucion: false, activo: true };
    this.modalSucursal = true;
  }

  abrirEditarSucursal(s: SucursalConfigDto): void {
    this.sucursalEditando = s;
    this.formSucursal = {
      nombre: s.nombre,
      codigo: s.codigo ?? '',
      direccion: s.direccion ?? '',
      esCentroDistribucion: s.esCentroDistribucion,
      activo: s.activo
    };
    this.modalSucursal = true;
  }

  async guardarSucursal(): Promise<void> {
    if (!this.formSucursal.nombre.trim()) return;
    try {
      const body = {
        nombre: this.formSucursal.nombre,
        codigo: this.formSucursal.codigo,
        direccion: this.formSucursal.direccion,
        esCentroDistribucion: this.formSucursal.esCentroDistribucion,
        activo: this.formSucursal.activo
      };
      if (this.sucursalEditando) {
        const actualizada = await firstValueFrom(this.http.put<SucursalConfigDto>(`${this.API}/configuracion/sucursales/${this.sucursalEditando.id}`, body));
        this.sucursales = this.sucursales.map(s => s.id === actualizada.id ? actualizada : s);
      } else {
        const creada = await firstValueFrom(this.http.post<SucursalConfigDto>(`${this.API}/configuracion/sucursales`, body));
        this.sucursales = [...this.sucursales, creada];
      }
      this.modalSucursal = false;
      await this.cargarLimites();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error guardando sucursal'); }
    this.cdr.detectChanges();
  }

  sucursalLabel(id?: string | null): string {
    return this.sucursales.find(s => s.id === id)?.nombre ?? 'Sin sucursal';
  }

  usuarioEditandoCuentaComoCajero(): boolean {
    return !!this.usuarioEditando && this.usuarioEditando.activo && this.usuarioEditando.rol === 'cajero';
  }

  usuarioCajeroBloqueadoPorPlan(): boolean {
    return this.formUsuario.rol === 'cajero'
      && this.formUsuario.activo
      && this.cajerosLimitAlcanzado
      && !this.usuarioEditandoCuentaComoCajero();
  }

  // Cajeros
  async cargarCajeros() {
    try {
      if (this.usaSucursales && this.sucursales.length === 0) await this.cargarSucursales();
      this.cajeros = await firstValueFrom(this.http.get<CajeroConfigDto[]>(`${this.API}/configuracion/cajeros`));
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando cajeros'); }
    this.cdr.detectChanges();
  }

  async crearCajero() {
    if (!this.formCajero.nombre.trim() || this.formCajero.pin.length < 4) return;
    try {
      const c = await firstValueFrom(this.http.post<CajeroConfigDto>(`${this.API}/configuracion/cajeros`, this.formCajero));
      this.cajeros.push(c);
      this.modalCajero = false;
      this.formCajero = { nombre: '', pin: '', sucursalId: null };
      await this.cargarLimites();
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error creando cajero');
      this.cdr.detectChanges();
    }
  }

  abrirCambiarPin(cajero: CajeroConfigDto): void {
    this.cajeroClave = cajero;
    this.nuevoPin = '';
    this.modalPin = true;
    this.cdr.detectChanges();
  }

  async cambiarPinCajero(): Promise<void> {
    if (!this.cajeroClave || this.nuevoPin.length < 4) return;
    try {
      await firstValueFrom(this.http.patch(`${this.API}/configuracion/cajeros/${this.cajeroClave.id}/pin`, {
        pin: this.nuevoPin
      }));
      this.success = 'PIN actualizado';
      this.modalPin = false;
      this.cajeroClave = null;
      this.nuevoPin = '';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error actualizando PIN');
      this.cdr.detectChanges();
    }
  }

  async eliminarCajero(id: string) {
    if (!confirm('¿Eliminar cajero?')) return;
    try {
      await firstValueFrom(this.http.delete(`${this.API}/configuracion/cajeros/${id}`));
      this.cajeros = this.cajeros.filter(c => c.id !== id);
      await this.cargarLimites();
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error eliminando cajero'); }
  }

  async cargarUsuarios() {
    try {
      if (this.usaSucursales && this.sucursales.length === 0) await this.cargarSucursales();
      this.usuarios = await firstValueFrom(this.http.get<UsuarioConfigDto[]>(`${this.API}/configuracion/usuarios`));
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando usuarios'); }
    this.cdr.detectChanges();
  }

  abrirNuevoUsuario(): void {
    this.usuarioEditando = null;
    this.formUsuario = { nombre: '', email: '', password: '', rol: 'admin', activo: true, sucursalId: null };
    this.modalUsuario = true;
    this.cdr.detectChanges();
  }

  abrirEditarUsuario(usuario: UsuarioConfigDto): void {
    this.usuarioEditando = usuario;
    this.formUsuario = {
      nombre: usuario.nombre,
      email: usuario.email,
      password: '',
      rol: usuario.rol,
      activo: usuario.activo,
      sucursalId: usuario.sucursalId ?? null
    };
    this.modalUsuario = true;
    this.cdr.detectChanges();
  }

  async guardarUsuario(): Promise<void> {
    if (!this.formUsuario.nombre.trim() || !this.formUsuario.email.trim()) return;
    if (!this.usuarioEditando && this.formUsuario.password.length < 6) return;
    if (!this.puedeGuardarUsuario()) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      return;
    }

    try {
      if (this.usuarioEditando) {
        const actualizado = await firstValueFrom(this.http.put<UsuarioConfigDto>(
          `${this.API}/configuracion/usuarios/${this.usuarioEditando.id}`,
          {
            nombre: this.formUsuario.nombre,
            email: this.formUsuario.email,
            rol: this.formUsuario.rol,
            activo: this.formUsuario.activo,
            sucursalId: this.formUsuario.rol === 'owner' ? null : this.formUsuario.sucursalId
          }
        ));
        this.usuarios = this.usuarios.map(u => u.id === actualizado.id ? actualizado : u);
        this.success = 'Usuario actualizado';
      } else {
        const creado = await firstValueFrom(this.http.post<UsuarioConfigDto>(
          `${this.API}/configuracion/usuarios`,
          this.formUsuario
        ));
        this.usuarios = [...this.usuarios, creado];
        this.success = 'Usuario creado';
      }

      this.modalUsuario = false;
      this.usuarioEditando = null;
      this.formUsuario = { nombre: '', email: '', password: '', rol: 'admin', activo: true, sucursalId: null };
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error guardando usuario');
      this.cdr.detectChanges();
    }
  }

  async cambiarEstadoUsuario(usuario: UsuarioConfigDto): Promise<void> {
    if (usuario.activo && usuario.rol === 'owner' && this.ownersActivos() <= 1) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      this.cdr.detectChanges();
      return;
    }
    try {
      const actualizado = await firstValueFrom(this.http.put<UsuarioConfigDto>(
        `${this.API}/configuracion/usuarios/${usuario.id}`,
        { activo: !usuario.activo }
      ));
      this.usuarios = this.usuarios.map(u => u.id === actualizado.id ? actualizado : u);
      this.success = actualizado.activo ? 'Usuario activado' : 'Usuario suspendido';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error cambiando estado del usuario');
      this.cdr.detectChanges();
    }
  }

  async eliminarUsuario(usuario: UsuarioConfigDto): Promise<void> {
    if (!confirm(`Suspender usuario ${usuario.nombre}?`)) return;
    if (usuario.activo && usuario.rol === 'owner' && this.ownersActivos() <= 1) {
      this.error = 'La empresa debe conservar al menos un owner activo';
      this.cdr.detectChanges();
      return;
    }
    try {
      await firstValueFrom(this.http.delete(`${this.API}/configuracion/usuarios/${usuario.id}`));
      this.usuarios = this.usuarios.map(u => u.id === usuario.id ? { ...u, activo: false } : u);
      this.success = 'Usuario suspendido';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error suspendiendo usuario');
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
    if (this.usuarioCajeroBloqueadoPorPlan()) return false;
    if (!this.esUltimoOwnerEditado()) return true;
    return this.formUsuario.rol === 'owner' && this.formUsuario.activo;
  }

  abrirCambiarPassword(usuario: UsuarioConfigDto): void {
    this.usuarioClave = usuario;
    this.nuevaPassword = '';
    this.modalPassword = true;
    this.cdr.detectChanges();
  }

  async cambiarPasswordUsuario(): Promise<void> {
    if (!this.usuarioClave || this.nuevaPassword.length < 6) return;
    try {
      await firstValueFrom(this.http.patch(`${this.API}/configuracion/usuarios/${this.usuarioClave.id}/password`, {
        password: this.nuevaPassword
      }));
      this.success = 'Contraseña actualizada';
      this.modalPassword = false;
      this.usuarioClave = null;
      this.nuevaPassword = '';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error actualizando contraseña');
      this.cdr.detectChanges();
    }
  }

  // Cajas
  async cargarCajas() {
    try {
      if (this.usaSucursales && this.sucursales.length === 0) await this.cargarSucursales();
      this.cajas = await firstValueFrom(this.http.get<CajaConfigDto[]>(`${this.API}/configuracion/cajas`));
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando cajas'); }
    this.cdr.detectChanges();
  }

  async crearCaja() {
    if (!this.formCaja.nombre.trim()) return;
    try {
      const c = await firstValueFrom(this.http.post<CajaConfigDto>(`${this.API}/configuracion/cajas`, this.formCaja));
      this.cajas.push(c);
      this.modalCaja = false;
      this.formCaja = { nombre: '', sucursalId: null };
      await this.cargarLimites();
      this.cdr.detectChanges();
    } catch (e: any) {
      this.error = this.getErrorMessage(e, 'Error creando caja');
      this.cdr.detectChanges();
    }
  }

  async eliminarCaja(id: string) {
    if (!confirm('¿Eliminar caja?')) return;
    try {
      await firstValueFrom(this.http.delete(`${this.API}/configuracion/cajas/${id}`));
      this.cajas = this.cajas.filter(c => c.id !== id);
      await this.cargarLimites();
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error eliminando caja'); }
  }

  // Categorías productos
  async cargarCategorias() {
    try {
      this.categorias = await firstValueFrom(this.http.get<any[]>(`${this.API}/categorias`));
      this.categoriasInv = await firstValueFrom(this.http.get<any[]>(`${this.API}/inventario/categorias`));
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando categorias'); }
    this.cdr.detectChanges();
  }

  async agregarCategoria() {
    if (!this.nuevaCategoria.trim()) return;
    try {
      const c = await firstValueFrom(this.http.post<any>(`${this.API}/categorias`,
        JSON.stringify(this.nuevaCategoria), { headers: { 'Content-Type': 'application/json' } }));
      this.categorias.push(c);
      this.nuevaCategoria = '';
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error creando categoria'); }
  }

  async eliminarCategoria(id: number) {
    if (!confirm('¿Eliminar categoría?')) return;
    try {
      await firstValueFrom(this.http.delete(`${this.API}/categorias/${id}`));
      this.categorias = this.categorias.filter(c => c.id !== id);
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error eliminando categoria'); }
  }

  async agregarCatInv() {
    if (!this.nuevaCatInv.trim()) return;
    try {
      const c = await firstValueFrom(this.http.post<any>(`${this.API}/inventario/categorias`,
        JSON.stringify(this.nuevaCatInv), { headers: { 'Content-Type': 'application/json' } }));
      this.categoriasInv.push(c);
      this.nuevaCatInv = '';
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error creando categoria'); }
  }

  async eliminarCatInv(id: number) {
    if (!confirm('¿Eliminar categoría?')) return;
    try {
      await firstValueFrom(this.http.delete(`${this.API}/inventario/categorias/${id}`));
      this.categoriasInv = this.categoriasInv.filter(c => c.id !== id);
      this.cdr.detectChanges();
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error eliminando categoria'); }
  }

  // Tienda Online
  async cargarTienda(): Promise<void> {
    try {
      if (this.sucursales.length === 0) await this.cargarSucursales();
      const data = await firstValueFrom(this.http.get<TiendaConfigDto>(`${this.API}/tienda/admin/config`));
      this.tiendaConfig = {
        id: data.id,
        slug: data.slug ?? '',
        sucursalId: data.sucursalId ?? null,
        nombreTienda: data.nombreTienda ?? '',
        descripcion: data.descripcion ?? '',
        logoUrl: data.logoUrl ?? '',
        bannerUrl: data.bannerUrl ?? '',
        colorPrimario: data.colorPrimario ?? '#1a237e',
        activa: data.activa ?? false,
        whatsApp: data.whatsApp ?? '',
        telefono: data.telefono ?? '',
        email: data.email ?? '',
        direccion: data.direccion ?? ''
      };
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error cargando config de tienda'); }
    this.cdr.detectChanges();
  }

  async guardarTienda(): Promise<void> {
    if (!this.tiendaConfig.slug?.trim()) { this.error = 'El slug es requerido'; return; }
    if (!this.tiendaConfig.sucursalId) { this.error = 'Selecciona una sucursal ecommerce'; return; }
    if (!this.tiendaConfig.nombreTienda?.trim()) { this.error = 'El nombre de la tienda es requerido'; return; }

    this.tiendaSaving = true;
    try {
      const data = await firstValueFrom(this.http.put<TiendaConfigDto>(`${this.API}/tienda/admin/config`, {
        slug: this.tiendaConfig.slug,
        sucursalId: this.tiendaConfig.sucursalId,
        nombreTienda: this.tiendaConfig.nombreTienda,
        descripcion: this.tiendaConfig.descripcion,
        logoUrl: this.tiendaConfig.logoUrl,
        bannerUrl: this.tiendaConfig.bannerUrl,
        colorPrimario: this.tiendaConfig.colorPrimario || '#1a237e',
        activa: this.tiendaConfig.activa,
        whatsApp: this.tiendaConfig.whatsApp,
        telefono: this.tiendaConfig.telefono,
        email: this.tiendaConfig.email,
        direccion: this.tiendaConfig.direccion
      }));
      this.tiendaConfig = { ...data };
      // Refresh sucursales so esEcommerce flag reflects
      await this.cargarSucursales();
      this.success = 'Tienda online guardada';
      setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
    } catch (e: any) { this.error = this.getErrorMessage(e, 'Error guardando tienda'); }
    finally { this.tiendaSaving = false; this.cdr.detectChanges(); }
  }

  private getErrorMessage(e: any, fallback: string): string {
    if (e?.error?.code === 'TENANT_SUSPENDED') {
      return e.error.message ?? e.error.error ?? 'Esta empresa se encuentra suspendida. Contacta a soporte para reactivar el servicio.';
    }
    if (e?.error?.code === 'TENANT_REQUIRED') {
      return e.error.message ?? e.error.error ?? 'Selecciona una empresa para continuar.';
    }
    return e?.error?.message ?? e?.error?.error ?? fallback;
  }
}
