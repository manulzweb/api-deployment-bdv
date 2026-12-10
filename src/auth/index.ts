/**
 * Lo que los demás módulos pueden usar. Importa siempre desde aquí:
 *   import { Requiere, Permiso, AlcanceService, type Usuario } from '../auth/index.js';
 */
export { AuthModule } from './auth.module.js';
export { montarBetterAuth } from './setup/montar-better-auth.js';
export { Requiere } from './decorators/requiere.decorator.js';
export { AlcanceService } from './services/alcance.service.js';
export { Permiso, Rol } from './constants/roles.constant.js';
export type { Usuario, Alcance } from './interfaces/usuario.interface.js';
