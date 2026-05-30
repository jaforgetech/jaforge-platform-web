import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface InventarioDto {
  id: number;
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;
  unidad: string;
  costoUnitario: number;
  bajoMinimo: boolean;
  agotado: boolean;
  createdAt?: string;
  updatedAt?: string | null;
  sucursalId?: string | null;
  sucursalNombre?: string | null;
}

export interface CreateInventarioRequest {
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;
  unidad: string;
  costoUnitario: number;
  productoId?: number | null;
  sucursalId?: string | null;
}

export interface AjustarStockRequest {
  cantidad: number;
  motivo: string;
}

export interface CategoriaInventarioDto {
  id: number;
  nombre: string;
  orden: number;
  createdAt?: string;
  updatedAt?: string | null;
}

export interface MovimientoDto {
  id: number;
  tipo: string;       // entrada | salida | ajuste
  motivo: string;     // venta | compra | ajuste_manual | apertura
  cantidad: number;
  stockAnterior: number;
  stockResultante: number;
  referenciaId?: number;
  referenciaTipo?: string;
  notas?: string;
  fechaHora: string;
}

export interface KardexResponse {
  total: number;
  pagina: number;
  porPagina: number;
  movimientos: MovimientoDto[];
}

export interface TransferirStockRequest {
  inventarioDestinoId: number;
  cantidad: number;
  notas?: string | null;
}

export interface TransferenciaBodegaDto {
  id: number;
  inventarioOrigen: string;
  inventarioDestino: string;
  inventarioOrigenId: number;
  inventarioDestinoId: number;
  sucursalOrigenId: string;
  sucursalOrigen: string;
  sucursalDestinoId: string;
  sucursalDestino: string;
  cantidad: number;
  estado: string;
  notas?: string | null;
  createdAt: string;
}

export interface PagedTransferenciasResult {
  total: number;
  pagina: number;
  porPagina: number;
  items: TransferenciaBodegaDto[];
}

export interface PagedInventarioResult {
  total: number;
  pagina: number;
  porPagina: number;
  items: InventarioDto[];
}

@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly API = environment.apiUrl;
  constructor(private http: HttpClient) {}

  async getAll(pagina = 1, porPagina = 50, sucursalId?: string): Promise<PagedInventarioResult> {
    const params: Record<string, string> = { pagina: pagina.toString(), porPagina: porPagina.toString() };
    if (sucursalId) params['sucursalId'] = sucursalId;
    return firstValueFrom(
      this.http.get<PagedInventarioResult>(`${this.API}/inventario`, { params })
    );
  }

  async getBajoMinimo(sucursalId?: string): Promise<InventarioDto[]> {
    const params: Record<string, string> = {};
    if (sucursalId) params['sucursalId'] = sucursalId;
    return firstValueFrom(this.http.get<InventarioDto[]>(`${this.API}/inventario/bajo-minimo`, { params }));
  }

  async create(r: CreateInventarioRequest): Promise<InventarioDto> {
    return firstValueFrom(this.http.post<InventarioDto>(`${this.API}/inventario`, r));
  }

  async update(id: number, r: CreateInventarioRequest): Promise<InventarioDto> {
    return firstValueFrom(this.http.put<InventarioDto>(`${this.API}/inventario/${id}`, r));
  }

  async ajustarStock(id: number, r: AjustarStockRequest): Promise<InventarioDto> {
    return firstValueFrom(this.http.patch<InventarioDto>(`${this.API}/inventario/${id}/ajustar`, r));
  }

  async transferirStock(id: number, r: TransferirStockRequest): Promise<TransferenciaBodegaDto> {
    return firstValueFrom(this.http.post<TransferenciaBodegaDto>(`${this.API}/inventario/${id}/transferir`, r));
  }

  async getTransferencias(pagina = 1, porPagina = 50): Promise<PagedTransferenciasResult> {
    return firstValueFrom(this.http.get<PagedTransferenciasResult>(`${this.API}/inventario/transferencias`, {
      params: { pagina: pagina.toString(), porPagina: porPagina.toString() }
    }));
  }

  async delete(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/inventario/${id}`));
  }

  async getMovimientos(id: number, pagina = 1, porPagina = 50): Promise<KardexResponse> {
    return firstValueFrom(
      this.http.get<KardexResponse>(
        `${this.API}/inventario/${id}/movimientos?pagina=${pagina}&porPagina=${porPagina}`
      )
    );
  }

  async getCategorias(): Promise<CategoriaInventarioDto[]> {
    return firstValueFrom(this.http.get<CategoriaInventarioDto[]>(`${this.API}/inventario/categorias`));
  }

  async createCategoria(nombre: string): Promise<CategoriaInventarioDto> {
    return firstValueFrom(
      this.http.post<CategoriaInventarioDto>(`${this.API}/inventario/categorias`,
        JSON.stringify(nombre), { headers: { 'Content-Type': 'application/json' } })
    );
  }

  async deleteCategoria(id: number): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.API}/inventario/categorias/${id}`));
  }
}
