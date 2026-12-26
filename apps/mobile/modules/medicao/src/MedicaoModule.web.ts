import type { Disponibilidade } from './Medicao.types';

/** No navegador não há sensor de profundidade: só o método da íris. */
const Medicao = {
  async disponibilidade(): Promise<Disponibilidade> {
    let camera = false;
    try {
      const estado = await navigator.permissions?.query({ name: 'camera' as PermissionName });
      camera = estado?.state === 'granted';
    } catch {
      // Safari antigo não conhece a permissão 'camera'.
    }
    return { camera, profundidade: false };
  },

  async pedirPermissaoCamera(): Promise<boolean> {
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      fluxo.getTracks().forEach((faixa) => faixa.stop());
      return true;
    } catch {
      return false;
    }
  },
};

export default Medicao;
