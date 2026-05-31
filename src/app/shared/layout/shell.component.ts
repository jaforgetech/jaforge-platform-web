import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { BottomNavComponent } from './bottom-nav.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, BottomNavComponent],
  template: `
    <div class="app-shell">
      <!-- Sidebar: visible solo en desktop (≥ 768px) -->
      <app-sidebar class="shell-sidebar" />

      <main class="app-main">
        <div class="page-content">
          <router-outlet />
        </div>
      </main>
    </div>

    <!-- Bottom nav: visible solo en móvil (< 768px) -->
    <app-bottom-nav class="shell-bottom-nav" />
  `
})
export class ShellComponent {}
