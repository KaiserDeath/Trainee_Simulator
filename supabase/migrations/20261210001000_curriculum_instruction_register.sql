-- Bring the shipped Spanish instructions into consistent tú register.
-- Match the exact previously seeded sources and translations.
WITH edits AS (
  SELECT *
  FROM jsonb_to_recordset($edits$
[
  {
    "source": "Protect credentials and confidentiality, and escalate uncertainty through an approved procedure.",
    "previous": "Protege las credenciales y la confidencialidad, y derive los casos inciertos mediante un procedimiento aprobado.",
    "es": "Protege las credenciales y la confidencialidad. Si tienes dudas, escala el caso según el procedimiento aprobado."
  },
  {
    "source": "Receive an actionable operation in Trez Backend.",
    "previous": "Reciba una operación que pueda atenderse en el Trez Backend.",
    "es": "Recibe en Trez Backend una operación que puedas atender."
  },
  {
    "source": "Return to Trez Backend and take only a permitted final action.",
    "previous": "Regresa al Trez Backend y ejecute únicamente una acción final permitida.",
    "es": "Regresa a Trez Backend y realiza solo una acción final permitida."
  },
  {
    "source": "Do not change account or balance data during the search-only task.",
    "previous": "No modifique la cuenta ni el saldo durante la tarea de búsqueda.",
    "es": "Durante esta búsqueda, evita modificar la cuenta o el saldo."
  },
  {
    "source": "Use the exact assigned game account and requested amount. Do not create a second pending movement for the same customer and game.",
    "previous": "Usa la cuenta de juego exacta asignada y el importe solicitado. No cree un segundo movimiento pendiente para el mismo cliente y juego.",
    "es": "Usa la cuenta de juego asignada y el importe exacto solicitado. Evita crear otro movimiento pendiente para el mismo cliente y juego."
  },
  {
    "source": "Perform the game-side credit, confirm the game history, then approve the existing Backend request once.",
    "previous": "Realiza la recarga en el juego, confirme su historial y luego aprueba la solicitud existente del Backend una sola vez.",
    "es": "Recarga en el juego, verifica el movimiento en su historial y aprueba una sola vez la solicitud abierta en Trez Backend."
  },
  {
    "source": "Perform one game-side credit, confirm the resulting game evidence, and approve the existing Backend request once.",
    "previous": "Realiza una sola recarga en el juego, confirme la evidencia resultante y aprueba la solicitud existente del Backend una sola vez.",
    "es": "Haz una sola recarga en el juego. Verifica la evidencia y aprueba una sola vez la solicitud abierta en Trez Backend."
  },
  {
    "source": "Perform the game-side withdrawal, confirm the game history, then approve the existing Backend request once.",
    "previous": "Realiza el retiro en el juego, confirme su historial y luego aprueba la solicitud existente del Backend una sola vez.",
    "es": "Retira los créditos en el juego, verifica el movimiento en su historial y aprueba una sola vez la solicitud abierta en Trez Backend."
  },
  {
    "source": "Perform one game-side withdrawal, confirm the resulting game evidence, and approve the existing Backend request once.",
    "previous": "Realiza un solo retiro en el juego, confirme la evidencia resultante y aprueba la solicitud existente del Backend una sola vez.",
    "es": "Haz un solo retiro en el juego. Verifica la evidencia y aprueba una sola vez la solicitud abierta en Trez Backend."
  },
  {
    "source": "Do not infer password complexity, generation, reset, recovery, lockout, or escalation rules from the simulator.",
    "previous": "No deduzca del simulador reglas sobre complejidad, generación, restablecimiento, recuperación o bloqueo de contraseñas ni sobre escalamiento de casos.",
    "es": "Consulta la política aprobada sobre complejidad, generación, restablecimiento, recuperación o bloqueo de contraseñas y escalamiento de casos. Evita deducir esas reglas del simulador."
  },
  {
    "source": "Never place a password literal in ordinary Hub evidence, reports, analytics, or browser persistence.",
    "previous": "Nunca guarde una contraseña en la evidencia habitual del Hub, los reportes, los análisis ni el almacenamiento del navegador.",
    "es": "Nunca guardes contraseñas en la evidencia habitual del Hub, los reportes, los análisis ni el almacenamiento del navegador."
  },
  {
    "source": "Do not invent an escalation, cancellation, retry, purchase, cashout, or other financial outcome.",
    "previous": "No invente una derivación, cancelación, reintento, compra, pago de retiro ni otro resultado financiero.",
    "es": "Sigue los procedimientos autorizados para escalar, cancelar o reintentar operaciones. Evita suponer el resultado de una compra, un pago de retiro u otra operación financiera."
  },
  {
    "source": "When evidence is inconsistent or a match is ambiguous, protect the customer by refusing an unsafe mutation.",
    "previous": "Cuando la evidencia sea contradictoria o una coincidencia sea ambigua, proteja al cliente evitando una modificación insegura.",
    "es": "Si la evidencia es contradictoria o hay dudas sobre una coincidencia, protege al cliente y detén los cambios de cuenta o saldo que no puedas verificar."
  },
  {
    "source": "Explain the recorded outcome using the verified request and movement evidence. Separate the customer balance from game credit and the loading wallet. Never claim that a missing or uncertain movement succeeded.",
    "previous": "Explica el resultado registrado usando la evidencia verificada de la solicitud y del movimiento. Distingue el saldo del cliente del crédito del juego y de la billetera de recarga. Nunca afirme que se completó un movimiento que no está registrado o es incierto.",
    "es": "Explica el resultado registrado con la evidencia verificada de la solicitud y del movimiento. Distingue el saldo del cliente, los créditos del juego y la billetera de recarga. Evita afirmar que un movimiento se completó si no aparece en el historial o no puedes verificarlo."
  },
  {
    "source": "When histories disagree, preserve the evidence and use the approved reconciliation, cancellation or escalation workflow. Do not repeat an already recorded game movement. Keep passwords and credentials out of ordinary reports and customer notes.",
    "previous": "Cuando los historiales no coincidan, conserve la evidencia y usa el flujo aprobado de conciliación, cancelación o derivación. No repita un movimiento del juego ya registrado. No incluya contraseñas ni credenciales en reportes habituales ni en notas del cliente.",
    "es": "Si los historiales no coinciden, conserva la evidencia y sigue el procedimiento aprobado para conciliar, cancelar o escalar el caso. Evita repetir un movimiento que ya figure en el historial del juego. Mantén las contraseñas y credenciales fuera de los reportes habituales y de las notas sobre el cliente."
  },
  {
    "source": "Do not assume a difficulty, timer, retry, remediation, or scoring rule that has not been published by Trez.",
    "previous": "No suponga reglas de dificultad, tiempo, reintentos, refuerzo ni puntuación que Trez no haya publicado.",
    "es": "Aplica únicamente las reglas publicadas por Trez sobre dificultad, tiempos, reintentos, refuerzo y puntuación."
  },
  {
    "source": "When a scenario cannot be safely verified, leave state unchanged and follow an approved outcome.",
    "previous": "Cuando un escenario no pueda verificarse de forma segura, mantenga el estado sin cambios y aplica una resolución aprobada.",
    "es": "Si tienes dudas sobre la evidencia, conserva el estado actual y sigue el procedimiento aprobado para ese caso."
  },
  {
    "source": "Verify the customer and game account, reserve the customer amount, perform the game-side credit, and complete the Backend decision without duplicating the movement.",
    "previous": "Verifica al cliente y la cuenta de juego, reserve el importe del cliente, realice la recarga en el juego y complete la decisión en el Backend sin duplicar el movimiento.",
    "es": "Verifica al cliente y la cuenta de juego. Reserva el importe del cliente, recarga en el juego y registra la decisión en Trez Backend sin repetir el movimiento."
  },
  {
    "source": "Verify the customer and game account, perform the game-side withdrawal, and complete the existing Backend decision without duplicating the movement.",
    "previous": "Verifica al cliente y la cuenta de juego, realice el retiro en el juego y complete la decisión existente en el Backend sin duplicar el movimiento.",
    "es": "Verifica al cliente y la cuenta de juego. Retira los créditos en el juego y resuelve la solicitud existente en Trez Backend sin repetir el movimiento."
  },
  {
    "source": "Use these provisional, non-scored self-check prompts to review the concepts in Module 1, then acknowledge completion.",
    "previous": "Usa estas preguntas provisionales de autoevaluación sin puntuación para repasar los conceptos del módulo 1 y luego confirma su finalización.",
    "es": "Repasa los conceptos del módulo 1 con estas preguntas provisionales de autoevaluación. Las preguntas no reciben puntuación. Cuando termines, confirma que completaste la actividad."
  },
  {
    "source": "Transactions: Purchases and Cashouts remain learning-only until Trez defines their simulation scope.",
    "previous": "Transacciones: las compras y los pagos de retiros son solo contenido de aprendizaje hasta que Trez defina su alcance en la simulación.",
    "es": "Transacciones: las compras y los pagos de retiro se estudian como conceptos hasta que Trez defina qué se podrá practicar en el simulador."
  },
  {
    "source": "Start the focused Orion Stars practice surface; the timed full simulator is not opened.",
    "previous": "Inicia la práctica guiada de Orion Stars; no se abre el simulador completo cronometrado.",
    "es": "Abre la práctica guiada de Orion Stars. Esta actividad se realiza fuera de la simulación completa con tiempo límite."
  },
  {
    "source": "Open the focused Orion Stars Add Credits surface; the timed full simulator is not opened.",
    "previous": "Abre la práctica guiada de recarga de Orion Stars; no se abre el simulador completo cronometrado.",
    "es": "Abre la práctica guiada de recarga de créditos de Orion Stars. Esta actividad se realiza fuera de la simulación completa con tiempo límite."
  },
  {
    "source": "Open the focused Orion Stars Withdraw Credits surface; the timed full simulator is not opened.",
    "previous": "Abre la práctica guiada de retiro de Orion Stars; no se abre el simulador completo cronometrado.",
    "es": "Abre la práctica guiada de retiro de créditos de Orion Stars. Esta actividad se realiza fuera de la simulación completa con tiempo límite."
  },
  {
    "source": "If the movement must be stopped before approval, cancel it once so the held customer amount is released exactly once.",
    "previous": "Si el movimiento debe detenerse antes de aprobarlo, cancélalo una sola vez para liberar el importe reservado del cliente una sola vez.",
    "es": "Si debes detener el movimiento antes de aprobarlo, cancélalo una sola vez para liberar el importe reservado del cliente."
  },
  {
    "source": "If the movement must be stopped before approval, cancel it once; cancellation does not create a second movement.",
    "previous": "Si el movimiento debe detenerse antes de aprobarlo, cancélalo una sola vez; la cancelación no crea un segundo movimiento.",
    "es": "Si debes detener el movimiento antes de aprobarlo, cancélalo una sola vez. La cancelación no crea otro movimiento."
  },
  {
    "source": "A passing result requires 100%; unsuccessful attempts may be repeated without resetting completed modules.",
    "previous": "Para aprobar se requiere un 100 %; los intentos no aprobados pueden repetirse sin reiniciar los módulos completados.",
    "es": "Para aprobar, necesitas un 100 %. Si no apruebas, puedes volver a intentarlo y conservar los módulos que ya completaste."
  }
]
$edits$::jsonb) AS entry(source TEXT, previous TEXT, es TEXT)
), updates AS (
  SELECT locale.course_id, jsonb_object_agg(edits.source, edits.es) AS translations
  FROM public.hub_builtin_curriculum_locales AS locale
  JOIN public.hub_courses AS course ON course.id = locale.course_id
  CROSS JOIN edits
  WHERE course.stable_code = 'trez-operator-foundations'
    AND locale.locale = 'es'
    AND locale.translations->>edits.source = edits.previous
  GROUP BY locale.course_id
)
UPDATE public.hub_builtin_curriculum_locales AS locale
SET translations = locale.translations || updates.translations
FROM updates
WHERE locale.course_id = updates.course_id AND locale.locale = 'es';

