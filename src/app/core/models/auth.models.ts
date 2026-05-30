export interface LoginRequest {
  email: string;
  password: string;
}

export interface CajeroLoginRequest {
  tenantId: string;
  cajeroId: string;
  pin: string;
}

export interface TenantDto {
  id: string;
  nombre: string;
  tipoNegocio: string;
  monedaSimbolo: string;
  rol: string;
  estado?: string;
}

export interface LoginResponse {
  token: string;
  nombre: string;
  rol: string;
  tenantId: string | null;
  tenants: TenantDto[];
}

export type Rol = 'super_admin' | 'owner' | 'admin' | 'supervisor' | 'cajero';
