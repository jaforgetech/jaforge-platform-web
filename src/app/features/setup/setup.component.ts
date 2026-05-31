import { Component, signal, inject, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

// SheetJS se carga desde CDN en index.html
declare const XLSX: any;

interface CategoriaRow { nombre: string; orden: number; _error?: string; }
interface ProductoRow {
  sku: string; nombre: string; categoria: string;
  precio: number; costo: number; unidad: string;
  descripcion: string; stockInicial: number; stockMinimo: number;
  _error?: string; _row: number;
}
interface ImportResult {
  categoriasCreadas: number; productosCreados: number;
  inventariosCreados: number; errores: string[];
}

type Step = 1 | 2 | 3 | 4;

@Component({
  selector: 'app-setup',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule],
  template: `
    <div class="page-header">
      <div class="page-header-left">
        <div class="page-icon"><mat-icon>upload_file</mat-icon></div>
        <div>
          <h1>Carga Masiva de Productos</h1>
          <div class="page-sub">Importa categorías, productos e inventario desde Excel en minutos</div>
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
          <p>
            La plantilla contiene tres hojas: <strong>Instrucciones</strong>,
            <strong>Categorías</strong> y <strong>Productos</strong>.<br>
            Llena los datos y luego vuelve aquí para subirla.
          </p>
        </div>

        <div class="info-boxes">
          <div class="info-box">
            <mat-icon>category</mat-icon>
            <div>
              <strong>Categorías</strong>
              <span>Agrupa tus productos (Bebidas, Alimentos, Ropa…)</span>
            </div>
          </div>
          <div class="info-box">
            <mat-icon>inventory_2</mat-icon>
            <div>
              <strong>Productos</strong>
              <span>SKU, nombre, precio, costo, unidad y descripción</span>
            </div>
          </div>
          <div class="info-box">
            <mat-icon>warehouse</mat-icon>
            <div>
              <strong>Stock Inicial</strong>
              <span>Cantidad actual en tu bodega / CDD principal</span>
            </div>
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

        <!-- Zona de carga (antes de subir archivo) -->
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
          <div>
            <strong>No se pudo leer el archivo</strong>
            <span>{{ parseError() }}</span>
          </div>
          <button class="btn-icon" (click)="resetFile()"><mat-icon>close</mat-icon></button>
        </div>

        <!-- Vista previa después de parsear -->
        <div *ngIf="fileName() && !parseError()">
          <div class="file-chip">
            <mat-icon>description</mat-icon>
            <span>{{ fileName() }}</span>
            <div class="file-stats">
              <span class="badge blue">{{ categorias().length }} categorías</span>
              <span class="badge blue">{{ productos().length }} productos</span>
              <span *ngIf="errorCount() > 0" class="badge red">{{ errorCount() }} errores</span>
            </div>
            <button class="btn-icon" (click)="resetFile()">
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <!-- Tabs: Categorías / Productos -->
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
          </div>

          <!-- Tabla Categorías -->
          <div *ngIf="activeTab() === 'categorias'" class="preview-table-wrap">
            <p *ngIf="categorias().length === 0" class="empty-note">
              No se encontraron categorías. Asegúrate de llenar la hoja "Categorías".
            </p>
            <table *ngIf="categorias().length > 0" class="data-table">
              <thead><tr>
                <th>#</th><th>Nombre</th><th>Orden</th><th>Estado</th>
              </tr></thead>
              <tbody>
                <tr *ngFor="let c of categorias(); let i = index"
                    [class.row-error]="!!c._error">
                  <td class="num">{{ i + 1 }}</td>
                  <td>{{ c.nombre }}</td>
                  <td>{{ c.orden }}</td>
                  <td>
                    <span *ngIf="!c._error" class="badge green">OK</span>
                    <span *ngIf="c._error" class="badge red">{{ c._error }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Tabla Productos -->
          <div *ngIf="activeTab() === 'productos'" class="preview-table-wrap">
            <p *ngIf="productos().length === 0" class="empty-note">
              No se encontraron productos. Asegúrate de llenar la hoja "Productos".
            </p>
            <table *ngIf="productos().length > 0" class="data-table">
              <thead><tr>
                <th>Fila</th><th>SKU</th><th>Nombre</th><th>Categoría</th>
                <th>Precio</th><th>Costo</th><th>Unidad</th>
                <th>Stock Ini.</th><th>Stock Mín.</th><th>Estado</th>
              </tr></thead>
              <tbody>
                <tr *ngFor="let p of productos()" [class.row-error]="!!p._error">
                  <td class="num">{{ p._row }}</td>
                  <td class="sku">{{ p.sku || '—' }}</td>
                  <td>{{ p.nombre }}</td>
                  <td>{{ p.categoria }}</td>
                  <td class="num">{{ p.precio | number:'1.2-2' }}</td>
                  <td class="num">{{ p.costo | number:'1.2-2' }}</td>
                  <td>{{ p.unidad }}</td>
                  <td class="num">{{ p.stockInicial }}</td>
                  <td class="num">{{ p.stockMinimo }}</td>
                  <td>
                    <span *ngIf="!p._error" class="badge green">OK</span>
                    <span *ngIf="p._error" class="badge red" [title]="p._error">Error</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Warning errores -->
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
                  [disabled]="!fileName() || !!parseError() || productos().length === 0"
                  (click)="importar()">
            Importar {{ validProducts() }} productos
            <mat-icon>rocket_launch</mat-icon>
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
        <p>Creando categorías, productos e inventario.<br>Esto puede tardar unos segundos.</p>
      </div>

      <!-- ══════════════════════════════════════════
           PASO 4 — Resultado
           ══════════════════════════════════════════ -->
      <div *ngIf="step() === 4" class="wiz-body">

        <!-- Error general de API -->
        <div *ngIf="importError()" class="result-error">
          <mat-icon>error_outline</mat-icon>
          <div>
            <strong>Error durante la importación</strong>
            <span>{{ importError() }}</span>
          </div>
        </div>

        <!-- Éxito -->
        <div *ngIf="importResult() && !importError()">
          <div class="result-hero">
            <div class="result-icon-wrap success">
              <mat-icon>check_circle</mat-icon>
            </div>
            <h2>¡Importación completada!</h2>
          </div>

          <div class="result-stats">
            <div class="stat-card blue">
              <mat-icon>category</mat-icon>
              <div class="stat-num">{{ importResult()!.categoriasCreadas }}</div>
              <div class="stat-label">Categorías creadas</div>
            </div>
            <div class="stat-card green">
              <mat-icon>inventory_2</mat-icon>
              <div class="stat-num">{{ importResult()!.productosCreados }}</div>
              <div class="stat-label">Productos creados</div>
            </div>
            <div class="stat-card amber">
              <mat-icon>warehouse</mat-icon>
              <div class="stat-num">{{ importResult()!.inventariosCreados }}</div>
              <div class="stat-label">Inventarios creados</div>
            </div>
          </div>

          <!-- Lista de errores parciales -->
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
          <a class="btn-secondary" routerLink="/productos">
            Ver Productos <mat-icon>arrow_forward</mat-icon>
          </a>
          <a class="btn-primary" routerLink="/inventario">
            Ver Inventario <mat-icon>arrow_forward</mat-icon>
          </a>
        </div>
      </div>

    </div><!-- /wizard-wrap -->
  `,
  styles: [`
    /* ── Wrapper ── */
    .wizard-wrap {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-sm);
      max-width: 860px;
      margin: 0 auto;
      overflow: hidden;
    }

    /* ── Indicador de pasos ── */
    .wiz-steps {
      display: flex;
      align-items: center;
      padding: 24px 32px 20px;
      border-bottom: 1px solid var(--color-border);
      background: var(--color-bg);
      gap: 0;
    }
    .wiz-step {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .wiz-dot {
      width: 36px; height: 36px;
      border-radius: 50%;
      border: 2px solid var(--color-border);
      background: #fff;
      display: flex; align-items: center; justify-content: center;
      font-size: .85rem; font-weight: 700;
      color: var(--color-text-3);
      transition: all .2s;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }
    .wiz-step.active .wiz-dot {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: white;
    }
    .wiz-step.done .wiz-dot {
      border-color: var(--color-green);
      background: var(--color-green);
      color: white;
    }
    .wiz-label {
      font-size: .72rem; font-weight: 600;
      color: var(--color-text-3);
      white-space: nowrap;
    }
    .wiz-step.active .wiz-label { color: var(--color-primary); }
    .wiz-step.done  .wiz-label  { color: var(--color-green); }
    .wiz-line {
      flex: 1; height: 2px;
      background: var(--color-border);
      margin: 0 8px;
      margin-bottom: 22px;
      transition: background .2s;
    }
    .wiz-line.done { background: var(--color-green); }

    /* ── Body de cada paso ── */
    .wiz-body { padding: 32px; }
    .wiz-body.center {
      display: flex; flex-direction: column; align-items: center;
      text-align: center; gap: 16px; padding: 48px 32px;
    }
    .wiz-body h2 { font-size: 1.15rem; font-weight: 700; color: var(--color-text); margin: 0 0 8px; }
    .wiz-body p  { color: var(--color-text-2); font-size: .9rem; margin: 0; line-height: 1.6; }

    /* ── Paso 1: intro ── */
    .step-intro {
      text-align: center; margin-bottom: 28px;
    }
    .step-icon-big {
      width: 64px; height: 64px;
      background: var(--color-primary-lt);
      border-radius: var(--radius-lg);
      display: flex; align-items: center; justify-content: center;
      margin: 0 auto 16px;
      mat-icon { font-size: 32px; width: 32px; height: 32px; color: var(--color-primary); }
    }
    .info-boxes {
      display: flex; gap: 12px; margin-bottom: 28px;
    }
    .info-box {
      flex: 1;
      display: flex; align-items: flex-start; gap: 10px;
      background: var(--color-bg);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      padding: 14px;
      mat-icon { color: var(--color-primary); flex-shrink: 0; margin-top: 2px; }
      strong { display: block; font-size: .85rem; color: var(--color-text); margin-bottom: 3px; }
      span   { font-size: .78rem; color: var(--color-text-2); line-height: 1.4; }
    }

    /* ── Drop zone ── */
    .drop-zone {
      border: 2px dashed var(--color-border);
      border-radius: var(--radius-lg);
      padding: 48px 24px;
      text-align: center;
      cursor: pointer;
      transition: all .15s;
      margin-bottom: 20px;
      &:hover, &.drag-over {
        border-color: var(--color-primary);
        background: var(--color-primary-lt);
      }
    }
    .drop-icon {
      font-size: 48px; width: 48px; height: 48px;
      color: var(--color-text-3); margin-bottom: 12px;
    }
    .drop-zone p   { font-size: .9rem; color: var(--color-text-2); margin: 0 0 6px; }
    .drop-hint     { font-size: .78rem; color: var(--color-text-3); }

    /* ── File chip ── */
    .file-chip {
      display: flex; align-items: center; gap: 10px;
      background: var(--color-primary-lt);
      border: 1px solid var(--color-primary);
      border-radius: var(--radius);
      padding: 10px 14px;
      margin-bottom: 16px;
      mat-icon { color: var(--color-primary); }
      span { font-size: .85rem; font-weight: 600; color: var(--color-primary); flex: 1; }
    }
    .file-stats { display: flex; gap: 6px; }

    /* ── Preview tabs ── */
    .preview-tabs {
      display: flex; gap: 0;
      border-bottom: 1px solid var(--color-border);
      margin-bottom: 0;
    }
    .preview-tab {
      position: relative;
      background: none; border: none; cursor: pointer;
      padding: 10px 20px;
      font-size: .85rem; font-weight: 500;
      color: var(--color-text-2);
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
      transition: all .15s;
      &.active { color: var(--color-primary); border-bottom-color: var(--color-primary); }
      &:hover  { color: var(--color-text); background: var(--color-bg); }
    }
    .tab-badge {
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--color-red); color: white;
      font-size: .65rem; font-weight: 700;
      width: 18px; height: 18px; border-radius: 9px;
      margin-left: 6px;
    }

    /* ── Preview table ── */
    .preview-table-wrap {
      max-height: 320px; overflow-y: auto;
      border: 1px solid var(--color-border);
      border-top: none;
      border-radius: 0 0 var(--radius) var(--radius);
      margin-bottom: 16px;
    }
    .data-table { border-radius: 0; }
    .data-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .data-table td.sku { font-family: monospace; font-size: .82rem; }
    tr.row-error { background: #fff5f5; }
    tr.row-error:hover { background: #fee2e2; }

    .empty-note {
      text-align: center; padding: 24px;
      color: var(--color-text-3); font-size: .88rem;
    }

    .error-summary {
      display: flex; align-items: center; gap: 8px;
      background: var(--color-amber-lt); color: var(--color-amber);
      padding: 10px 14px; border-radius: var(--radius);
      font-size: .85rem; margin-bottom: 8px;
      mat-icon { font-size: 20px; }
    }

    /* ── Parse error ── */
    .parse-error {
      display: flex; align-items: flex-start; gap: 10px;
      background: var(--color-red-lt); color: var(--color-red);
      padding: 14px 16px; border-radius: var(--radius);
      margin-bottom: 16px;
      mat-icon { flex-shrink: 0; }
      strong { display: block; margin-bottom: 2px; }
      span   { font-size: .85rem; }
      flex: 1;
    }

    /* ── Importando ── */
    .importing-anim {
      position: relative;
      width: 80px; height: 80px;
      display: flex; align-items: center; justify-content: center;
      margin-bottom: 8px;
    }
    .spinner-ring {
      position: absolute; inset: 0;
      border: 3px solid var(--color-primary-lt);
      border-top-color: var(--color-primary);
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    .import-icon {
      font-size: 36px; width: 36px; height: 36px;
      color: var(--color-primary);
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* ── Resultado ── */
    .result-hero {
      display: flex; flex-direction: column; align-items: center;
      text-align: center; margin-bottom: 28px; gap: 12px;
    }
    .result-icon-wrap {
      width: 72px; height: 72px;
      border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      &.success { background: var(--color-green-lt); mat-icon { color: var(--color-green); font-size: 40px; } }
    }
    .result-stats {
      display: flex; gap: 16px; margin-bottom: 24px;
    }
    .stat-card {
      flex: 1; text-align: center;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      padding: 20px 16px;
      mat-icon { font-size: 28px; width: 28px; height: 28px; margin-bottom: 8px; }
      .stat-num   { font-size: 2rem; font-weight: 800; line-height: 1; }
      .stat-label { font-size: .78rem; color: var(--color-text-2); margin-top: 4px; }
      &.blue  { mat-icon { color: var(--color-blue); }  .stat-num { color: var(--color-blue); } }
      &.green { mat-icon { color: var(--color-green); } .stat-num { color: var(--color-green); } }
      &.amber { mat-icon { color: var(--color-amber); } .stat-num { color: var(--color-amber); } }
    }
    .result-errors-list {
      background: var(--color-amber-lt);
      border: 1px solid var(--color-amber);
      border-radius: var(--radius);
      padding: 14px 16px;
      .errors-header {
        display: flex; align-items: center; gap: 6px;
        color: var(--color-amber); font-size: .88rem; margin-bottom: 8px;
        mat-icon { font-size: 18px; }
      }
      ul { margin: 0; padding-left: 20px; }
      li { font-size: .82rem; color: #92400e; line-height: 1.7; }
    }
    .result-error {
      display: flex; align-items: flex-start; gap: 12px;
      background: var(--color-red-lt); color: var(--color-red);
      padding: 16px; border-radius: var(--radius); margin-bottom: 24px;
      mat-icon { font-size: 28px; flex-shrink: 0; }
      strong { display: block; font-size: .95rem; margin-bottom: 4px; }
      span   { font-size: .85rem; }
    }

    /* ── Botones ── */
    .wiz-actions {
      display: flex; align-items: center; gap: 10px;
      margin-top: 24px; flex-wrap: wrap;
    }
    .btn-primary, .btn-secondary, .btn-ghost, a.btn-primary, a.btn-secondary {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 10px 20px; border-radius: var(--radius);
      font-size: .875rem; font-weight: 600; cursor: pointer;
      border: none; text-decoration: none;
      transition: all .15s;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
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
      background: transparent; color: var(--color-text-2);
      border: 1px solid var(--color-border);
      &:hover { background: var(--color-bg); color: var(--color-text); }
    }
    .btn-icon {
      background: none; border: none; cursor: pointer;
      display: flex; align-items: center; padding: 4px;
      border-radius: 4px; color: var(--color-text-3);
      &:hover { color: var(--color-text); background: rgba(0,0,0,.06); }
      mat-icon { font-size: 18px; }
    }

    /* ── Responsive ── */
    @media (max-width: 600px) {
      .wiz-body { padding: 20px 16px; }
      .wiz-steps { padding: 16px; }
      .info-boxes { flex-direction: column; }
      .result-stats { flex-direction: column; }
      .wiz-label { display: none; }
    }
  `]
})
export class SetupComponent {
  private http = inject(HttpClient);
  private readonly API = environment.apiUrl;

  step      = signal<Step>(1);
  activeTab = signal<'categorias' | 'productos'>('categorias');

  categorias   = signal<CategoriaRow[]>([]);
  productos    = signal<ProductoRow[]>([]);
  fileName     = signal('');
  parseError   = signal<string | null>(null);
  dragOver     = signal(false);

  importing    = signal(false);
  importResult = signal<ImportResult | null>(null);
  importError  = signal<string | null>(null);

  get errorCount(): () => number {
    return () =>
      this.categorias().filter(c => !!c._error).length +
      this.productos().filter(p => !!p._error).length;
  }
  get prodErrors(): () => number {
    return () => this.productos().filter(p => !!p._error).length;
  }
  get validProducts(): () => number {
    return () => this.productos().filter(p => !p._error).length;
  }

  // ── Descargar plantilla ──────────────────────────────────────────────────
  downloadTemplate(): void {
    const wb = XLSX.utils.book_new();

    // Hoja 1 — Instrucciones
    const instr = [
      ['PLANTILLA DE CARGA INICIAL — VendeApp'],
      [''],
      ['INSTRUCCIONES'],
      [''],
      ['1. Completa la hoja "Categorias" con las categorias de tus productos.'],
      ['2. Completa la hoja "Productos" con todos tus productos.'],
      ['3. La columna "Categoria" en Productos debe coincidir EXACTAMENTE con el'],
      ['   Nombre de la hoja Categorias (mayúsculas y minúsculas importan).'],
      ['4. Los campos con * son obligatorios.'],
      ['5. Los precios son números SIN símbolo de moneda (ej: 25.00).'],
      ['6. El Stock Inicial es la cantidad actual en tu bodega / CDD.'],
      [''],
      ['IMPORTANTE: No modifiques los nombres de las columnas.'],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instr), 'Instrucciones');

    // Hoja 2 — Categorías
    const catData = [
      ['Nombre *', 'Orden'],
      ['Bebidas',  1],
      ['Alimentos',2],
      ['Lacteos',  3],
      ['Snacks',   4],
      ['Limpieza', 5],
    ];
    const catSheet = XLSX.utils.aoa_to_sheet(catData);
    catSheet['!cols'] = [{ wch: 30 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, catSheet, 'Categorias');

    // Hoja 3 — Productos
    const prodData = [
      ['SKU', 'Nombre *', 'Categoria *', 'Precio Venta *', 'Costo', 'Unidad', 'Descripcion', 'Stock Inicial', 'Stock Minimo'],
      ['BEB001', 'Coca Cola 600ml',  'Bebidas',   25.00, 15.00, 'unidad',   'Refresco gaseoso', 50, 10],
      ['BEB002', 'Pepsi 600ml',      'Bebidas',   24.00, 14.00, 'unidad',   'Refresco gaseoso', 30, 10],
      ['ALI001', 'Pan de Molde',     'Alimentos', 35.00, 20.00, 'paquete',  'Pan blanco',       20,  5],
      ['LAC001', 'Leche Entera 1L',  'Lacteos',   32.00, 22.00, 'litro',    'Leche pasteurizada',25, 8],
    ];
    const prodSheet = XLSX.utils.aoa_to_sheet(prodData);
    prodSheet['!cols'] = [
      { wch: 12 }, { wch: 32 }, { wch: 20 }, { wch: 15 }, { wch: 12 },
      { wch: 12 }, { wch: 32 }, { wch: 14 }, { wch: 13 }
    ];
    XLSX.utils.book_append_sheet(wb, prodSheet, 'Productos');

    XLSX.writeFile(wb, 'VendeApp_Plantilla_Carga_Inicial.xlsx');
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
        const data = e.target?.result as ArrayBuffer;
        const wb   = XLSX.read(data, { type: 'array' });

        // ── Parsear Categorías ──
        const catSheetName = wb.SheetNames.find((n: string) =>
          n.toLowerCase().startsWith('categ')) ?? '';
        const cats: CategoriaRow[] = [];
        if (catSheetName) {
          const rows = XLSX.utils.sheet_to_json(
            wb.Sheets[catSheetName], { header: 1, defval: '' });
          for (let i = 1; i < rows.length; i++) {
            const row    = rows[i];
            const nombre = String(row[0] ?? '').trim();
            if (!nombre) continue;
            cats.push({
              nombre,
              orden: Number(row[1]) || i,
              _error: undefined
            });
          }
        }

        // ── Parsear Productos ──
        const prodSheetName = wb.SheetNames.find((n: string) =>
          n.toLowerCase().startsWith('prod')) ?? '';
        const prods: ProductoRow[] = [];
        if (prodSheetName) {
          const rows = XLSX.utils.sheet_to_json(
            wb.Sheets[prodSheetName], { header: 1, defval: '' });
          for (let i = 1; i < rows.length; i++) {
            const row       = rows[i];
            const nombre    = String(row[1] ?? '').trim();
            const categoria = String(row[2] ?? '').trim();
            const precio    = Number(row[3]) || 0;
            const costo     = Number(row[4]) || 0;

            // Omitir filas completamente vacías
            if (!nombre && !categoria && !row[3]) continue;

            let error: string | undefined;
            if (!nombre)           error = 'Nombre requerido';
            else if (!categoria)   error = 'Categoría requerida';
            else if (precio <= 0)  error = 'Precio inválido';

            prods.push({
              sku:          String(row[0] ?? '').trim().toUpperCase(),
              nombre,
              categoria,
              precio,
              costo,
              unidad:       String(row[5] ?? 'unidad').trim() || 'unidad',
              descripcion:  String(row[6] ?? '').trim(),
              stockInicial: Math.max(0, Number(row[7]) || 0),
              stockMinimo:  Math.max(0, Number(row[8]) || 5),
              _error:       error,
              _row:         i + 1
            });
          }
        }

        this.categorias.set(cats);
        this.productos.set(prods);

        if (cats.length === 0 && prods.length === 0) {
          this.parseError.set(
            'No se encontraron datos. Verifica que las hojas se llamen "Categorias" y "Productos".');
        }
      } catch (err) {
        this.parseError.set('Error al leer el archivo. Asegúrate de subir un .xlsx válido.');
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
          sku:          p.sku || null,
          nombre:       p.nombre,
          categoria:    p.categoria,
          precio:       p.precio,
          costo:        p.costo,
          unidad:       p.unidad,
          descripcion:  p.descripcion || null,
          stockInicial: p.stockInicial,
          stockMinimo:  p.stockMinimo
        }))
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
