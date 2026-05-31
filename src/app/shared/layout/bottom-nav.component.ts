import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';

interface BottomNavItem {
  label: string;
  icon: string;
  route: string;
  roles?: string[];
}

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, MatIconModule],
  template: `
    <nav class="bottom-nav">
      <ng-container *ngFor="let item of visibleItems">
        <a class="bottom-nav-item"
           [routerLink]="item.route"
           routerLinkActive="active">
          <mat-icon>{{ item.icon }}</mat-icon>
          <span>{{ item.label }}</span>
        </a>
      </ng-container>
    </nav>
  `,
  styles: [`
    .bottom-nav {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      height: 60px;
      background: var(--color-primary);
      display: flex;
      align-items: stretch;
      z-index: 200;
      box-shadow: 0 -2px 8px rgba(0,0,0,.2);
      padding-bottom: env(safe-area-inset-bottom);
    }

    .bottom-nav-item {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      color: rgba(255,255,255,.6);
      text-decoration: none;
      font-size: .65rem;
      font-weight: 500;
      transition: color .15s, background .15s;
      padding: 4px 0;
      -webkit-tap-highlight-color: transparent;

      mat-icon {
        font-size: 22px;
        width: 22px;
        height: 22px;
        line-height: 22px;
      }

      span {
        line-height: 1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 60px;
        text-align: center;
      }

      &:hover, &.active {
        color: white;
        background: rgba(255,255,255,.1);
      }

      &.active {
        mat-icon { color: #90caf9; }
        span     { color: #90caf9; font-weight: 700; }
      }
    }
  `]
})
export class BottomNavComponent {
  auth = inject(AuthService);

  private readonly ALL_ITEMS: BottomNavItem[] = [
    { label: 'Dashboard',  icon: 'dashboard',      route: '/dashboard',       roles: ['owner','admin','supervisor'] },
    { label: 'Caja',       icon: 'point_of_sale',   route: '/caja',            roles: ['owner','admin','supervisor','cajero'] },
    { label: 'Productos',  icon: 'inventory',       route: '/productos',       roles: ['owner','admin','supervisor'] },
    { label: 'Inventario', icon: 'warehouse',       route: '/inventario',      roles: ['owner','admin','supervisor'] },
    { label: 'Más',        icon: 'menu',            route: '/configuracion',   roles: ['owner','admin'] },
  ];

  get visibleItems(): BottomNavItem[] {
    const rol = this.auth.currentUser()?.rol ?? '';
    return this.ALL_ITEMS.filter(i => !i.roles || i.roles.includes(rol));
  }
}
