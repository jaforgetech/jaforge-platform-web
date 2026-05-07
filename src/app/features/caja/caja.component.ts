import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-caja',
  standalone: true,
  imports: [CommonModule],
  template: `<div style="padding:40px"><h1>💵 Caja</h1><p>Próximamente</p></div>`
})
export class CajaComponent {}
