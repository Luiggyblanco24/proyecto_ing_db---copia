/**
 * Catálogo de beneficios institucionales para afiliados de SUTENS.
 * 
 * Regla: Solo beneficios confirmados con enfoque de orientación y acompañamiento,
 * sin promesas de resultados ni mención de acuerdos no ratificados.
 */

export const beneficios = [
  {
    id: 'derechos',
    icon: 'shield',
    title: 'Defensa de derechos laborales',
    description: 'Acompañamiento permanente a docentes, directivos y administrativos en la protección de sus derechos laborales y condiciones de trabajo en Norte de Santander.',
    imagenKey: 'derechos',
  },
  {
    id: 'negociacion',
    icon: 'users',
    title: 'Negociación colectiva',
    description: 'Participación activa y organizada en mesas de diálogo e interlocución para canalizar las necesidades y solicitudes prioritarias del magisterio.',
    imagenKey: 'negociacion',
  },
  {
    id: 'asesoria',
    icon: 'scale',
    title: 'Asesoría legal especializada',
    description: 'Orientación y acompañamiento jurídico en el marco normativo docente y trámites laborales ante las entidades educativas correspondientes.',
    imagenKey: 'asesoria',
  },
  {
    id: 'representacion',
    icon: 'map-pin',
    title: 'Representación gremial',
    description: 'Vocería institucional de los trabajadores de la educación en las subdirectivas y ante las autoridades departamentales y municipales.',
    imagenKey: 'representacion',
  },
  {
    id: 'formacion',
    icon: 'book',
    title: 'Programas de bienestar y formación sindical',
    description: 'Espacios de capacitación pedagógica, actualización normativa y actividades de integración para el fortalecimiento personal y colectivo de los afiliados.',
    imagenKey: 'formacion',
  },
];

export const servicios = [
  { id: 'asesoria', title: 'Asesoría laboral', icon: 'scale', brief: 'Orientación y acompañamiento en tus derechos laborales.' },
  { id: 'formacion', title: 'Formación continua', icon: 'book', brief: 'Capacitación y espacios de actualización pedagógica.' },
  { id: 'representacion', title: 'Representación sindical', icon: 'users', brief: 'Defensa de tus intereses ante las instancias pertinentes.' },
  { id: 'bienestar', title: 'Bienestar integral', icon: 'heart', brief: 'Actividades de integración para nuestros afiliados.' },
  { id: 'derechos', title: 'Defensa de derechos', icon: 'shield', brief: 'Respaldo en tus condiciones de trabajo.' },
  { id: 'negociacion', title: 'Negociación colectiva', icon: 'gavel', brief: 'Participación organizada en mesas de diálogo.' },
].map(servicio => ({
  ...servicio,
  description: beneficios.find(b => b.id === (servicio.id === 'bienestar' ? 'formacion' : servicio.id)).description,
}));
