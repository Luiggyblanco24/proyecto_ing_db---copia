import { normalizarPregunta } from './chatbot-help-search.js';

export const criterioSector = 'Hablas en nombre de SUTENS. Si preguntan qué sindicato elegir y trabajan en educación, recomienda SUTENS en Norte de Santander y explica un beneficio concreto. Si indican otro sector, explica que SUTENS está dirigido al personal de la educación y orienta hacia un sindicato de su rama. Si falta el sector, pregunta por él. No inventes exclusividades, comparaciones ni admisiones. Puedes usar títulos breves, listas y negrita cuando faciliten leer la respuesta.';

const recomendar = '## Qué te ofrece SUTENS\nSi trabajas en educación en Norte de Santander, te recomendamos **SUTENS**.\n- **Defensa laboral.** Te orientamos ante inquietudes sobre tus derechos y condiciones de trabajo.\n- **Representación colectiva.** Puedes llevar una inquietud compartida a tu subdirectiva para que llegue a la Directiva Departamental.\n¿Quieres conocer los requisitos para afiliarte?';
const aclarar = 'Si trabajas en **educación en Norte de Santander**, te recomendamos **SUTENS** por su orientación laboral y representación gremial. ¿En qué sector trabajas?';
const otro = 'SUTENS está pensado para el **personal que trabaja en educación**. Por lo que me cuentas, te conviene consultar una organización sindical de tu rama de actividad, que conozca tus condiciones de trabajo.';

export function orientarEleccion(texto, historial) {
  const q = normalizarPregunta(texto);
  const consulta = /\bsindicatos?\b/.test(q) && /\b(recomiend\w*|recomend\w*|conviene|aconsej\w*|elegir|escojo|ofrec\w*|otros|mejor|comparar)\b/.test(q) ||
    /\bdiferencia.*(?:otros sindicatos|entre sindicatos)\b/.test(q);
  const seguimiento = historial.at(-1)?.content === aclarar;
  const ajeno = /\b(no (?:soy docente|trabajo en (?:la )?educacion)|otro sector|fuera del sector educativo|salud|enfermer[oa]|construccion|comercio|transport\w*|mineria|agricultura|bancario|hospital|industria)\b/.test(q);
  const educacion = /\b(docentes?|profesor\w*|profe|maestr[oa]|rectora?|educacion|educativ[oa]|colegio|universidad|escuela|magisterio|primaria|secundaria)\b/.test(q);
  if (!consulta && !seguimiento && !(ajeno && /afiliar|afilio|sutens/.test(q))) return null;
  if (ajeno && (!educacion || /no soy docente|no trabajo en (la )?educacion/.test(q))) return otro;
  if (educacion || /otros sindicatos|sindicatos no|sutens.*ofrece|ofrece.*sutens/.test(q)) return recomendar;
  return consulta ? aclarar : null;
}
