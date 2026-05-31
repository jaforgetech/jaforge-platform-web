import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { SidebarComponent } from './sidebar.component';
import { BottomNavComponent } from './bottom-nav.component';
import { LayoutService } from '../../core/services/layout.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, MatIconModule, SidebarComponent, BottomNavComponent],
  template: `
    <!-- Header móvil: hamburger + título (solo en browser < 768px) -->
    <header class="mobile-header">
      <button class="mobile-menu-btn" type="button" (click)="layout.toggleDrawer()">
        <mat-icon>{{ layout.mobileDrawerOpen() ? 'close' : 'menu' }}</mat-icon>
      </button>
      <span class="mobile-title">VendeApp</span>
    </header>

    <!-- Backdrop (cierra drawer al tocar fuera) -->
    <div class="drawer-backdrop"
         *ngIf="layout.mobileDrawerOpen()"
         (click)="layout.closeDrawer()">
    </div>

    <div class="app-shell">
      <!-- Sidebar: desktop normal / móvil como drawer overlay -->
      <app-sidebar class="shell-sidebar" />

      <main class="app-main">
        <div class="page-content">
          <router-outlet />
        </div>
      </main>
    </div>

    <!-- Bottom nav: solo en PWA standalone móvil -->
    <app-bottom-nav class="shell-bottom-nav" />
  `
})
export class ShellComponent {
  layout = inject(LayoutService);
}
