import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  /** Drawer lateral abierto en móvil browser */
  mobileDrawerOpen = signal(false);

  openDrawer()  { this.mobileDrawerOpen.set(true); }
  closeDrawer() { this.mobileDrawerOpen.set(false); }
  toggleDrawer() { this.mobileDrawerOpen.update(v => !v); }
}
