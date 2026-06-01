import { Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SucursalService } from '../../core/services/sucursal.service';
import { PlanService } from '../../core/services/plan.service';
import { LayoutService } from '../../core/services/layout.service';
import { environment } from '../../../environments/environment';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  roles?: string[];
  dividerAfter?: boolean;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, MatIconModule, MatTooltipModule],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss']
})
export class SidebarComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  sucursalService = inject(SucursalService);
  planService = inject(PlanService);
  layout = inject(LayoutService);
  private http = inject(HttpClient);
  private readonly API = environment.apiUrl;

  collapsed = signal(false);
  switcherAbierto = signal(false);
  pedidosPendientes = signal(0);
  trasladosPendientes = signal(0);
  private readonly refreshTrasladosPendientes = () => void this.cargarTrasladosPendientes();
  private readonly refreshPorCambioSucursal = () => {
    void this.cargarTrasladosPendientes();
    void this.cargarPedidosPendientes();
  };

  navItems: NavItem[] = [
    { label: 'Dashboard',       icon: 'dashboard',       route: '/dashboard', roles: ['owner','admin','supervisor'] },
    { label: 'Caja (POS)',      icon: 'point_of_sale',   route: '/caja', roles: ['owner','admin','supervisor','cajero'], dividerAfter: true },
    { label: 'Productos',       icon: 'inventory',       route: '/productos', roles: ['owner','admin','supervisor'] },
    { label: 'Inventario',      icon: 'warehouse',       route: '/inventario', roles: ['owner','admin','supervisor'] },
    { label: 'Traslados',       icon: 'swap_horiz',      route: '/traslados', roles: ['owner','admin','supervisor'] },
    { label: 'Proveedores',     icon: 'local_shipping',  route: '/proveedores', roles: ['owner','admin'] },
    { label: 'Compras',         icon: 'shopping_cart',   route: '/ordenes-compra', roles: ['owner','admin','supervisor'], dividerAfter: true },
    { label: 'Reportes',        icon: 'bar_chart',       route: '/reportes', roles: ['owner','admin'] },
    { label: 'Carga Masiva',    icon: 'upload_file',     route: '/carga-masiva', roles: ['owner','admin'] },
    { label: 'Pedidos Online',  icon: 'storefront',      route: '/pedidos-online', roles: ['owner','admin'] },
    { label: 'Repartidores',   icon: 'delivery_dining', route: '/repartidores',   roles: ['owner','admin'], dividerAfter: true },
    { label: 'Configuración',   icon: 'settings',        route: '/configuracion', roles: ['owner','admin'] },
  ];

  get visibleItems(): NavItem[] {
    const rol = this.auth.currentUser()?.rol ?? '';
    return this.navItems.filter(item =>
      (!item.roles || item.roles.includes(rol)) &&
      (item.route !== '/traslados' || !!this.planService.limites()?.sucursalesHabilitadas)
    );
  }

  get mostrarSwitcher(): boolean {
    const rol = this.auth.currentUser()?.rol ?? '';
    return (rol === 'owner' || rol === 'admin') &&
           this.sucursalService.sucursales().length > 1 &&
           !this.sucursalService.sucursalFija();
  }

  async ngOnInit(): Promise<void> {
    window.addEventListener('vendeapp:traslados-pendientes-changed', this.refreshTrasladosPendientes);
    window.addEventListener('vendeapp:sucursal-changed', this.refreshPorCambioSucursal);
    const rol = this.auth.currentUser()?.rol ?? '';
    if (rol === 'owner' || rol === 'admin' || rol === 'supervisor') {
      await this.planService.getLimites();
      await this.sucursalService.cargar();
      await this.cargarTrasladosPendientes();
    }
    if (rol === 'owner' || rol === 'admin') {
      await this.cargarPedidosPendientes();
    }
  }

  ngOnDestroy(): void {
    window.removeEventListener('vendeapp:traslados-pendientes-changed', this.refreshTrasladosPendientes);
    window.removeEventListener('vendeapp:sucursal-changed', this.refreshPorCambioSucursal);
  }

  async cargarPedidosPendientes(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{ total: number }>(`${this.API}/tienda/admin/pedidos`, {
          params: { estado: 'pendiente', pagina: '1', porPagina: '1' }
        })
      );
      this.pedidosPendientes.set(res.total);
    } catch { /* tienda no configurada aún — ignorar */ }
  }

  async cargarTrasladosPendientes(): Promise<void> {
    if (!this.planService.limites()?.sucursalesHabilitadas) {
      this.trasladosPendientes.set(0);
      return;
    }

    const sucursalId = this.sucursalService.sucursalActiva()?.id;
    if (!sucursalId) {
      this.trasladosPendientes.set(0);
      return;
    }

    try {
      const res = await firstValueFrom(
        this.http.get<any[]>(`${this.API}/traslados/pendientes-recepcion`, {
          params: { sucursalId }
        })
      );
      this.trasladosPendientes.set(res.length);
    } catch {
      this.trasladosPendientes.set(0);
    }
  }

  seleccionarSucursal(s: any): void {
    this.sucursalService.setSucursal(s);
    this.switcherAbierto.set(false);
  }

  toggle(): void {
    this.collapsed.update(v => !v);
  }
}
