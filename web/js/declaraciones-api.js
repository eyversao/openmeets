/* OpenMeets — cliente de las declaraciones desde el teléfono del coach (público con código; organizador: gestión). */
import { pedir } from './api.js';
import { detectarNube } from './nube/modo.js';

const r = id => `/api/meets/${encodeURIComponent(id)}`;

export const decl = {
  /** En la nube no hay servidor que valide los códigos: la función se oculta. */
  disponible: async () => !(await detectarNube()),
  entrar: (id, codigo) => pedir('POST', `${r(id)}/coach/entrar`, { codigo }, { reintentos: 0 }),
  declarar: (id, codigo, d) => pedir('POST', `${r(id)}/coach/declarar`, { codigo, ...d }),
  /** Organizador. */
  lista: id => pedir('GET', `${r(id)}/declaraciones`),
  modo: (id, modo) => pedir('PUT', `${r(id)}/declaraciones/config`, { modo }),
  codigos: (id, cuerpo) => pedir('POST', `${r(id)}/declaraciones/codigos`, cuerpo),
  presente: (id, aid) => pedir('POST', `${r(id)}/declaraciones/presente`, { aid }),
  resolver: (id, did, estado) => pedir('PATCH', `${r(id)}/declaraciones/${encodeURIComponent(did)}`, { estado }),
};
