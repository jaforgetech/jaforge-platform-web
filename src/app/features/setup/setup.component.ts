import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

// SheetJS se carga desde CDN en index.html
declare const XLSX: any;

interface CategoriaRow  { nombre: string; orden: number; _error?: string; }
interface ProductoRow   {
  sku: string; nombre: string; categoria: string;
  precio: number; costo: number; unidad: string;
  descripcion: string; stockInicial: number; stockMinimo: number;
  _error?: string; _row: number;
}
interface InventarioRow {
  nombre: string; categoria: string; stock: number;
  stockMinimo: number; unidad: string; costoUnitario: number;
  _error?: string; _row: number;
}
interface ProveedorRow  {
  nombre: string; contacto: string; telefono: string;
  email: string; direccion: string; notas: string;
  _error?: string; _row: number;
}
interface CajaRow       { nombre: string; _error?: string; _row: number; }

interface ImportResult {
  categoriasCreadas: number; productosCreados: number;
  inventariosCreados: number; proveedoresCreados: number;
  cajasCreadas: number; errores: string[];
}

type Step    = 1 | 2 | 3 | 4;
type TabName = 'categorias' | 'productos' | 'inventario' | 'proveedores' | 'cajas';

@Component({
  selector: 'app-setup',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule],
  template: `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-icon"><mat-icon>upload_file</mat-icon></div>
        <div>
          <h1>Carga Masiva</h1>
          <div class="page-sub">Importa categorías, productos, inventario, proveedores y cajas desde Excel</div>
        </div>
      </div>
    </div>

    <div class="wizard-wrap">

      <!-- ── Indicador de pasos ── -->
      <div class="wiz-steps">
        <div class="wiz-step" [class.active]="step() >= 1" [class.done]="step() > 1">
          <div class="wiz-dot">
            <mat-icon *ngIf="step() > 1">check</mat-icon>
            <span *ngIf="step() <= 1">1</span>
          </div>
          <span class="wiz-label">Plantilla</span>
        </div>
        <div class="wiz-line" [class.done]="step() > 1"></div>
        <div class="wiz-step" [class.active]="step() >= 2" [class.done]="step() > 2">
          <div class="wiz-dot">
            <mat-icon *ngIf="step() > 2">check</mat-icon>
            <span *ngIf="step() <= 2">2</span>
          </div>
          <span class="wiz-label">Subir y revisar</span>
        </div>
        <div class="wiz-line" [class.done]="step() > 2"></div>
        <div class="wiz-step" [class.active]="step() >= 3" [class.done]="step() > 3">
          <div class="wiz-dot">
            <mat-icon *ngIf="step() > 3">check</mat-icon>
            <span *ngIf="step() <= 3">3</span>
          </div>
          <span class="wiz-label">Importar</span>
        </div>
        <div class="wiz-line" [class.done]="step() > 3"></div>
        <div class="wiz-step" [class.active]="step() >= 4">
          <div class="wiz-dot"><span>4</span></div>
          <span class="wiz-label">Resultado</span>
        </div>
      </div>

      <!-- ══════════════════════════════════════════
           PASO 1 — Descargar plantilla
           ══════════════════════════════════════════ -->
      <div *ngIf="step() === 1" class="wiz-body">
        <div class="step-intro">
          <div class="step-icon-big"><mat-icon>table_view</mat-icon></div>
          <h2>Descarga la plantilla Excel</h2>
          <p>Llena cada hoja con tus datos y súbela en el siguiente paso.</p>
        </div>

        <div class="info-grid">
          <div class="info-box">
            <mat-icon>category</mat-icon>
            <div><strong>Categorías</strong><span>Agrupa tus productos (Bebidas, Alimentos…)</span></div>
          </div>
          <div class="info-box">
            <mat-icon>inventory_2</mat-icon>
            <div><strong>Productos</strong><span>SKU, precio, costo y stock inicial</span></div>
          </div>
          <div class="info-box">
            <mat-icon>warehouse</mat-icon>
            <div><strong>Inventario</strong><span>Ítems de bodega sin vínculo a producto</span></div>
          </div>
          <div class="info-box">
            <mat-icon>local_shipping</mat-icon>
            <div><strong>Proveedores</strong><span>Nombre, contacto, teléfono y email</span></div>
          </div>
          <div class="info-box">
            <mat-icon>point_of_sale</mat-icon>
            <div><strong>Cajas</strong><span>Puntos de venta / terminales POS</span></div>
          </div>
        </div>

        <div class="wiz-actions">
          <button class="btn-primary" (click)="downloadTemplate()">
            <mat-icon>download</mat-icon> Descargar Plantilla Excel
          </button>
          <button class="btn-secondary" (click)="step.set(2)">
            Ya tengo la plantilla <mat-icon>arrow_forward</mat-icon>
          </button>
        </div>
      </div>

      <!-- ══════════════════════════════════════════
           PASO 2 — Subir archivo y vista previa
           ══════════════════════════════════════════ -->
      <div *ngIf="step() === 2" class="wiz-body">

        <!-- Zona de carga -->
        <div *ngIf="!fileName()" class="drop-zone"
             [class.drag-over]="dragOver()"
             (dragover)="$event.preventDefault(); dragOver.set(true)"
             (dragleave)="dragOver.set(false)"
             (drop)="onDrop($event)"
             (click)="fileInput.click()">
          <mat-icon class="drop-icon">upload_file</mat-icon>
          <p><strong>Arrastra tu archivo aquí</strong><br>o haz clic para buscarlo</p>
          <span class="drop-hint">Formatos: .xlsx, .xls</span>
          <input #fileInput type="file" accept=".xlsx,.xls" style="display:none"
                 (change)="onFileChange($event)">
        </div>

        <!-- Error de parseo -->
        <div *ngIf="parseError()" class="parse-error">
          <mat-icon>error_outline</mat-icon>
          <div><strong>No se pudo leer el archivo</strong><span>{{ parseError() }}</span></div>
          <button class="btn-icon" (click)="resetFile()"><mat-icon>close</mat-icon></button>
        </div>

        <!-- Vista previa tras parseo -->
        <div *ngIf="fileName() && !parseError()">
          <div class="file-chip">
            <mat-icon>description</mat-icon>
            <span>{{ fileName() }}</span>
            <div class="file-stats">
              <span class="badge blue"  *ngIf="categorias().length">{{ categorias().length }} cat.</span>
              <span class="badge blue"  *ngIf="productos().length">{{ productos().length }} prod.</span>
              <span class="badge blue"  *ngIf="inventario().length">{{ inventario().length }} inv.</span>
              <span class="badge blue"  *ngIf="proveedores().length">{{ proveedores().length }} prov.</span>
              <span class="badge blue"  *ngIf="cajas().length">{{ cajas().length }} cajas</span>
              <span class="badge red"   *ngIf="errorCount() > 0">{{ errorCount() }} errores</span>
            </div>
            <button class="btn-icon" (click)="resetFile()"><mat-icon>close</mat-icon></button>
          </div>

          <!-- Tabs -->
          <div class="preview-tabs">
            <button class="preview-tab" [class.active]="activeTab() === 'categorias'"
                    (click)="activeTab.set('categorias')">
              Categorías ({{ categorias().length }})
            </button>
            <button class="preview-tab" [class.active]="activeTab() === 'productos'"
                    (click)="activeTab.set('productos')">
              Productos ({{ productos().length }})
              <span *ngIf="prodErrors() > 0" class="tab-badge">{{ prodErrors() }}</span>
            </button>
            <button class="preview-tab" [class.active]="activeTab() === 'inventario'"
                    (click)="activeTab.set('inventario')">
              Inventario ({{ inventario().length }})
              <span *ngIf="invErrors() > 0" class="tab-badge">{{ invErrors() }}</span>
            </button>
            <button class="preview-tab" [class.active]="activeTab() === 'proveedores'"
                    (click)="activeTab.set('proveedores')">
              Proveedores ({{ proveedores().length }})
            </button>
            <button class="preview-tab" [class.active]="activeTab() === 'cajas'"
                    (click)="activeTab.set('cajas')">
              Cajas ({{ cajas().length }})
            </button>
          </div>

          <!-- ── Tabla Categorías ── -->
          <div *ngIf="activeTab() === 'categorias'" class="preview-table-wrap">
            <p *ngIf="categorias().length === 0" class="empty-note">No se encontraron categorías.</p>
            <table *ngIf="categorias().length" class="data-table">
              <thead><tr><th>#</th><th>Nombre</th><th>Orden</th><th>Estado</th></tr></thead>
              <tbody>
                <tr *ngFor="let c of categorias(); let i = index" [class.row-error]="!!c._error">
                  <td class="num">{{ i + 1 }}</td>
                  <td>{{ c.nombre }}</td>
                  <td class="num">{{ c.orden }}</td>
                  <td><span class="badge" [class.green]="!c._error" [class.red]="!!c._error">
                    {{ c._error || 'OK' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- ── Tabla Productos ── -->
          <div *ngIf="activeTab() === 'productos'" class="preview-table-wrap">
            <p *ngIf="productos().length === 0" class="empty-note">No se encontraron productos.</p>
            <table *ngIf="productos().length" class="data-table">
              <thead><tr>
                <th>Fila</th><th>SKU</th><th>Nombre</th><th>Categoría</th>
                <th>Precio</th><th>Costo</th><th>Unidad</th>
                <th>Stock Ini.</th><th>Stock Mín.</th><th>Estado</th>
              </tr></thead>
              <tbody>
                <tr *ngFor="let p of productos()" [class.row-error]="!!p._error">
                  <td class="num">{{ p._row }}</td>
                  <td class="mono">{{ p.sku || '—' }}</td>
                  <td>{{ p.nombre }}</td>
                  <td>{{ p.categoria }}</td>
                  <td class="num">{{ p.precio | number:'1.2-2' }}</td>
                  <td class="num">{{ p.costo  | number:'1.2-2' }}</td>
                  <td>{{ p.unidad }}</td>
                  <td class="num">{{ p.stockInicial }}</td>
                  <td class="num">{{ p.stockMinimo  }}</td>
                  <td><span class="badge" [class.green]="!p._error" [class.red]="!!p._error"
                            [title]="p._error || ''">{{ p._error ? 'Error' : 'OK' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- ── Tabla Inventario ── -->
          <div *ngIf="activeTab() === 'inventario'" class="preview-table-wrap">
            <p *ngIf="inventario().length === 0" class="empty-note">No se encontraron ítems de inventario.</p>
            <table *ngIf="inventario().length" class="data-table">
              <thead><tr>
                <th>Fila</th><th>Nombre</th><th>Categoría</th>
                <th>Stock</th><th>Stock Mín.</th><th>Unidad</th><th>Costo Unit.</th><th>Estado</th>
              </tr></thead>
              <tbody>
                <tr *ngFor="let v of inventario()" [class.row-error]="!!v._error">
                  <td class="num">{{ v._row }}</td>
                  <td>{{ v.nombre }}</td>
                  <td>{{ v.categoria }}</td>
                  <td class="num">{{ v.stock }}</td>
                  <td class="num">{{ v.stockMinimo }}</td>
                  <td>{{ v.unidad }}</td>
                  <td class="num">{{ v.costoUnitario | number:'1.2-2' }}</td>
                  <td><span class="badge" [class.green]="!v._error" [class.red]="!!v._error"
                            [title]="v._error || ''">{{ v._error ? 'Error' : 'OK' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- ── Tabla Proveedores ── -->
          <div *ngIf="activeTab() === 'proveedores'" class="preview-table-wrap">
            <p *ngIf="proveedores().length === 0" class="empty-note">No se encontraron proveedores.</p>
            <table *ngIf="proveedores().length" class="data-table">
              <thead><tr>
                <th>Fila</th><th>Nombre</th><th>Contacto</th>
                <th>Teléfono</th><th>Email</th><th>Dirección</th><th>Estado</th>
              </tr></thead>
              <tbody>
                <tr *ngFor="let v of proveedores()" [class.row-error]="!!v._error">
                  <td class="num">{{ v._row }}</td>
                  <td>{{ v.nombre }}</td>
                  <td>{{ v.contacto }}</td>
                  <td>{{ v.telefono }}</td>
                  <td>{{ v.email }}</td>
                  <td>{{ v.direccion }}</td>
                  <td><span class="badge" [class.green]="!v._error" [class.red]="!!v._error">
                    {{ v._error || 'OK' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- ── Tabla Cajas ── -->
          <div *ngIf="activeTab() === 'cajas'" class="preview-table-wrap">
            <p *ngIf="cajas().length === 0" class="empty-note">No se encontraron cajas.</p>
            <table *ngIf="cajas().length" class="data-table">
              <thead><tr><th>Fila</th><th>Nombre</th><th>Estado</th></tr></thead>
              <tbody>
                <tr *ngFor="let v of cajas()" [class.row-error]="!!v._error">
                  <td class="num">{{ v._row }}</td>
                  <td>{{ v.nombre }}</td>
                  <td><span class="badge" [class.green]="!v._error" [class.red]="!!v._error">
                    {{ v._error || 'OK' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div *ngIf="errorCount() > 0" class="error-summary">
            <mat-icon>warning</mat-icon>
            <span>{{ errorCount() }} fila(s) con errores serán <strong>omitidas</strong> durante la importación.</span>
          </div>
        </div>

        <div class="wiz-actions">
          <button class="btn-ghost" (click)="step.set(1)">
            <mat-icon>arrow_back</mat-icon> Atrás
          </button>
          <button class="btn-primary"
                  [disabled]="!fileName() || !!parseError() || totalItems() === 0"
                  (click)="importar()">
            Importar {{ totalItems() }} registros <mat-icon>rocket_launch</mat-icon>
          </button>
        </div>
      </div>

      <!-- ══════════════════════════════════════════
           PASO 3 — Importando…
           ══════════════════════════════════════════ -->
      <div *ngIf="step() === 3" class="wiz-body center">
        <div class="importing-anim">
          <div class="spinner-ring"></div>
          <mat-icon class="import-icon">cloud_upload</mat-icon>
        </div>
        <h2>Importando datos…</h2>
        <p>Creando registros en la base de datos.<br>Esto puede tardar unos segundos.</p>
      </div>

      <!-- ══════════════════════════════════════════
           PASO 4 — Resultado
           ══════════════════════════════════════════ -->
      <div *ngIf="step() === 4" class="wiz-body">

        <div *ngIf="importError()" class="result-error">
          <mat-icon>error_outline</mat-icon>
          <div>
            <strong>Error durante la importación</strong>
            <span>{{ importError() }}</span>
          </div>
        </div>

        <div *ngIf="importResult() && !importError()">
          <div class="result-hero">
            <div class="result-icon-wrap success"><mat-icon>check_circle</mat-icon></div>
            <h2>¡Importación completada!</h2>
          </div>

          <div class="result-stats">
            <div class="stat-card blue">
              <mat-icon>category</mat-icon>
              <div class="stat-num">{{ importResult()!.categoriasCreadas }}</div>
              <div class="stat-label">Categorías</div>
            </div>
            <div class="stat-card green">
              <mat-icon>inventory_2</mat-icon>
              <div class="stat-num">{{ importResult()!.productosCreados }}</div>
              <div class="stat-label">Productos</div>
            </div>
            <div class="stat-card amber">
              <mat-icon>warehouse</mat-icon>
              <div class="stat-num">{{ importResult()!.inventariosCreados }}</div>
              <div class="stat-label">Inventarios</div>
            </div>
            <div class="stat-card purple">
              <mat-icon>local_shipping</mat-icon>
              <div class="stat-num">{{ importResult()!.proveedoresCreados }}</div>
              <div class="stat-label">Proveedores</div>
            </div>
            <div class="stat-card teal">
              <mat-icon>point_of_sale</mat-icon>
              <div class="stat-num">{{ importResult()!.cajasCreadas }}</div>
              <div class="stat-label">Cajas</div>
            </div>
          </div>

          <div *ngIf="importResult()!.errores.length > 0" class="result-errors-list">
            <div class="errors-header">
              <mat-icon>warning_amber</mat-icon>
              <strong>{{ importResult()!.errores.length }} fila(s) omitidas</strong>
            </div>
            <ul>
              <li *ngFor="let e of importResult()!.errores">{{ e }}</li>
            </ul>
          </div>
        </div>

        <div class="wiz-actions">
          <button class="btn-ghost" (click)="reiniciar()">
            <mat-icon>refresh</mat-icon> Nueva importación
          </button>
          <a class="btn-secondary" routerLink="/productos">Ver Productos <mat-icon>arrow_forward</mat-icon></a>
          <a class="btn-secondary" routerLink="/inventario">Ver Inventario <mat-icon>arrow_forward</mat-icon></a>
          <a class="btn-primary"   routerLink="/proveedores">Ver Proveedores <mat-icon>arrow_forward</mat-icon></a>
        </div>
      </div>

    </div><!-- /wizard-wrap -->
  `,
  styles: [`
    .wizard-wrap {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-sm);
      max-width: 920px;
      margin: 0 auto;
      overflow: hidden;
    }
    /* ── Pasos ── */
    .wiz-steps {
      display: flex; align-items: center;
      padding: 20px 28px 16px;
      border-bottom: 1px solid var(--color-border);
      background: var(--color-bg);
    }
    .wiz-step { display: flex; flex-direction: column; align-items: center; gap: 5px; flex-shrink: 0; }
    .wiz-dot {
      width: 34px; height: 34px; border-radius: 50%;
      border: 2px solid var(--color-border); background: #fff;
      display: flex; align-items: center; justify-content: center;
      font-size: .82rem; font-weight: 700; color: var(--color-text-3);
      transition: all .2s;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .wiz-step.active .wiz-dot { border-color: var(--color-primary); background: var(--color-primary); color: white; }
    .wiz-step.done   .wiz-dot { border-color: var(--color-green);   background: var(--color-green);   color: white; }
    .wiz-label { font-size: .68rem; font-weight: 600; color: var(--color-text-3); white-space: nowrap; }
    .wiz-step.active .wiz-label { color: var(--color-primary); }
    .wiz-step.done   .wiz-label { color: var(--color-green);   }
    .wiz-line { flex: 1; height: 2px; background: var(--color-border); margin: 0 6px 18px; transition: background .2s; }
    .wiz-line.done { background: var(--color-green); }

    /* ── Body ── */
    .wiz-body { padding: 28px 32px; }
    .wiz-body.center { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 16px; padding: 48px 32px; }
    .wiz-body h2 { font-size: 1.1rem; font-weight: 700; color: var(--color-text); margin: 0 0 6px; }
    .wiz-body p  { color: var(--color-text-2); font-size: .88rem; margin: 0; line-height: 1.6; }

    /* ── Paso 1 ── */
    .step-intro { text-align: center; margin-bottom: 24px; }
    .step-icon-big {
      width: 60px; height: 60px; background: var(--color-primary-lt);
      border-radius: var(--radius-lg); display: flex; align-items: center; justify-content: center;
      margin: 0 auto 14px;
      mat-icon { font-size: 30px; width: 30px; height: 30px; color: var(--color-primary); }
    }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 24px; }
    .info-box {
      display: flex; align-items: flex-start; gap: 10px;
      background: var(--color-bg); border: 1px solid var(--color-border);
      border-radius: var(--radius); padding: 12px;
      mat-icon { color: var(--color-primary); flex-shrink: 0; margin-top: 2px; font-size: 20px; }
      strong { display: block; font-size: .82rem; color: var(--color-text); margin-bottom: 2px; }
      span   { font-size: .75rem; color: var(--color-text-2); line-height: 1.4; }
    }

    /* ── Drop zone ── */
    .drop-zone {
      border: 2px dashed var(--color-border); border-radius: var(--radius-lg);
      padding: 44px 24px; text-align: center; cursor: pointer;
      transition: all .15s; margin-bottom: 20px;
      &:hover, &.drag-over { border-color: var(--color-primary); background: var(--color-primary-lt); }
    }
    .drop-icon { font-size: 44px; width: 44px; height: 44px; color: var(--color-text-3); margin-bottom: 10px; }
    .drop-zone p { font-size: .88rem; color: var(--color-text-2); margin: 0 0 4px; }
    .drop-hint   { font-size: .75rem; color: var(--color-text-3); }

    /* ── File chip ── */
    .file-chip {
      display: flex; align-items: center; gap: 10px;
      background: var(--color-primary-lt); border: 1px solid var(--color-primary);
      border-radius: var(--radius); padding: 9px 12px; margin-bottom: 14px;
      mat-icon { color: var(--color-primary); }
      > span { font-size: .83rem; font-weight: 600; color: var(--color-primary); flex: 1; }
    }
    .file-stats { display: flex; gap: 5px; flex-wrap: wrap; }

    /* ── Preview tabs ── */
    .preview-tabs {
      display: flex; border-bottom: 1px solid var(--color-border);
      overflow-x: auto;
    }
    .preview-tab {
      background: none; border: none; cursor: pointer;
      padding: 9px 16px; font-size: .8rem; font-weight: 500;
      color: var(--color-text-2); border-bottom: 2px solid transparent;
      margin-bottom: -1px; white-space: nowrap; transition: all .15s;
      &.active { color: var(--color-primary); border-bottom-color: var(--color-primary); }
      &:hover:not(.active) { color: var(--color-text); background: var(--color-bg); }
    }
    .tab-badge {
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--color-red); color: white;
      font-size: .62rem; font-weight: 700;
      width: 16px; height: 16px; border-radius: 8px; margin-left: 5px;
    }

    /* ── Preview table ── */
    .preview-table-wrap {
      max-height: 300px; overflow-y: auto;
      border: 1px solid var(--color-border); border-top: none;
      border-radius: 0 0 var(--radius) var(--radius); margin-bottom: 14px;
    }
    .data-table { border-radius: 0; }
    .data-table td.num  { text-align: right; font-variant-numeric: tabular-nums; }
    .data-table td.mono { font-family: monospace; font-size: .8rem; }
    tr.row-error { background: #fff5f5; }
    tr.row-error:hover { background: #fee2e2; }
    .empty-note { text-align: center; padding: 24px; color: var(--color-text-3); font-size: .85rem; }
    .error-summary {
      display: flex; align-items: center; gap: 8px;
      background: var(--color-amber-lt); color: var(--color-amber);
      padding: 9px 12px; border-radius: var(--radius); font-size: .83rem; margin-bottom: 6px;
      mat-icon { font-size: 18px; }
    }

    /* ── Parse error ── */
    .parse-error {
      display: flex; align-items: flex-start; gap: 10px;
      background: var(--color-red-lt); color: var(--color-red);
      padding: 12px 14px; border-radius: var(--radius); margin-bottom: 14px;
      mat-icon { flex-shrink: 0; }
      strong { display: block; margin-bottom: 2px; }
      span   { font-size: .82rem; }
    }

    /* ── Importando ── */
    .importing-anim {
      position: relative; width: 76px; height: 76px;
      display: flex; align-items: center; justify-content: center; margin-bottom: 6px;
    }
    .spinner-ring {
      position: absolute; inset: 0;
      border: 3px solid var(--color-primary-lt); border-top-color: var(--color-primary);
      border-radius: 50%; animation: spin 1s linear infinite;
    }
    .import-icon { font-size: 34px; width: 34px; height: 34px; color: var(--color-primary); }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* ── Resultado ── */
    .result-hero {
      display: flex; flex-direction: column; align-items: center;
      text-align: center; margin-bottom: 24px; gap: 10px;
    }
    .result-icon-wrap {
      width: 68px; height: 68px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      &.success { background: var(--color-green-lt); mat-icon { color: var(--color-green); font-size: 38px; } }
    }
    .result-stats { display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
    .stat-card {
      flex: 1; min-width: 100px; text-align: center;
      border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: 16px 10px;
      mat-icon { font-size: 26px; width: 26px; height: 26px; margin-bottom: 6px; }
      .stat-num   { font-size: 1.8rem; font-weight: 800; line-height: 1; }
      .stat-label { font-size: .72rem; color: var(--color-text-2); margin-top: 3px; }
      &.blue   { mat-icon { color: var(--color-blue); }  .stat-num { color: var(--color-blue); } }
      &.green  { mat-icon { color: var(--color-green); } .stat-num { color: var(--color-green); } }
      &.amber  { mat-icon { color: var(--color-amber); } .stat-num { color: var(--color-amber); } }
      &.purple { mat-icon { color: #7c3aed; }            .stat-num { color: #7c3aed; } }
      &.teal   { mat-icon { color: #0d9488; }            .stat-num { color: #0d9488; } }
    }
    .result-errors-list {
      background: var(--color-amber-lt); border: 1px solid var(--color-amber);
      border-radius: var(--radius); padding: 12px 14px;
      .errors-header { display: flex; align-items: center; gap: 6px; color: var(--color-amber); font-size: .85rem; margin-bottom: 6px; mat-icon { font-size: 16px; } }
      ul { margin: 0; padding-left: 18px; }
      li { font-size: .8rem; color: #92400e; line-height: 1.7; }
    }
    .result-error {
      display: flex; align-items: flex-start; gap: 12px;
      background: var(--color-red-lt); color: var(--color-red);
      padding: 14px; border-radius: var(--radius); margin-bottom: 20px;
      mat-icon { font-size: 26px; flex-shrink: 0; }
      strong { display: block; font-size: .92rem; margin-bottom: 3px; }
      span   { font-size: .82rem; }
    }

    /* ── Botones ── */
    .wiz-actions { display: flex; align-items: center; gap: 10px; margin-top: 22px; flex-wrap: wrap; }
    .btn-primary, .btn-secondary, .btn-ghost, a.btn-primary, a.btn-secondary, a.btn-ghost {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 9px 18px; border-radius: var(--radius);
      font-size: .85rem; font-weight: 600; cursor: pointer;
      border: none; text-decoration: none; transition: all .15s;
      mat-icon { font-size: 17px; width: 17px; height: 17px; }
    }
    .btn-primary, a.btn-primary {
      background: var(--color-primary); color: white;
      &:hover:not(:disabled) { background: var(--color-accent); }
      &:disabled { opacity: .45; cursor: not-allowed; }
    }
    .btn-secondary, a.btn-secondary {
      background: var(--color-primary-lt); color: var(--color-primary);
      &:hover { background: #d0d4f0; }
    }
    .btn-ghost {
      background: transparent; color: var(--color-text-2); border: 1px solid var(--color-border);
      &:hover { background: var(--color-bg); color: var(--color-text); }
    }
    .btn-icon {
      background: none; border: none; cursor: pointer;
      display: flex; align-items: center; padding: 3px; border-radius: 4px; color: var(--color-text-3);
      &:hover { color: var(--color-text); background: rgba(0,0,0,.06); }
      mat-icon { font-size: 17px; }
    }

    @media (max-width: 640px) {
      .wiz-body { padding: 18px 14px; }
      .wiz-steps { padding: 14px; }
      .info-grid { grid-template-columns: 1fr; }
      .result-stats { gap: 8px; }
      .stat-card { min-width: 80px; padding: 12px 6px; .stat-num { font-size: 1.4rem; } }
      .wiz-label { display: none; }
    }
  `]
})
export class SetupComponent {
  private http = inject(HttpClient);
  private readonly API = environment.apiUrl;

  step      = signal<Step>(1);
  activeTab = signal<TabName>('categorias');

  // ── Datos parseados ──
  categorias  = signal<CategoriaRow[]>([]);
  productos   = signal<ProductoRow[]>([]);
  inventario  = signal<InventarioRow[]>([]);
  proveedores = signal<ProveedorRow[]>([]);
  cajas       = signal<CajaRow[]>([]);

  fileName   = signal('');
  parseError = signal<string | null>(null);
  dragOver   = signal(false);

  importResult = signal<ImportResult | null>(null);
  importError  = signal<string | null>(null);

  // ── Computed helpers ──
  get errorCount(): () => number {
    return () =>
      this.productos().filter(p => !!p._error).length +
      this.inventario().filter(v => !!v._error).length;
  }
  get prodErrors(): () => number { return () => this.productos().filter(p => !!p._error).length; }
  get invErrors():  () => number { return () => this.inventario().filter(v => !!v._error).length; }
  get totalItems(): () => number {
    return () =>
      this.categorias().length  + this.productos().filter(p => !p._error).length +
      this.inventario().filter(v => !v._error).length +
      this.proveedores().length + this.cajas().length;
  }

  // ── Descargar plantilla ──────────────────────────────────────────────────
  downloadTemplate(): void {
    const wb = XLSX.utils.book_new();

    // ── Instrucciones
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['PLANTILLA DE CARGA MASIVA — VendeApp'],
      [''],
      ['INSTRUCCIONES GENERALES'],
      ['  1. Completa cada hoja con los datos correspondientes.'],
      ['  2. La columna "Categoria" en Productos e Inventario debe coincidir con'],
      ['     un nombre de la hoja Categorias (mayúsculas y minúsculas importan).'],
      ['  3. Campos marcados con * son obligatorios.'],
      ['  4. Precios y cantidades son números SIN símbolo de moneda.'],
      ['  5. No modifiques los nombres de las columnas.'],
      [''],
      ['HOJAS INCLUIDAS'],
      ['  • Categorias   — categorías de productos'],
      ['  • Productos    — catálogo con precio y stock inicial'],
      ['  • Inventario   — ítems de bodega sin vínculo a producto'],
      ['  • Proveedores  — directorio de proveedores'],
      ['  • Cajas        — terminales / puntos de venta'],
    ]), 'Instrucciones');

    // ── Categorías
    const catSheet = XLSX.utils.aoa_to_sheet([
      ['Nombre *', 'Orden'],
      ['Bebidas',   1], ['Alimentos', 2], ['Lacteos', 3],
      ['Snacks',    4], ['Limpieza',  5],
    ]);
    catSheet['!cols'] = [{ wch: 30 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, catSheet, 'Categorias');

    // ── Productos
    const prodSheet = XLSX.utils.aoa_to_sheet([
      ['SKU', 'Nombre *', 'Categoria *', 'Precio Venta *', 'Costo', 'Unidad', 'Descripcion', 'Stock Inicial', 'Stock Minimo'],
      ['BEB001', 'Coca Cola 600ml', 'Bebidas',   25.00, 15.00, 'unidad',   'Refresco gaseoso', 50, 10],
      ['BEB002', 'Pepsi 600ml',     'Bebidas',   24.00, 14.00, 'unidad',   'Refresco gaseoso', 30, 10],
      ['ALI001', 'Pan de Molde',    'Alimentos', 35.00, 20.00, 'paquete',  'Pan blanco',        20,  5],
      ['LAC001', 'Leche Entera 1L', 'Lacteos',   32.00, 22.00, 'litro',   'Leche pasteurizada',25,  8],
    ]);
    prodSheet['!cols'] = [
      { wch: 12 }, { wch: 30 }, { wch: 18 }, { wch: 14 }, { wch: 10 },
      { wch: 12 }, { wch: 30 }, { wch: 14 }, { wch: 13 }
    ];
    XLSX.utils.book_append_sheet(wb, prodSheet, 'Productos');

    // ── Inventario adicional
    const invSheet = XLSX.utils.aoa_to_sheet([
      ['Nombre *', 'Categoria *', 'Stock', 'Stock Minimo', 'Unidad', 'Costo Unitario'],
      ['Harina de trigo',  'Alimentos', 100, 20, 'kg',      8.50],
      ['Aceite vegetal 1L','Alimentos',  50, 10, 'litro',  18.00],
      ['Bolsas plastico',  'Limpieza',  200, 50, 'paquete', 5.00],
    ]);
    invSheet['!cols'] = [
      { wch: 28 }, { wch: 18 }, { wch: 10 }, { wch: 13 }, { wch: 12 }, { wch: 15 }
    ];
    XLSX.utils.book_append_sheet(wb, invSheet, 'Inventario');

    // ── Proveedores
    const provSheet = XLSX.utils.aoa_to_sheet([
      ['Nombre *', 'Contacto', 'Telefono', 'Email', 'Direccion', 'Notas'],
      ['Distribuidora ABC', 'Juan López',   '5555-1234', 'ventas@abc.com',    'Zona 1, Ciudad', ''],
      ['Importadora XYZ',   'María García', '5555-5678', 'pedidos@xyz.com',   'Zona 10',        'Entrega martes y jueves'],
      ['Proveedora Local',  '',             '',          '',                  '',               ''],
    ]);
    provSheet['!cols'] = [
      { wch: 28 }, { wch: 20 }, { wch: 14 }, { wch: 26 }, { wch: 24 }, { wch: 28 }
    ];
    XLSX.utils.book_append_sheet(wb, provSheet, 'Proveedores');

    // ── Cajas
    const cajasSheet = XLSX.utils.aoa_to_sheet([
      ['Nombre *'],
      ['Caja Principal'],
      ['Caja 2'],
      ['Caja Express'],
    ]);
    cajasSheet['!cols'] = [{ wch: 28 }];
    XLSX.utils.book_append_sheet(wb, cajasSheet, 'Cajas');

    XLSX.writeFile(wb, 'VendeApp_Plantilla_Carga_Masiva.xlsx');
  }

  // ── Manejo de archivo ────────────────────────────────────────────────────
  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) this.processFile(input.files[0]);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.processFile(file);
  }

  resetFile(): void {
    this.fileName.set('');
    this.parseError.set(null);
    this.categorias.set([]);
    this.productos.set([]);
    this.inventario.set([]);
    this.proveedores.set([]);
    this.cajas.set([]);
  }

  processFile(file: File): void {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls'].includes(ext ?? '')) {
      this.parseError.set('El archivo debe ser .xlsx o .xls');
      this.fileName.set(file.name);
      return;
    }
    this.fileName.set(file.name);
    this.parseError.set(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target?.result as ArrayBuffer, { type: 'array' });
        const sheetRows = (name: string): any[][] => {
          const found = wb.SheetNames.find((n: string) =>
            n.toLowerCase().startsWith(name.toLowerCase()));
          if (!found) return [];
          return XLSX.utils.sheet_to_json(wb.Sheets[found], { header: 1, defval: '' }) as any[][];
        };

        // ── Categorías (col: Nombre, Orden)
        const cats: CategoriaRow[] = [];
        for (let i = 1; i < sheetRows('categ').length; i++) {
          const r = sheetRows('categ')[i];
          const nombre = String(r[0] ?? '').trim();
          if (!nombre) continue;
          cats.push({ nombre, orden: Number(r[1]) || i });
        }

        // ── Productos (col: SKU, Nombre, Categoria, Precio, Costo, Unidad, Desc, StockIni, StockMin)
        const prods: ProductoRow[] = [];
        for (let i = 1; i < sheetRows('prod').length; i++) {
          const r = sheetRows('prod')[i];
          const nombre    = String(r[1] ?? '').trim();
          const categoria = String(r[2] ?? '').trim();
          const precio    = Number(r[3]) || 0;
          if (!nombre && !categoria && !r[3]) continue;
          let error: string | undefined;
          if (!nombre)          error = 'Nombre requerido';
          else if (!categoria)  error = 'Categoría requerida';
          else if (precio <= 0) error = 'Precio inválido';
          prods.push({
            sku: String(r[0] ?? '').trim().toUpperCase(),
            nombre, categoria, precio,
            costo:        Number(r[4]) || 0,
            unidad:       String(r[5] ?? 'unidad').trim() || 'unidad',
            descripcion:  String(r[6] ?? '').trim(),
            stockInicial: Math.max(0, Number(r[7]) || 0),
            stockMinimo:  Math.max(0, Number(r[8]) || 5),
            _error: error, _row: i + 1
          });
        }

        // ── Inventario (col: Nombre, Categoria, Stock, StockMin, Unidad, CostoUnit)
        const invRows: InventarioRow[] = [];
        for (let i = 1; i < sheetRows('inven').length; i++) {
          const r = sheetRows('inven')[i];
          const nombre    = String(r[0] ?? '').trim();
          const categoria = String(r[1] ?? '').trim();
          if (!nombre && !categoria) continue;
          let error: string | undefined;
          if (!nombre)         error = 'Nombre requerido';
          else if (!categoria) error = 'Categoría requerida';
          invRows.push({
            nombre, categoria,
            stock:         Math.max(0, Number(r[2]) || 0),
            stockMinimo:   Math.max(0, Number(r[3]) || 5),
            unidad:        String(r[4] ?? 'unidades').trim() || 'unidades',
            costoUnitario: Math.max(0, Number(r[5]) || 0),
            _error: error, _row: i + 1
          });
        }

        // ── Proveedores (col: Nombre, Contacto, Telefono, Email, Direccion, Notas)
        const provRows: ProveedorRow[] = [];
        for (let i = 1; i < sheetRows('prov').length; i++) {
          const r = sheetRows('prov')[i];
          const nombre = String(r[0] ?? '').trim();
          if (!nombre) continue;
          let error: string | undefined;
          if (!nombre) error = 'Nombre requerido';
          provRows.push({
            nombre,
            contacto:  String(r[1] ?? '').trim(),
            telefono:  String(r[2] ?? '').trim(),
            email:     String(r[3] ?? '').trim(),
            direccion: String(r[4] ?? '').trim(),
            notas:     String(r[5] ?? '').trim(),
            _error: error, _row: i + 1
          });
        }

        // ── Cajas (col: Nombre)
        const cajasRows: CajaRow[] = [];
        for (let i = 1; i < sheetRows('caja').length; i++) {
          const r = sheetRows('caja')[i];
          const nombre = String(r[0] ?? '').trim();
          if (!nombre) continue;
          cajasRows.push({ nombre, _row: i + 1 });
        }

        this.categorias.set(cats);
        this.productos.set(prods);
        this.inventario.set(invRows);
        this.proveedores.set(provRows);
        this.cajas.set(cajasRows);

        const total = cats.length + prods.length + invRows.length + provRows.length + cajasRows.length;
        if (total === 0)
          this.parseError.set('No se encontraron datos. Verifica que las hojas se llamen igual que en la plantilla.');
        else
          this.activeTab.set(prods.length ? 'productos' : 'categorias');

      } catch {
        this.parseError.set('Error al leer el archivo. Sube un .xlsx válido generado desde la plantilla.');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  // ── Importar ─────────────────────────────────────────────────────────────
  async importar(): Promise<void> {
    this.step.set(3);
    this.importError.set(null);
    this.importResult.set(null);

    const body = {
      categorias: this.categorias()
        .filter(c => !c._error)
        .map(c => ({ nombre: c.nombre, orden: c.orden })),
      productos: this.productos()
        .filter(p => !p._error)
        .map(p => ({
          sku: p.sku || null, nombre: p.nombre, categoria: p.categoria,
          precio: p.precio, costo: p.costo, unidad: p.unidad,
          descripcion: p.descripcion || null,
          stockInicial: p.stockInicial, stockMinimo: p.stockMinimo
        })),
      inventarioAdicional: this.inventario()
        .filter(v => !v._error)
        .map(v => ({
          nombre: v.nombre, categoria: v.categoria,
          stock: v.stock, stockMinimo: v.stockMinimo,
          unidad: v.unidad, costoUnitario: v.costoUnitario
        })),
      proveedores: this.proveedores()
        .filter(v => !v._error)
        .map(v => ({
          nombre: v.nombre, contacto: v.contacto || null,
          telefono: v.telefono || null, email: v.email || null,
          direccion: v.direccion || null, notas: v.notas || null
        })),
      cajas: this.cajas()
        .filter(v => !v._error)
        .map(v => ({ nombre: v.nombre }))
    };

    try {
      const result = await firstValueFrom(
        this.http.post<ImportResult>(`${this.API}/setup/importar`, body)
      );
      this.importResult.set(result);
      this.step.set(4);
    } catch (err: any) {
      this.importError.set(err?.error?.message ?? 'Error al importar. Inténtalo de nuevo.');
      this.step.set(4);
    }
  }

  reiniciar(): void {
    this.step.set(1);
    this.resetFile();
    this.importResult.set(null);
    this.importError.set(null);
  }
}
