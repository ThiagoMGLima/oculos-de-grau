import { NativeModule, requireNativeModule } from 'expo';

import type { Disponibilidade } from './Medicao.types';

declare class MedicaoModule extends NativeModule<Record<never, never>> {
  disponibilidade(): Promise<Disponibilidade>;
  pedirPermissaoCamera(): Promise<boolean>;
}

export default requireNativeModule<MedicaoModule>('Medicao');
