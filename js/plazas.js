// Quién ocupa plaza y quién entra en la lista de espera (talleres, visitas y excursiones). Sin dependencias.

/**
 * ¿Cuenta esta inscripción o reserva? No, si la familia o la persona están en la papelera, o si la familia está de
 * baja y es algo de ahora o del futuro (lo ya pasado se queda como fue).
 */
export const ocupaPlaza = ({ familia, persona, pasado = false }) =>
  !familia?.en_papelera && !persona?.en_papelera && !(familia?.baja && !pasado);

/**
 * Por orden de llegada: si ya hay alguien esperando, quien llega después espera también, aunque haya un hueco.
 * «libres» son las plazas que quedan, «esperando» cuántas reservas hay en la lista y «personas» cuántas quieren entrar.
 */
export const vaAEspera = ({ libres, esperando, personas = 1, sinLimite = false }) =>
  !sinLimite && (esperando > 0 || libres < personas);
