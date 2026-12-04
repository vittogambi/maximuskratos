/** Vocabulario de variantes. La expectativa no sale de estas listas: sale de product-rules.ts contrastada con los casos base. */

export const PURE_CLOCKS = ['FRI_PREV', 'MON_BOUNDARY', 'MON_LATE', 'SUN_PREV', 'WED_PREV'] as const;

export const OPEN_CLOCKS = ['FRI_CUR', 'WED_CUR'] as const;

export const RECORD_PATTERNS = ['none', 'some-done', 'all-not-done', 'gaps'] as const;

export const CUE_VARIANTS = ['keep', 'jueves', 'martes', 'none'] as const;

export const DIRECTION_VARIANTS = ['absent', 'linked', 'changed'] as const;

export const OCCASION_VARIANTS = ['2', '3', '4', '5'] as const;

export const QUANTITY_VARIANTS = ['absent', 'two', 'equal', 'above'] as const;

export const HEAVY_VARIANTS = ['absent', 'times', 'minutes', 'action'] as const;

export const DISCARD_PROBES = [
  { name: 'clock', value: 'NOT_IN_ORACLE', reason: 'UNSPECIFIED_CALENDAR' },
  { name: 'quantity', value: 'zero', reason: 'INCOMPATIBLE_QUANTITY' },
] as const;

/**
 * Cruces de riesgo escritos a mano.
 * Apuntan a casos base. No son una muestra generada.
 */
export const RISK_CROSSINGS = [
  { id: 'RX-01', caseId: 'AH-F02-001', decision: 'ASK', question: 'OCCASIONS_FIT', note: 'Hizo 2 de 4 y no declaró cantidad. No se propone 2.' },
  { id: 'RX-02', caseId: 'AH-F02-002', decision: 'PROPOSE', params: { occasionsPerWeek: 2, minutesPerOccasion: 30 }, note: 'Declaró que le caben dos. Se conservan los minutos.' },
  { id: 'RX-03', caseId: 'AH-F05-001', decision: 'UNAVAILABLE', destination: 'CUE_EDITOR', note: 'Mover no se resuelve aligerando ni reescribiendo el jueves.' },
  { id: 'RX-04', caseId: 'AH-F06-001', decision: 'UNAVAILABLE', note: '«Solo los martes puedo» no convierte el cuándo «jueves» en un cambio resuelto.' },
  { id: 'RX-05', caseId: 'AH-F06-005', decision: 'UNAVAILABLE', ruleId: 'R-MOVE-NOT-REDUCE', note: 'Un día disponible no equivale a bajar la frecuencia.' },
  { id: 'RX-06', caseId: 'AH-F04-006', decision: 'PROPOSE', note: 'Bajar minutos no activa la mínima ni cambia el indicador.' },
  { id: 'RX-07', caseId: 'AH-F07-004', decision: 'PROPOSE', params: { occasionsPerWeek: 3, minutesPerOccasion: 10 }, note: 'Coincidir en las veces con la mínima no baja los minutos.' },
  { id: 'RX-08', caseId: 'AH-F10-001', decision: 'ASK', question: 'OCCASIONS_FIT', note: 'Confirmó la duración. Se descartan los minutos.' },
  { id: 'RX-09', caseId: 'AH-F10-002', decision: 'ASK', question: 'HEAVY_BY', note: 'El texto viejo de cuidado no descarta opciones.' },
  { id: 'RX-10', caseId: 'AH-F10-003', decision: 'NO_PROPOSAL', note: 'La dirección cambió y quiere mantener. No hay pregunta nueva.' },
  { id: 'RX-11', caseId: 'AH-F10-004', decision: 'PROPOSE', note: 'La dirección no es pertinente. La cantidad sí.' },
  { id: 'RX-12', caseId: 'AH-F10-005', decision: 'PROPOSE', note: 'Sin dirección el mismo ajuste se puede hacer.' },
  { id: 'RX-13', caseId: 'AH-F04-003', decision: 'PROPOSE', appliesFrom: '2026-11-16', note: 'Hoy es lunes. Ese lunes cuenta.' },
  { id: 'RX-14', caseId: 'AH-F07-003', decision: 'PROPOSE', appliesFrom: '2026-11-23', note: 'Revisión tardía. No entra el lunes 16, que ya pasó.' },
  { id: 'RX-15', caseId: 'AH-F11-001', execution: 'PENDING_HTTP', note: 'La pérdida de otra decisión pendiente no está cubierta por funciones puras.' },
  { id: 'RX-16', caseId: 'AH-F11-004', execution: 'PENDING_BROWSER', appliesFrom: '2026-11-23', note: 'Cerrar la semana abierta queda para el navegador.' },
  { id: 'RX-17', caseId: 'AH-F02-006', domainRelation: 'PRODUCT_GAP', note: 'La expectativa conserva la semana del 9 aunque el comando la mueva.' },
] as const;
