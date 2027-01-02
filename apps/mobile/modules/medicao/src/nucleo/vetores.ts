import type { Ponto3D, Pose } from './tipos';

export const escalar = (p: Ponto3D, k: number): Ponto3D => ({ x: p.x * k, y: p.y * k, z: p.z * k });
export const subtrair = (a: Ponto3D, b: Ponto3D): Ponto3D => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const meioDe = (a: Ponto3D, b: Ponto3D): Ponto3D => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
export const produtoEscalar = (a: Ponto3D, b: Ponto3D) => a.x * b.x + a.y * b.y + a.z * b.z;
export const produtoVetorial = (a: Ponto3D, b: Ponto3D): Ponto3D => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const unitario = (p: Ponto3D): Ponto3D => escalar(p, 1 / Math.hypot(p.x, p.y, p.z));

/** Direção para onde o rosto aponta, no sistema da câmera (de frente = −z). */
export function frenteDoRosto(pose: Pose): Ponto3D {
  const tg = (graus: number) => Math.tan((graus * Math.PI) / 180);
  return unitario({ x: tg(pose.guinada), y: tg(pose.arfagem), z: -1 });
}
