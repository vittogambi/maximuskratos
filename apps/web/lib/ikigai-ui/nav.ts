import { getAccessToken } from '@/lib/auth/auth-storage';

/** Salir durante una exploración activa (miembro → Inicio operativo). */
export function ikigaiExitHref(): string {
  return getAccessToken() ? '/panel' : '/ikigai';
}

/** Volver desde la pantalla inicial IKIGAI (miembro → Mi dirección). */
export function ikigaiStartBackHref(): string {
  return getAccessToken() ? '/proposito' : '/ikigai';
}

export function ikigaiStartBackLabel(): string {
  return getAccessToken() ? 'Mi dirección' : 'IKIGAI';
}