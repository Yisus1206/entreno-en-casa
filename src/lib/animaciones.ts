import datos from '../data/animaciones.json';
import type { Animacion } from './esqueleto';

/** Animaciones por id de ejercicio (o de calentamiento y movilidad). */
export const animaciones = (datos as unknown as { animaciones: Record<string, Animacion> }).animaciones;
