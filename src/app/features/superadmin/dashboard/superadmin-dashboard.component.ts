import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { SuperAdminService, TenantResumenDto } from '../../../core/services/superadmin.service';
import { PlanDto, PlanService } from '../../../core/services/plan.service';
import { ChangeDetectorRef } from '@angular/core';
@Component({
  selector: 'app-superadmin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatProgressSpinnerModule],
  templateUrl: './superadmin-dashboard.component.html',
styleUrls: ['../superadmin.scss']

})
export class SuperAdminDashboardComponent implements OnInit {
  private service = inject(SuperAdminService);
  private planService = inject(PlanService);
  private router  = inject(Router);
private cdr = inject(ChangeDetectorRef);
  loading = true;
  error = '';
  empresas: TenantResumenDto[] = [];
  planes: PlanDto[] = [];
  busqueda = '';
  filtroEstado = 'todos';
  modalCrear = false;

  formCrear = {
    nombreEmpresa: '', tipoNegocio: 'tienda', monedaSimbolo: 'Q',
    nombreAdmin: '', email: '', password: '',
    planId: null as number | null, montoPlan: 0, fechaProximoPago: ''
  };
  creando = false;
  errorCrear = '';

  get empresasFiltradas(): TenantResumenDto[] {
    return this.empresas.filter(e => {
      const b = !this.busqueda ||
        e.nombre.toLowerCase().includes(this.busqueda.toLowerCase()) ||
        e.codigoCorto.toLowerCase().includes(this.busqueda.toLowerCase());
      const s = this.filtroEstado === 'todos' || e.estado === this.filtroEstado;
      return b && s;
    });
  }

  get totalActivas(): number { return this.empresas.filter(e => e.estado === 'activo').length; }
  get totalInactivas(): number { return this.empresas.filter(e => e.estado !== 'activo').length; }
  get porVencer(): number { return this.empresas.filter(e => e.diasParaVencer <= 5 && e.diasParaVencer >= 0).length; }
  get vencidas(): number { return this.empresas.filter(e => e.diasParaVencer < 0).length; }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

async cargar(): Promise<void> {
  this.loading = true;
  try {
    const [empresas, planes] = await Promise.all([
      this.service.getEmpresas(),
      this.planService.getPlanes()
    ]);
    this.empresas = empresas;
    this.planes = planes;
    this.formCrear.planId ??= this.planes.find(p => p.nombre === 'basico')?.id ?? null;
  } catch(e) { 
    console.error('Error:', e);
    this.error = 'Error cargando empresas'; 
  } finally { 
    this.loading = false;
    this.cdr.detectChanges();  // ← AGREGAR
  }

}

  onPlanCrearChange(planId: number | null): void {
    const plan = this.planes.find(p => p.id === planId);
    this.formCrear.montoPlan = plan?.precio ?? 0;
  }

  verDetalle(id: string): void {
    this.router.navigate(['/superadmin/empresas', id]);
  }

  async cambiarEstado(empresa: TenantResumenDto, estado: string): Promise<void> {
    try {
      const actualizada = await this.service.updateEmpresa(empresa.id, { estado });
      Object.assign(empresa, {
        ...actualizada,
        estado: actualizada.estado ?? estado,
        activo: (actualizada.estado ?? estado) === 'activo'
      });
      this.cdr.detectChanges();
    } catch {
      this.error = 'Error actualizando estado';
      this.cdr.detectChanges();
    }
  }

  async eliminar(empresa: TenantResumenDto): Promise<void> {
    if (!confirm(`¿Inactivar "${empresa.nombre}"? Los datos se conservarán.`)) return;
    await this.cambiarEstado(empresa, 'inactivo');
  }

  async crearEmpresa(): Promise<void> {
    this.creando = true;
    this.errorCrear = '';
    try {
      const nueva = await this.service.createEmpresa({
        ...this.formCrear,
        montoPlan: this.planes.find(p => p.id === this.formCrear.planId)?.precio ?? this.formCrear.montoPlan,
        fechaProximoPago: this.formCrear.fechaProximoPago || null
      });
      this.router.navigate(['/superadmin/empresas', nueva.id]);
    } catch (e: any) {
      this.errorCrear = e?.error?.message ?? 'Error creando empresa';
    } finally {
      this.creando = false;
      this.cdr.detectChanges();
    }
  }

  estadoBadgeClass(estado: string): string {
    if (estado === 'activo') return 'badge-activo';
    if (estado === 'suspendido') return 'badge-suspendido';
    return 'badge-inactivo';
  }

  planLabel(nombre: string | null | undefined): string {
    const map: Record<string, string> = { basico: 'Básico', estandar: 'Estándar', pro: 'Pro', enterprise: 'Enterprise' };
    return map[nombre ?? ''] ?? 'Sin plan';
  }
  planEmoji(nombre: string | null | undefined): string {
    const map: Record<string, string> = { basico: '🌱', estandar: '⭐', pro: '🚀', enterprise: '🏆' };
    return map[nombre ?? ''] ?? '📦';
  }
  planColor(nombre: string | null | undefined): string {
    const map: Record<string, string> = { basico: '#6b7280', estandar: '#2563eb', pro: '#7c3aed', enterprise: '#d97706' };
    return map[nombre ?? ''] ?? '#6b7280';
  }
  planBgColor(nombre: string | null | undefined): string {
    const map: Record<string, string> = { basico: '#f3f4f6', estandar: '#dbeafe', pro: '#ede9fe', enterprise: '#fef3c7' };
    return map[nombre ?? ''] ?? '#f3f4f6';
  }

  diasClass(dias: number): string {
    if (dias < 0) return 'text-red';
    if (dias <= 5) return 'text-amber';
    return 'text-green';
  }

  logout(): void { this.service.logout(); }
  get nombreAdmin(): string { return this.service.getNombre(); }
}
