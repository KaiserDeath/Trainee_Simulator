-- Store exact-source display copy for the built-in course. Studio and
-- staff-authored versions continue to use the reviewed publication workflow.
CREATE TABLE public.hub_builtin_curriculum_locales (
  course_id UUID NOT NULL REFERENCES public.hub_courses(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale = 'es'),
  translations JSONB NOT NULL CHECK (jsonb_typeof(translations) = 'object'),
  PRIMARY KEY (course_id, locale)
);

ALTER TABLE public.hub_builtin_curriculum_locales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_builtin_curriculum_locales FROM PUBLIC, anon, authenticated;

INSERT INTO public.hub_builtin_curriculum_locales (course_id, locale, translations)
SELECT id, 'es', $curriculum$
{
  "A customer's general balance and each individual game balance are separate records.": "El saldo general del cliente y el saldo de cada juego son registros independientes.",
  "A game-side withdrawal reduces the game account credit and increases the independent game wallet.": "Un retiro en el juego reduce el crédito de la cuenta de juego y aumenta el saldo de la billetera del juego.",
  "A passing result requires 100%; unsuccessful attempts may be repeated without resetting completed modules.": "Para aprobar se requiere un 100 %; los intentos no aprobados pueden repetirse sin reiniciar los módulos completados.",
  "A password reset must be tied to the exact assigned game account and an approved platform policy.": "Un restablecimiento de contraseña debe estar vinculado a la cuenta de juego exacta asignada y a una política de plataforma aprobada.",
  "A pending Add Credits request reserves the customer amount immediately; the customer balance and game wallet are separate values.": "Una solicitud pendiente de recarga reserva inmediatamente el importe del cliente; el saldo del cliente y la billetera del juego son valores independientes.",
  "A provisional preview of Trez Backend, licensed game access, operation categories, histories, and the verification-first workflow.": "Introducción provisional al Trez Backend, el acceso a juegos con licencia, las categorías de operaciones, los historiales y el flujo de verificación antes de actuar.",
  "Account Creation": "Creación de cuentas",
  "Account ID Lab": "Laboratorio de identificadores",
  "Add Credits": "Recargar créditos",
  "Add Credits is a verification-first movement. Confirm the assigned customer, game, player, amount, and current history before changing the game-side account.": "La recarga de créditos requiere verificar antes de actuar. Confirma el cliente asignado, el juego, el jugador, el importe y el historial actual antes de modificar la cuenta del juego.",
  "Add Credits preflight checklist": "Lista de verificación previa a una recarga",
  "Add Credits: verify before you act": "Recargar créditos: verificar antes de actuar",
  "Apply completed workflows in a controlled mixed practice. Scheduling, difficulty, timing, remediation, and attempt rules remain approval-gated.": "Aplica los flujos completados en una práctica mixta controlada. Las reglas de programación, dificultad, tiempos, refuerzo e intentos requieren aprobación.",
  "Avoid duplicate actions and preserve accurate, traceable evidence.": "Evita acciones duplicadas y conserva evidencia precisa y verificable.",
  "Backend and Customer Experience": "Backend y experiencia del cliente",
  "Check game-side history and Trez customer history before changing balance or account data.": "Revisa el historial del juego y el historial del cliente en Trez antes de modificar el saldo o la cuenta.",
  "Check the Orion Stars balance and update Trez Backend": "Consultar el saldo de Orion Stars y actualizar el Trez Backend",
  "Checkpoint 1 — Game Platforms": "Control 1 — Plataformas de juegos",
  "Checkpoint 2 — Operations": "Control 2 — Operaciones",
  "Checkpoint 3 — Movements and Customer Experience": "Control 3 — Movimientos y experiencia del cliente",
  "Complete Workflow Orientation": "Introducción al flujo completo",
  "Complete all modules, then reach 100% in a configurable full-shift assessment. Unsuccessful attempts retain evidence and may be retried without resetting module progress.": "Completa todos los módulos y luego alcanza un 100 % en una evaluación configurable de turno completo. Los intentos no aprobados conservan la evidencia y pueden repetirse sin reiniciar el progreso de los módulos.",
  "Complete and officially submit the assigned assessment with a successful result.": "Completa la evaluación asignada con un resultado aprobado y envíalo oficialmente.",
  "Confirm an exact match using the required customer evidence.": "Confirma una coincidencia exacta usando la evidencia requerida del cliente.",
  "Confirm the assigned company and licensed access before opening the exact customer record. Check the request, player and relevant game and Backend histories before changing an account or balance.": "Confirma la empresa y el acceso con licencia asignados antes de abrir el registro exacto del cliente. Revisa la solicitud, el jugador y los historiales relevantes del juego y del Backend antes de modificar una cuenta o un saldo.",
  "Confirm the customer, game, account, and current Backend request before any reset action.": "Confirma el cliente, el juego, la cuenta y la solicitud actual del Backend antes de restablecer una contraseña.",
  "Copy the exact Module 3 username or Mobile ID.": "Copia exactamente el nombre de usuario o el ID móvil del módulo 3.",
  "Create the linked training account": "Crear la cuenta de formación vinculada",
  "Customer records, company and licensed access, Backend history, clear evidence-based communication and escalation.": "Registros de clientes, empresa y acceso con licencia, historial del Backend, comunicación clara basada en evidencia y escalamiento de casos.",
  "Customers use Trez services through companies and licensed access while external game platforms hold individual game accounts.": "Los clientes utilizan los servicios de Trez mediante empresas y accesos con licencia, mientras que las plataformas externas de juegos mantienen las cuentas de cada juego.",
  "Describe how customers, Trez, companies and licenses, and external game platforms interact.": "Describe cómo interactúan los clientes, Trez, las empresas y licencias y las plataformas externas de juegos.",
  "Distinguish a customer's general Trez Backend balance from the balance inside an individual game.": "Distingue el saldo general del cliente en el Trez Backend del saldo de un juego individual.",
  "Do not assume a difficulty, timer, retry, remediation, or scoring rule that has not been published by Trez.": "No suponga reglas de dificultad, tiempo, reintentos, refuerzo ni puntuación que Trez no haya publicado.",
  "Do not change account or balance data during the search-only task.": "No modifique la cuenta ni el saldo durante la tarea de búsqueda.",
  "Do not infer password complexity, generation, reset, recovery, lockout, or escalation rules from the simulator.": "No deduzca del simulador reglas sobre complejidad, generación, restablecimiento, recuperación o bloqueo de contraseñas ni sobre escalamiento de casos.",
  "Do not invent an escalation, cancellation, retry, purchase, cashout, or other financial outcome.": "No invente una derivación, cancelación, reintento, compra, pago de retiro ni otro resultado financiero.",
  "Each executable exception scenario requires a Trez-approved safe outcome before it can be trained or scored.": "Cada escenario ejecutable de excepción requiere una resolución segura aprobada por Trez antes de usarse en una práctica o evaluación.",
  "Exact-player search procedure": "Procedimiento de búsqueda del jugador exacto",
  "Exceptional and Advanced Operations": "Operaciones excepcionales y avanzadas",
  "Exceptional operations practice (policy approval required)": "Práctica de operaciones excepcionales (requiere aprobación de política)",
  "Exceptional operations preflight checklist": "Lista de verificación previa a operaciones excepcionales",
  "Exceptional operations — verify and stop safely": "Operaciones excepcionales: verificar y detenerse de forma segura",
  "Explain the recorded outcome using the verified request and movement evidence. Separate the customer balance from game credit and the loading wallet. Never claim that a missing or uncertain movement succeeded.": "Explica el resultado registrado usando la evidencia verificada de la solicitud y del movimiento. Distingue el saldo del cliente del crédito del juego y de la billetera de recarga. Nunca afirme que se completó un movimiento que no está registrado o es incierto.",
  "Explain why evidence must be checked before repeating a game-side action.": "Explica por qué se debe revisar la evidencia antes de repetir una acción en el juego.",
  "Explain why the general customer balance and a game balance must not be treated as the same balance.": "Explica por qué el saldo general del cliente y el saldo de un juego no deben tratarse como un mismo saldo.",
  "Final Full-Shift Assessment": "Evaluación final de turno completo",
  "Final assessment readiness": "Preparación para la evaluación final",
  "Final full-shift assessment": "Evaluación final de turno completo",
  "Find and positively confirm the exact player produced by Module 3 using the application-controlled Ctrl+F then Ctrl+V procedure.": "Usa Ctrl+F y luego Ctrl+V para encontrar y verificar el jugador que creaste en el módulo 3.",
  "Find the assigned player and read the game-side Credit and Available Balance values.": "Busca al jugador asignado y lee los valores de crédito y saldo disponible en el juego.",
  "Follow assigned access and confirm the customer, license, game, and amount when applicable.": "Usa el acceso asignado y confirma el cliente, la licencia, el juego y el importe cuando corresponda.",
  "Foundation knowledge check": "Comprobación de conocimientos básicos",
  "Golden Dragon": "Golden Dragon",
  "How customers, Trez, companies and licenses, and game platforms interact, and what operators are expected to protect and verify.": "Cómo interactúan los clientes, Trez, las empresas y licencias y las plataformas de juegos, y qué deben proteger y verificar los operadores.",
  "I confirmed the assigned customer and the correct game account.": "Confirmé al cliente asignado y la cuenta de juego correcta.",
  "I confirmed the exact assigned customer, game, and game account.": "Confirmé el cliente, el juego y la cuenta de juego exactos asignados.",
  "I confirmed the requested amount and checked the existing movement history.": "Confirmé el importe solicitado y revisé el historial de movimientos existente.",
  "I identified the exact evidence that is inconsistent, ambiguous, unavailable, or stale.": "Identifiqué la evidencia exacta que es contradictoria, ambigua, no está disponible o está desactualizada.",
  "I understand mixed scheduling remains blocked until Trez approves its rules.": "Entiendo que la programación de operaciones mixtas permanece bloqueada hasta que Trez apruebe sus reglas.",
  "I understand that the customer amount is reserved before game-side approval.": "Entiendo que el importe del cliente se reserva antes de aprobar la acción en el juego.",
  "I understand the game account decreases while the independent game wallet increases.": "Entiendo que el saldo de la cuenta de juego disminuye mientras aumenta el de la billetera del juego.",
  "I understand this executable practice stays blocked until policy approval.": "Entiendo que esta práctica ejecutable permanece bloqueada hasta que se apruebe la política.",
  "I understand unapproved exception scenarios remain blocked.": "Entiendo que los escenarios de excepción no aprobados permanecen bloqueados.",
  "I will approve once after game evidence exists, or cancel once if the movement must stop.": "Aprobaré una sola vez cuando exista evidencia del juego, o cancelaré una sola vez si el movimiento debe detenerse.",
  "I will keep Backend movement history separate from game-side history.": "Mantendré separado el historial de movimientos del Backend del historial del juego.",
  "I will not mutate customer, account, or balance state while evidence is insufficient.": "No modificaré los datos del cliente, la cuenta ni el saldo mientras la evidencia sea insuficiente.",
  "I will not record or expose a password literal in evidence or reports.": "No registraré ni expondré contraseñas en la evidencia ni en los reportes.",
  "I will use only a server-published Trez outcome for this scenario.": "Usaré únicamente una resolución de Trez publicada por el servidor para este escenario.",
  "I will use only a server-published game password policy.": "Usaré únicamente una política de contraseñas del juego publicada por el servidor.",
  "I will use only operations whose learning prerequisites are complete.": "Usaré únicamente operaciones cuyos requisitos previos de aprendizaje estén completos.",
  "I will verify each operation context and current history before acting.": "Verificaré el contexto y el historial actual de cada operación antes de actuar.",
  "If the movement must be stopped before approval, cancel it once so the held customer amount is released exactly once.": "Si el movimiento debe detenerse antes de aprobarlo, cancélalo una sola vez para liberar el importe reservado del cliente una sola vez.",
  "If the movement must be stopped before approval, cancel it once; cancellation does not create a second movement.": "Si el movimiento debe detenerse antes de aprobarlo, cancélalo una sola vez; la cancelación no crea un segundo movimiento.",
  "Keep customer movement history separate from game-side history and preserve exactly-once behavior.": "Mantén separado el historial de movimientos del cliente del historial del juego y asegúrate de que cada acción se ejecute una sola vez.",
  "Keep game-side action history separate from Backend customer movement history.": "Mantén separado el historial de acciones del juego del historial de movimientos del cliente en el Backend.",
  "Keep the Backend result and game-side evidence available for validation.": "Conserva el resultado del Backend y la evidencia del juego para su validación.",
  "Learn the linked account-creation workflow. The native rule lab and simulator application remain unavailable until an approved game policy is published.": "Aprende el flujo vinculado de creación de cuentas. El laboratorio de reglas y su ejecución en el simulador no están disponibles hasta que se publique una política de juego aprobada.",
  "List the context an operator verifies before changing account or balance data.": "Enumera los datos del contexto que un operador verifica antes de modificar una cuenta o un saldo.",
  "Mixed operations — preserve the verification sequence": "Operaciones mixtas: conservar la secuencia de verificación",
  "Mixed practice combines only workflows whose prerequisites and approved boundaries are complete.": "La práctica mixta combina únicamente flujos cuyos requisitos previos y límites aprobados están completos.",
  "Mixed-Operation Practice": "Práctica de operaciones mixtas",
  "Mixed-operation practice (policy approval required)": "Práctica de operaciones mixtas (requiere aprobación de política)",
  "Mixed-operation preflight checklist": "Lista de verificación previa a operaciones mixtas",
  "Module 2 turns the foundation concepts into a visible orientation to Trez Backend and licensed game access.": "El módulo 2 convierte los conceptos básicos en una introducción práctica al Trez Backend y al acceso a juegos con licencia.",
  "Module 3 must keep the originating Backend request, customer, company or license, game, policy version, created player, and final Backend result in one continuous attempt.": "El módulo 3 debe conservar la solicitud de origen del Backend, el cliente, la empresa o licencia, el juego, la versión de política, el jugador creado y el resultado final del Backend en un mismo intento continuo.",
  "Movements: Add Credits and Withdraw Credits change general and game balances through distinct actions and evidence.": "Movimientos: las recargas y los retiros de créditos modifican los saldos generales y del juego mediante acciones y evidencias independientes.",
  "Never place a password literal in ordinary Hub evidence, reports, analytics, or browser persistence.": "Nunca guarde una contraseña en la evidencia habitual del Hub, los reportes, los análisis ni el almacenamiento del navegador.",
  "No account formula shown by a prototype is authoritative until Trez publishes its policy version.": "Ninguna fórmula de cuenta mostrada por un prototipo es oficial hasta que Trez publique su versión de política.",
  "One request, one account, one evidence trail": "Una solicitud, una cuenta y un historial de evidencia",
  "Open the correct licensed game access and player list.": "Abre el acceso al juego con la licencia correcta y la lista de jugadores.",
  "Open the correct licensed game access and positively confirm the player.": "Abre el acceso al juego con la licencia correcta y confirma explícitamente al jugador.",
  "Open the correct licensed game access.": "Abre el acceso al juego con la licencia correcta.",
  "Open the focused Orion Stars Add Credits surface; the timed full simulator is not opened.": "Abre la práctica guiada de recarga de Orion Stars; no se abre el simulador completo cronometrado.",
  "Open the focused Orion Stars Withdraw Credits surface; the timed full simulator is not opened.": "Abre la práctica guiada de retiro de Orion Stars; no se abre el simulador completo cronometrado.",
  "Operation and skill preview": "Introducción a operaciones y habilidades",
  "Operator responsibilities and standards": "Responsabilidades y normas del operador",
  "Operators protect customer funds and account access by verifying context and evidence before taking action.": "Los operadores protegen los fondos del cliente y el acceso a su cuenta verificando el contexto y la evidencia antes de actuar.",
  "Orion Stars": "Orion Stars",
  "Perform one game-side credit, confirm the resulting game evidence, and approve the existing Backend request once.": "Realiza una sola recarga en el juego, confirme la evidencia resultante y aprueba la solicitud existente del Backend una sola vez.",
  "Perform one game-side withdrawal, confirm the resulting game evidence, and approve the existing Backend request once.": "Realiza un solo retiro en el juego, confirme la evidencia resultante y aprueba la solicitud existente del Backend una sola vez.",
  "Perform the Orion Stars Add Credits movement": "Realizar la recarga de créditos de Orion Stars",
  "Perform the Orion Stars Withdraw Credits movement": "Realizar el retiro de créditos de Orion Stars",
  "Perform the game-side credit, confirm the game history, then approve the existing Backend request once.": "Realiza la recarga en el juego, confirme su historial y luego aprueba la solicitud existente del Backend una sola vez.",
  "Perform the game-side withdrawal, confirm the game history, then approve the existing Backend request once.": "Realiza el retiro en el juego, confirme su historial y luego aprueba la solicitud existente del Backend una sola vez.",
  "Perform the requested action only when it is not already present, then recheck the resulting evidence.": "Realiza la acción solicitada solo si aún no se ha realizado y luego vuelve a revisar la evidencia resultante.",
  "Preserve the evidence needed for an approved resolution and leave the state unchanged when it cannot be verified.": "Conserva la evidencia necesaria para una resolución aprobada y mantén el estado sin cambios cuando no pueda verificarse.",
  "Protect credentials and confidentiality, and escalate uncertainty through an approved procedure.": "Protege las credenciales y la confidencialidad, y derive los casos inciertos mediante un procedimiento aprobado.",
  "Provisional operator path through foundations, applied operations, mixed practice, and a policy-gated final full-shift assessment.": "Ruta provisional del operador que comprende fundamentos, operaciones aplicadas, práctica mixta y una evaluación final de turno completo sujeta a una política aprobada.",
  "Receive an actionable operation in Trez Backend.": "Reciba una operación que pueda atenderse en el Trez Backend.",
  "Recognize inconsistent histories, ambiguous matches, unavailable game access, and stale processing states.": "Identifica historiales contradictorios, coincidencias ambiguas, accesos al juego no disponibles y estados de procesamiento desactualizados.",
  "Recognize uncertain or exceptional evidence and stop safely. Executable exception workflows remain blocked until Trez approves each scenario and outcome.": "Identifica evidencia incierta o excepcional y detente de forma segura. Los flujos ejecutables de excepción permanecen bloqueados hasta que Trez apruebe cada escenario y su resolución.",
  "Record the outcome, time, mistakes, assistance, and learning progress.": "Registra el resultado, el tiempo, los errores, la ayuda recibida y el progreso de aprendizaje.",
  "Refresh Balance": "Actualizar saldo",
  "Requests: Create Account, Refresh Balance, and Reset Password require game-specific approved policy.": "Solicitudes: crear cuentas, actualizar saldos y restablecer contraseñas requiere una política aprobada específica para cada juego.",
  "Reset Password": "Restablecer contraseña",
  "Reset Password practice (policy approval required)": "Práctica de restablecimiento de contraseña (requiere aprobación de política)",
  "Reset Password preflight checklist": "Lista de verificación previa a un restablecimiento de contraseña",
  "Reset Password — verify before you act": "Restablecer contraseña: verificar antes de actuar",
  "Return those observed values to the Hub so the server can verify them before recording completion.": "Ingresa esos valores observados en el Hub para que el servidor los verifique antes de registrar la finalización.",
  "Return to Trez Backend and take only a permitted final action.": "Regresa al Trez Backend y ejecute únicamente una acción final permitida.",
  "Review customer information, registered games, and Backend customer history.": "Revisa la información del cliente, sus juegos registrados y su historial en el Backend.",
  "Review each verification point before opening the focused Add Credits surface.": "Revisa cada punto de verificación antes de abrir la práctica guiada de recarga.",
  "Review each verification point before opening the focused Withdraw Credits surface.": "Revisa cada punto de verificación antes de abrir la práctica guiada de retiro.",
  "Review the boundaries before mixed-operation scheduling is enabled.": "Revisa los límites antes de habilitar la programación de operaciones mixtas.",
  "Review the safety checks before a password reset is ever enabled.": "Revisa las comprobaciones de seguridad antes de habilitar un restablecimiento de contraseña.",
  "Review the safety checks before an approved exception workflow is enabled.": "Revisa las comprobaciones de seguridad antes de habilitar un flujo de excepciones aprobado.",
  "Search for Customer": "Buscar al cliente",
  "Search for Customer is a prerequisite skill used to positively identify the correct player before later operations.": "Buscar al cliente es una habilidad previa que permite identificar explícitamente al jugador correcto antes de realizar otras operaciones.",
  "Search for and positively confirm the player account.": "Busca la cuenta del jugador y verifica que sea la correcta.",
  "Search for the Module 3 player": "Buscar al jugador del módulo 3",
  "Search is a read-only verification skill. Module 4 must consume the exact player identifier produced by Module 3.": "La búsqueda es una habilidad de verificación de solo lectura. El módulo 4 debe usar el identificador exacto del jugador generado en el módulo 3.",
  "Start the focused Orion Stars practice surface; the timed full simulator is not opened.": "Inicia la práctica guiada de Orion Stars; no se abre el simulador completo cronometrado.",
  "TRAINER may use Advanced Settings to change duration, operation range, and eligible operation types.": "El capacitador puede usar la configuración avanzada para cambiar la duración, el intervalo de operaciones y los tipos permitidos.",
  "The Account ID Lab teaches an approved structure; it does not create the simulated player.": "El laboratorio de identificadores enseña una estructura aprobada; no crea al jugador simulado.",
  "The Trez operating ecosystem": "El ecosistema operativo de Trez",
  "The complete verification-first workflow": "Flujo completo de verificación antes de actuar",
  "The default assessment lasts 30 minutes and randomly generates 2 to 6 operations.": "La evaluación tiene inicialmente una duración de 30 minutos y genera aleatoriamente entre 2 y 6 operaciones.",
  "The final assessment unlocks only after every prior module is fully completed.": "La evaluación final se habilita únicamente después de completar todos los módulos anteriores.",
  "The selected company or license and the selected game are both part of the operational context.": "La empresa o licencia seleccionada y el juego seleccionado forman parte del contexto de la operación.",
  "The simulator-created identifier becomes a durable CREATED_GAME_ACCOUNT artifact for Module 4.": "El identificador creado por el simulador se conserva como un registro CREATED_GAME_ACCOUNT para el módulo 4.",
  "This focused Add Credits practice is available only when the local Hub practice adapter is configured.": "Esta práctica guiada de recarga solo está disponible cuando el adaptador local de prácticas del Hub está configurado.",
  "This focused Withdraw Credits practice is available only when the local Hub practice adapter is configured.": "Esta práctica guiada de retiro solo está disponible cuando el adaptador local de prácticas del Hub está configurado.",
  "This focused practice is available only when the local Hub practice adapter is configured.": "Esta práctica guiada solo está disponible cuando el adaptador local de prácticas del Hub está configurado.",
  "This practice remains blocked until Trez publishes the game-specific policy and secure reset adapter.": "Esta práctica permanece bloqueada hasta que Trez publique la política específica del juego y el adaptador de restablecimiento seguro.",
  "This preview introduces later learning without defining unapproved account, scoring, or escalation policy.": "Esta vista previa presenta aprendizajes posteriores sin establecer políticas de cuentas, puntuación o derivación que no hayan sido aprobadas.",
  "Transactions, Movements, and Requests represent different categories of work in Trez Backend.": "Transacciones, Movimientos y Solicitudes representan categorías de trabajo diferentes en el Trez Backend.",
  "Transactions: Purchases and Cashouts remain learning-only until Trez defines their simulation scope.": "Transacciones: las compras y los pagos de retiros son solo contenido de aprendizaje hasta que Trez defina su alcance en la simulación.",
  "Trez Backend and licensed game access": "Trez Backend y acceso a juegos con licencia",
  "Trez Training Hub — Operator Foundations": "Trez Training Hub — Fundamentos para operadores",
  "Trez must approve and publish the first game-family account-structure policy before this activity can construct or validate identifiers.": "Trez debe aprobar y publicar la primera política de estructura de cuentas de la familia de juegos antes de que esta actividad pueda construir o validar identificadores.",
  "Understand the verification-first reset workflow. The game-specific policy and executable practice remain blocked until Trez approves them.": "Comprende el flujo de restablecimiento basado en la verificación previa. La política específica del juego y la práctica ejecutable permanecen bloqueadas hasta que Trez las apruebe.",
  "Understanding the Work": "Comprender el trabajo",
  "Use Backend evidence to explain a customer outcome": "Usar evidencia del Backend para explicar un resultado al cliente",
  "Use a focused Orion Stars balance surface to retrieve and verify the game-side balance, then submit the observed value to Trez Backend through the Hub.": "Usa la práctica guiada de saldos de Orion Stars para consultar y verificar el saldo del juego y luego envía el valor observado al Trez Backend mediante el Hub.",
  "Use assigned Backend access and the license required for the operation.": "Usa el acceso al Backend asignado y la licencia requerida para la operación.",
  "Use the application-controlled Ctrl+F shortcut, then paste with Ctrl+V.": "Usa Ctrl+F en la aplicación y pega el identificador con Ctrl+V.",
  "Use the exact assigned game account and requested amount. Do not create a second pending movement for the same customer and game.": "Usa la cuenta de juego exacta asignada y el importe solicitado. No cree un segundo movimiento pendiente para el mismo cliente y juego.",
  "Use these provisional, non-scored self-check prompts to review the concepts in Module 1, then acknowledge completion.": "Usa estas preguntas provisionales de autoevaluación sin puntuación para repasar los conceptos del módulo 1 y luego confirma su finalización.",
  "Using the wrong license, changing the wrong player, or duplicating a financial movement can affect customer funds or account access.": "Usar una licencia incorrecta, modificar al jugador equivocado o duplicar un movimiento financiero puede afectar los fondos del cliente o el acceso a su cuenta.",
  "Vblink": "Vblink",
  "Verify before acting, especially when an operation may already have been completed.": "Verifica antes de actuar, especialmente cuando una operación pueda haberse completado.",
  "Verify operation type, company or license, game, customer or player identifier, amount when applicable, and current status.": "Verifica el tipo de operación, la empresa o licencia, el juego, el identificador del cliente o jugador, el importe cuando corresponda y el estado actual.",
  "Verify the customer and game account, perform the game-side withdrawal, and complete the existing Backend decision without duplicating the movement.": "Verifica al cliente y la cuenta de juego, realice el retiro en el juego y complete la decisión existente en el Backend sin duplicar el movimiento.",
  "Verify the customer and game account, reserve the customer amount, perform the game-side credit, and complete the Backend decision without duplicating the movement.": "Verifica al cliente y la cuenta de juego, reserve el importe del cliente, realice la recarga en el juego y complete la decisión en el Backend sin duplicar el movimiento.",
  "Verify the customer, game account, requested amount, and independent balances before changing the game account.": "Verifica el cliente, la cuenta de juego, el importe solicitado y los saldos independientes antes de modificar la cuenta del juego.",
  "Verify the customer, game account, requested amount, and reservation before changing the game account.": "Verifica el cliente, la cuenta de juego, el importe solicitado y la reserva antes de modificar la cuenta del juego.",
  "Verify the operation type, customer, game, account, amount, current status, and existing evidence before acting.": "Verifica el tipo de operación, el cliente, el juego, la cuenta, el importe, el estado actual y la evidencia existente antes de actuar.",
  "Verify the request and assigned game context before constructing or creating an identifier.": "Verifica la solicitud y el contexto del juego asignado antes de construir o crear un identificador.",
  "When a scenario cannot be safely verified, leave state unchanged and follow an approved outcome.": "Cuando un escenario no pueda verificarse de forma segura, mantenga el estado sin cambios y aplica una resolución aprobada.",
  "When evidence is inconsistent or a match is ambiguous, protect the customer by refusing an unsafe mutation.": "Cuando la evidencia sea contradictoria o una coincidencia sea ambigua, proteja al cliente evitando una modificación insegura.",
  "When histories disagree, preserve the evidence and use the approved reconciliation, cancellation or escalation workflow. Do not repeat an already recorded game movement. Keep passwords and credentials out of ordinary reports and customer notes.": "Cuando los historiales no coincidan, conserve la evidencia y usa el flujo aprobado de conciliación, cancelación o derivación. No repita un movimiento del juego ya registrado. No incluya contraseñas ni credenciales en reportes habituales ni en notas del cliente.",
  "When time expires, the attempt ends as unsuccessful and retains completed and pending-operation evidence.": "Cuando se agota el tiempo, el intento finaliza sin aprobación y conserva la evidencia de las operaciones completadas y pendientes.",
  "Withdraw Credits": "Retirar créditos",
  "Withdraw Credits is a verification-first movement. Confirm the assigned customer, game, player, amount, and current history before changing the game-side account.": "El retiro de créditos requiere verificar antes de actuar. Confirma el cliente asignado, el juego, el jugador, el importe y el historial actual antes de modificar la cuenta del juego.",
  "Withdraw Credits preflight checklist": "Lista de verificación previa a un retiro",
  "Withdraw Credits: verify before you act": "Retirar créditos: verificar antes de actuar"
}
$curriculum$::jsonb
FROM public.hub_courses
WHERE stable_code = 'trez-operator-foundations';

CREATE FUNCTION public.hub_builtin_curriculum_translations(p_course_ids UUID[]) RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT coalesce(jsonb_object_agg(entry.key, entry.value), '{}'::jsonb)
  FROM public.hub_builtin_curriculum_locales AS locale
  CROSS JOIN LATERAL jsonb_each(locale.translations) AS entry
  WHERE locale.course_id = ANY(p_course_ids) AND locale.locale = 'es';
$$;
REVOKE ALL ON FUNCTION public.hub_builtin_curriculum_translations(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_builtin_curriculum_translations(UUID[]) TO service_role;

-- Add display-only companions to the exact shipped seed questions. The
-- original question/choice IDs, answer keys and existing attempt snapshots
-- retain their values. Existing authored companions take precedence.
DO $migration$
BEGIN
  ALTER TABLE public.hub_theory_question_versions DISABLE TRIGGER hub_theory_versions_immutable;
  UPDATE public.hub_theory_question_versions AS version
  SET display_es = companion.es
  FROM jsonb_to_recordset($questions$
[
  {
    "code": "credential-evidence",
    "version": 1,
    "question": "What password evidence may be retained in ordinary training reports?",
    "choices": [
      {
        "id": "literal",
        "label": "The password literal"
      },
      {
        "id": "provided",
        "label": "Only whether the required value was provided or matched"
      },
      {
        "id": "token",
        "label": "A login token containing the credentials"
      }
    ],
    "es": {
      "question": "¿Qué evidencia sobre contraseñas se puede conservar en los reportes habituales de formación?",
      "choices": {
        "literal": "La contraseña en texto visible",
        "provided": "Solo si se ingresó el valor requerido o si coincidía",
        "token": "Un token de acceso que contenga las credenciales"
      }
    }
  },
  {
    "code": "exact-player",
    "version": 1,
    "question": "Which player should receive the assigned account operation?",
    "choices": [
      {
        "id": "similar",
        "label": "The first similarly named player"
      },
      {
        "id": "recent",
        "label": "The most recently used player"
      },
      {
        "id": "exact",
        "label": "The exact verified player in the correct assigned game context"
      }
    ],
    "es": {
      "question": "¿A qué jugador debes aplicar la operación de cuenta asignada?",
      "choices": {
        "similar": "El primer jugador con un nombre parecido",
        "recent": "El jugador utilizado más recientemente",
        "exact": "El jugador verificado en el juego asignado"
      }
    }
  },
  {
    "code": "no-duplicate-credit",
    "version": 1,
    "question": "A matching game movement already exists. What is the safe next step?",
    "choices": [
      {
        "id": "again",
        "label": "Perform the game movement again"
      },
      {
        "id": "evidence",
        "label": "Use the recorded evidence and the permitted Backend decision without posting it again"
      },
      {
        "id": "ignore",
        "label": "Ignore the history"
      }
    ],
    "es": {
      "question": "El historial del juego ya muestra ese movimiento. ¿Cuál es el siguiente paso seguro?",
      "choices": {
        "again": "Realizar nuevamente el movimiento en el juego",
        "evidence": "Usar la evidencia registrada y aplicar la decisión permitida en el Backend sin repetir el movimiento",
        "ignore": "Ignorar el historial"
      }
    }
  },
  {
    "code": "verification-first",
    "version": 1,
    "question": "What must be verified before changing customer credits?",
    "choices": [
      {
        "id": "verify",
        "label": "The exact customer, licensed game access, amount and relevant histories"
      },
      {
        "id": "name",
        "label": "Only the displayed customer name"
      },
      {
        "id": "repeat",
        "label": "Repeat the movement to discover its effect"
      }
    ],
    "es": {
      "question": "¿Qué se debe verificar antes de modificar los créditos del cliente?",
      "choices": {
        "verify": "El cliente correcto, el acceso al juego con licencia, el importe y los historiales pertinentes",
        "name": "Solo el nombre del cliente que se muestra",
        "repeat": "Repetir el movimiento para descubrir su efecto"
      }
    }
  }
]
$questions$::jsonb) AS companion(code TEXT, version INTEGER, question TEXT, choices JSONB, es JSONB)
  WHERE version.stable_code = companion.code
    AND version.version = companion.version
    AND version.author_id IS NULL
    AND version.question = companion.question
    AND version.choices = companion.choices
    AND version.display_es = '{}'::jsonb;
  ALTER TABLE public.hub_theory_question_versions ENABLE TRIGGER hub_theory_versions_immutable;
END;
$migration$;

