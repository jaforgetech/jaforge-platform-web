import { Component, OnInit, inject, signal, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

// ── DTOs (espejo de los endpoints públicos) ──────────────────────────────────
interface TiendaInfo {
  slug: string; nombreTienda: string; descripcion?: string | null;
  logoUrl?: string | null; bannerUrl?: string | null;
  colorPrimario: string;
  whatsApp?: string | null; telefono?: string | null;
  email?: string | null; direccion?: string | null;
}

interface Producto {
  id: number; nombre: string; categoria?: string | null; marca?: string | null;
  precio: number; unidadMedida?: string | null; stock?: number | null;
  imagenUrl?: string | null; descripcion?: string | null; sku?: string | null;
}

interface CartItem { producto: Producto; cantidad: number; }

interface PedidoForm {
  nombreCliente: string; emailCliente: string; telefonoCliente: string;
  tipoEntrega: 'domicilio' | 'recoger_tienda';
  metodoPago: 'efectivo_entrega' | 'transferencia' | 'tarjeta';
  direccionEntrega: string; notas: string;
}

interface PayUFormParams {
  gatewayUrl: string;
  fields: Record<string, string>;
}

type Vista = 'catalogo' | 'carrito' | 'checkout' | 'confirmacion' | 'seguimiento' | 'no_encontrada' | 'resultado_pago';

@Component({
  selector: 'app-storefront',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './storefront.component.html',
  styleUrls: ['./storefront.component.scss']
})
export class StorefrontComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private readonly API = environment.apiUrl;

  slug = '';
  tienda: TiendaInfo | null = null;
  productos: Producto[] = [];
  categorias: string[] = [];

  vista = signal<Vista>('catalogo');
  loading = signal(true);
  error = '';

  // Catálogo
  categoriaActiva = '';
  busqueda = '';

  // Carrito
  cart: CartItem[] = [];

  // Checkout
  enviandoPedido = false;
  redirigiendo = false;
  form: PedidoForm = {
    nombreCliente: '', emailCliente: '', telefonoCliente: '',
    tipoEntrega: 'recoger_tienda', metodoPago: 'efectivo_entrega',
    direccionEntrega: '', notas: ''
  };

  // Confirmación
  pedidoConfirmado: { numero: string; total: number; estado: string } | null = null;

  // Resultado PayU (redirect de vuelta desde gateway)
  resultadoPago: { numero: string; transactionState: string } | null = null;

  // Detalle de producto
  productoDetalle: Producto | null = null;

  abrirDetalle(p: Producto): void { this.productoDetalle = p; }
  cerrarDetalle(): void { this.productoDetalle = null; }

  // Seguimiento
  numeroBusqueda = '';
  buscandoPedido = false;
  pedidoSeguimiento: any = null;
  seguimientoError = '';

  // ── CSS vars dinámicos ──────────────────────────────────────────────────────
  get colorPrimario(): string { return this.tienda?.colorPrimario ?? '#1a237e'; }

  // ── Catálogo filtrado ───────────────────────────────────────────────────────
  get productosFiltrados(): Producto[] {
    return this.productos.filter(p => {
      const matchCat = !this.categoriaActiva || p.categoria === this.categoriaActiva;
      const matchQ = !this.busqueda ||
        p.nombre.toLowerCase().includes(this.busqueda.toLowerCase()) ||
        (p.marca ?? '').toLowerCase().includes(this.busqueda.toLowerCase());
      return matchCat && matchQ;
    });
  }

  contarPorCategoria(cat: string): number {
    return this.productos.filter(p => p.categoria === cat).length;
  }

  // ── Carrito ─────────────────────────────────────────────────────────────────
  get cartCount(): number { return this.cart.reduce((s, i) => s + i.cantidad, 0); }
  get cartTotal(): number { return this.cart.reduce((s, i) => s + i.producto.precio * i.cantidad, 0); }

  itemEnCarrito(id: number): CartItem | undefined { return this.cart.find(i => i.producto.id === id); }

  agregarAlCarrito(p: Producto): void {
    const existing = this.cart.find(i => i.producto.id === p.id);
    if (existing) {
      const max = p.stock ?? 9999;
      if (existing.cantidad < max) existing.cantidad++;
    } else {
      this.cart.push({ producto: p, cantidad: 1 });
    }
    this.cdr.detectChanges();
  }

  quitarDelCarrito(id: number): void {
    const existing = this.cart.find(i => i.producto.id === id);
    if (!existing) return;
    if (existing.cantidad > 1) existing.cantidad--;
    else this.cart = this.cart.filter(i => i.producto.id !== id);
    this.cdr.detectChanges();
  }

  eliminarDelCarrito(id: number): void {
    this.cart = this.cart.filter(i => i.producto.id !== id);
    this.cdr.detectChanges();
  }

  // ── Lifecycle ───────────────────────────────────────────────────────────────
  async ngOnInit(): Promise<void> {
    this.slug = this.route.snapshot.paramMap.get('slug') ?? '';
    await this.cargarTienda();

    // ── Detectar redirect de vuelta desde PayU ──────────────────────────────
    const qp = this.route.snapshot.queryParamMap;
    const referenceCode    = qp.get('referenceCode');
    const transactionState = qp.get('transactionState');
    if (referenceCode && transactionState) {
      this.resultadoPago = { numero: referenceCode, transactionState };
      this.vista.set('resultado_pago');
      this.cdr.detectChanges();
    }
  }

  async cargarTienda(): Promise<void> {
    this.loading.set(true);
    try {
      const [infoRes, catRes] = await Promise.all([
        firstValueFrom(this.http.get<TiendaInfo>(`${this.API}/tienda/${this.slug}`)),
        firstValueFrom(this.http.get<{ categorias: string[]; productos: Producto[] }>(
          `${this.API}/tienda/${this.slug}/catalogo`
        ))
      ]);
      this.tienda = infoRes;
      this.categorias = catRes.categorias;
      this.productos = catRes.productos;
    } catch (e: any) {
      if (e?.status === 404) {
        this.vista.set('no_encontrada');
      } else {
        this.error = 'Error cargando la tienda. Intenta de nuevo.';
      }
    } finally {
      this.loading.set(false);
      this.cdr.detectChanges();
    }
  }

  async filtrarCategoria(cat: string): Promise<void> {
    this.categoriaActiva = cat;
    this.cdr.detectChanges();
  }

  irCarrito(): void {
    if (this.cart.length === 0) return;
    this.vista.set('carrito');
  }

  irCheckout(): void { this.vista.set('checkout'); }
  volverCatalogo(): void { this.vista.set('catalogo'); }
  volverCarrito(): void { this.vista.set('carrito'); }

  formValido(): boolean {
    if (!this.form.nombreCliente.trim()) return false;
    if (!this.form.emailCliente.trim() || !this.form.emailCliente.includes('@')) return false;
    if (this.form.tipoEntrega === 'domicilio' && !this.form.direccionEntrega.trim()) return false;
    return true;
  }

  async enviarPedido(): Promise<void> {
    if (!this.formValido() || this.enviandoPedido) return;
    this.enviandoPedido = true;
    this.redirigiendo = false;
    this.error = '';

    const body = {
      nombreCliente: this.form.nombreCliente.trim(),
      emailCliente: this.form.emailCliente.trim(),
      telefonoCliente: this.form.telefonoCliente.trim() || null,
      tipoEntrega: this.form.tipoEntrega,
      metodoPago: this.form.metodoPago,
      direccionEntrega: this.form.tipoEntrega === 'domicilio'
        ? this.form.direccionEntrega.trim() : null,
      notas: this.form.notas.trim() || null,
      items: this.cart.map(i => ({ productoId: i.producto.id, cantidad: i.cantidad }))
    };

    try {
      if (this.form.metodoPago === 'tarjeta') {
        // ── Pago con tarjeta: crear pedido y redirigir a PayU ──────────────
        const res = await firstValueFrom(
          this.http.post<PayUFormParams>(
            `${this.API}/tienda/${this.slug}/pedido/iniciar-pago`, body
          )
        );
        this.cart = [];
        this.redirigiendo = true;
        this.cdr.detectChanges();
        this.submitPayUForm(res.gatewayUrl, res.fields);
        // La página navega a PayU — el código de abajo no se ejecuta
      } else {
        // ── Efectivo / Transferencia ────────────────────────────────────────
        const res = await firstValueFrom(
          this.http.post<{ numero: string; total: number; estado: string }>(
            `${this.API}/tienda/${this.slug}/pedido`, body
          )
        );
        this.pedidoConfirmado = res;
        this.cart = [];
        this.vista.set('confirmacion');
        this.enviandoPedido = false;
      }
    } catch (e: any) {
      this.error = e?.error?.message ?? 'Error al enviar el pedido. Intenta de nuevo.';
      this.enviandoPedido = false;
      this.redirigiendo = false;
    } finally {
      this.cdr.detectChanges();
    }
  }

  /** Crea y envía un formulario oculto hacia la URL del gateway de PayU. */
  private submitPayUForm(gatewayUrl: string, fields: Record<string, string>): void {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = gatewayUrl;
    for (const [key, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }

  /** Convierte el transactionState de PayU a texto legible. */
  resultadoPagoLabel(): string {
    const s = this.resultadoPago?.transactionState;
    if (s === '4')  return 'aprobado';
    if (s === '6' || s === '104') return 'rechazado';
    if (s === '7')  return 'pendiente';
    return 'desconocido';
  }

  resultadoPagoIcon(): string {
    const s = this.resultadoPago?.transactionState;
    if (s === '4')  return '✅';
    if (s === '6' || s === '104') return '❌';
    if (s === '7')  return '⏳';
    return '❓';
  }

  irSeguimiento(): void {
    this.numeroBusqueda = this.pedidoConfirmado?.numero ?? '';
    this.pedidoSeguimiento = null;
    this.seguimientoError = '';
    this.vista.set('seguimiento');
  }

  async buscarPedido(): Promise<void> {
    if (!this.numeroBusqueda.trim()) return;
    this.buscandoPedido = true;
    this.seguimientoError = '';
    this.pedidoSeguimiento = null;
    try {
      const res = await firstValueFrom(
        this.http.get<any>(`${this.API}/tienda/${this.slug}/pedido/${this.numeroBusqueda.trim().toUpperCase()}`)
      );
      this.pedidoSeguimiento = res;
    } catch (e: any) {
      this.seguimientoError = e?.status === 404 ? 'Pedido no encontrado.' : 'Error al buscar el pedido.';
    } finally {
      this.buscandoPedido = false;
      this.cdr.detectChanges();
    }
  }

  estadoLabel(e: string): string {
    const m: Record<string, string> = {
      pendiente: 'Pendiente', confirmado: 'Confirmado',
      en_preparacion: 'En preparación', listo: '¡Listo para entrega!',
      entregado: 'Entregado', cancelado: 'Cancelado'
    };
    return m[e] ?? e;
  }

  estadoIcon(e: string): string {
    const m: Record<string, string> = {
      pendiente: '🕐', confirmado: '✅', en_preparacion: '📦',
      listo: '🎉', entregado: '🚚', cancelado: '❌'
    };
    return m[e] ?? '📋';
  }

  formatMoneda(n: number): string { return 'Q ' + n.toFixed(2); }
  formatFecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es-GT', {
      day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  abrirWhatsApp(): void {
    const wa = this.tienda?.whatsApp;
    if (!wa) return;
    window.open(`https://wa.me/${wa}`, '_blank');
  }
}
