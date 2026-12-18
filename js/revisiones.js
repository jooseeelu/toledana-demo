// Tipos de «cosas para revisar» que deja el importador, con su nombre y una explicación para quien revisa.
// Lo usan la pantalla «Revisar importación» y el informe del importador (herramientas/importar).
// Sin dependencias: funciona en el navegador y en Node.

export const TIPOS_REVISION = {
  numero_repetido: { nombre: "Nº de socio repetido", ayuda: "Dos fichas del Access tienen el mismo número. Mira si son la misma familia o si a una hay que darle otro número." },
  dni_repetido: { nombre: "DNI repetido", ayuda: "El mismo DNI es titular de varias familias. Puede ser la misma familia apuntada dos veces o un error al escribirlo." },
  dni_dudoso: { nombre: "DNI que no cuadra", ayuda: "La letra no corresponde al número o el formato es raro. Se ha guardado tal cual; corrígelo en la ficha si lo sabes." },
  telefono_6_cifras: { nombre: "Teléfono de 6 cifras", ayuda: "Teléfonos antiguos de Ávila. Los que empiezan por 21, 22, 25 o 35 llevan el 920 delante (Vanesa): ponlo con el botón. Los demás, revísalos en su ficha." },
  telefono_dudoso: { nombre: "Teléfono raro", ayuda: "No tiene el formato de un teléfono. Se ha guardado tal cual." },
  hijos_dudosos: { nombre: "Hijos sin separar", ayuda: "No se han podido separar los nombres de los hijos. El texto está en las observaciones de la ficha." },
  colaborador: { nombre: "Colaborador", ayuda: "En el Access figura como colaborador (se le puede pedir ayuda). Ya no se manda a revisar; queda por si se importó antes." },
  sin_numero: { nombre: "Ficha sin nº de socio", ayuda: "No se ha importado porque no tiene número. Si sigue siendo socia, dala de alta a mano." },
  sin_anio: { nombre: "Sin año de pago", ayuda: "No consta ningún año pagado: no se ha creado ningún pago." },
  anio_raro: { nombre: "Año imposible", ayuda: "El año de pago no tiene sentido: no se ha creado ningún pago." },
  forma_pago_dudosa: { nombre: "Forma de pago rara", ayuda: "En la forma de pago ponía algo distinto de «ANUAL». Está copiado en las observaciones." },
  cp_dudoso: { nombre: "Código postal raro", ayuda: "No tiene 5 cifras." },
  localidad_dudosa: { nombre: "Localidad rara", ayuda: "La localidad tiene caracteres extraños." },
  sin_nombre: { nombre: "Titular sin nombre", ayuda: "El titular no tiene nombre en el Access." },
  cuota_rara: { nombre: "Cuota rara", ayuda: "La cuota del Access no es 4, 5 ni 6 €, o está vacía." },
  fecha_dudosa: { nombre: "Fecha rara", ayuda: "Una fecha no se entiende. Está copiada en las observaciones." },
  barrio_dudoso: { nombre: "¿Del barrio?", ayuda: "No se sabe si vive en el barrio; se ha puesto «no»." },
  observaciones_largas: { nombre: "Observaciones recortadas", ayuda: "Las observaciones eran demasiado largas." },
  // Excel de talleres
  hoja_otro_curso: { nombre: "Hoja de otro curso", ayuda: "La hoja es de un curso anterior o de otro cuatrimestre. No se ha importado. Si es del curso actual, avisa." },
  hoja_repetida: { nombre: "Hoja repetida", ayuda: "El taller tiene dos hojas con el mismo horario. Se ha importado la que dice el curso en su nombre." },
  hoja_mensual: { nombre: "Hoja con pagos por meses", ayuda: "Tiene otro formato (un pago por mes). No se ha importado: hay que pasar esos alumnos a mano." },
  hoja_no_leida: { nombre: "Hoja sin tabla de alumnos", ayuda: "No tiene la columna ALUMNO. No se ha importado." },
  horario_dudoso: { nombre: "Horario del grupo", ayuda: "No se ha entendido bien el día o la hora del grupo. Corrígelo en el grupo." },
  aforo_supuesto: { nombre: "Aforo supuesto", ayuda: "La hoja no decía el aforo: se ha puesto 15. Cámbialo si no es así." },
  taller_sin_socio: { nombre: "Alumno sin nº de socio", ayuda: "No se ha importado: búscalo en Socios y apúntalo al grupo a mano." },
  taller_socio_no_encontrado: { nombre: "Nº de socio que no existe", ayuda: "El nº de socio del Excel no está en la lista de socios. No se ha importado." },
  taller_numero_repetido: { nombre: "Nº de socio repetido (taller)", ayuda: "Hay dos familias con ese número. Arregla primero el número y apunta a la persona a mano." },
  taller_persona_nueva: { nombre: "Persona añadida desde un taller", ayuda: "No estaba en su familia y se ha añadido. Revisa el nombre (nombre y apellidos) y si es cónyuge, hijo/a u otra persona." },
  taller_alumno_repetido: { nombre: "Alumno repetido en un grupo", ayuda: "Aparecía dos veces en la misma hoja. Solo se ha importado una vez." },
  taller_no_vino: { nombre: "Del curso pasado, no vino", ayuda: "En el Excel ponía «NO HA VENIDO A APUNTARSE»: estaba copiado del curso pasado. No se ha apuntado; si sí viene, apúntalo a mano." },
  taller_sin_cuota: { nombre: "En un taller sin la cuota del año", ayuda: "Está apuntado, pero su familia no tiene pagada la cuota de socio de este año (o está de baja)." },
  taller_posible_baja: { nombre: "¿Baja de un taller?", ayuda: "Las notas del Excel hablan de baja. Si es así, dale de baja en el grupo." },
  taller_pago_parcial: { nombre: "Pago de taller incompleto", ayuda: "En la hoja por meses (Guitarra) no pagó los cuatro meses del cuatrimestre. Se ha guardado lo que pagó: cobra lo que falte o corrige el pago." },
  taller_pago_dudoso: { nombre: "Pago de taller raro", ayuda: "La columna de pago tenía algo que no es un importe. No se ha creado el pago; el texto está en la nota." },
  taller_pago_sin_importe: { nombre: "Pago de taller sin importe", ayuda: "Consta como pagado, pero no se sabe cuánto. Se ha guardado con importe 0." },
  taller_sobre_aforo: { nombre: "Más apuntados que plazas", ayuda: "En la hoja hay más personas que el aforo. Corrige el aforo del grupo o pasa a lista de espera a quien corresponda." },
  taller_pago_devuelto: { nombre: "Pago de taller devuelto", ayuda: "Las notas dicen que se devolvió el dinero. Si es así, anula el pago." },
};

export const nombreTipo = (tipo) => TIPOS_REVISION[tipo]?.nombre || tipo;
