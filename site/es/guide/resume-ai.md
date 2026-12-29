---
title: Chat de IA en la página Documentos
description: Pídele a una IA que adapte un CV a un puesto, arme uno desde tu bitácora, edite un documento o redacte la respuesta a una pregunta de la postulación, y luego revisa lo que hizo.
---

# Chat de IA en la página Documentos {#ai-chat-on-the-documents-page}

Con las funciones de IA activadas, cada documento y cada pregunta de la postulación en la página Documentos tiene un chat.
Tú pides un cambio y la IA propone cambios al documento para que los aceptes o los rechaces.

El chat usa la herramienta de IA que configuraste. Cómo elegir e instalar una está en
[Configuración de la IA](/es/guide/ai).

## Adapta un CV a un puesto {#tailor-a-resume-to-a-job}

<!-- covers RES-166, RES-169, RES-173, RES-176, RES-361 -->

El uso más común es ajustar un CV a una vacante. Empieza con un CV vinculado a una
postulación, para que la IA tenga la vacante con la cual trabajar.

1. Abre el CV y haz clic en el botón de la varita (“Chat de IA”) en el encabezado de su pestaña de markdown. El chat
   se abre debajo del editor.
2. Haz clic en “Adaptar CV”. Inicia una conversación nueva con “Tailor my resume to this job” (Adapta mi CV a este
   puesto).
3. Espera mientras trabaja. Edita el CV, lo acorta si rebasa tu límite de páginas y luego compara
   sus afirmaciones con tu bitácora.
4. Revisa los cambios propuestos y acepta los que quieras. Consulta
   [Revisa los cambios](#review-the-edits).
5. Lee la tarjeta “Verificación de afirmaciones” debajo de la conversación y corrige lo que haya señalado. Consulta
   [Compara las afirmaciones con tu bitácora](#check-claims-against-your-journal).

La IA se basa en tu [bitácora](/es/guide/journal) además del documento, así que puede traer un
destacado que el CV no incluía. Por eso conviene tener una bitácora detallada.
[Qué recibe la IA](#what-the-ai-is-given) tiene la lista completa.

## Arma un CV nuevo desde tu bitácora {#build-a-new-resume-from-your-journal}

<!-- covers RES-235..237, RES-350 -->

La IA también puede escribir un CV desde tu bitácora en lugar de editar uno que ya tienes.

1. Haz clic en el + de “Otros documentos”, o abre el menú de acciones de una postulación, y elige “Nuevo CV con
   IA…”.
2. Elige una plantilla u otro CV para empezar, y luego define el puesto objetivo y el límite de páginas.
3. En “Descripción del puesto”, elige una postulación o pega una vacante. “Ninguna” también funciona.
4. Desmarca las experiencias que no quieras incluir y haz clic en “Crear CV”.

La app crea el documento y la IA lo completa, directamente en el editor. Léelo todo y luego guárdalo
para conservarlo o haz clic en “Descartar” para eliminar el documento.

## Pide cualquier otro cambio {#ask-for-any-other-change}

<!-- covers RES-166, RES-171, RES-174, RES-176 -->

También puedes escribir tu propia petición, o una pregunta sobre el documento, y presionar Enter. “Reduce
esto a una página” y “¿Mi resumen es demasiado largo?” funcionan.

Mientras la IA responde, el editor es de solo lectura. “Detener” termina la respuesta y conserva lo que había escrito
hasta ese momento. Si una respuesta termina mientras estás en otra ventana, un punto en la
pestaña del documento te avisa.

La IA también puede editar el estilo del documento. Un cambio de estilo espera tu revisión en la pestaña Estilo
del documento, y el PDF muestra el estilo nuevo cuando lo aceptas.

## Revisa los cambios {#review-the-edits}

<!-- covers RES-171, RES-172, RES-351..356, RES-371 -->

Cuando termina una respuesta, sus cambios aparecen en lugar del editor como una comparación: las líneas quitadas en rojo y
las agregadas en verde. La vista previa del PDF muestra cómo se vería el documento con ellos.

- “Aceptar” pone un cambio en el documento y lo guarda.
- “Rechazar” deja esa parte como estaba.
- “Aceptar todo” y “Rechazar todo” abarcan todo lo que cambió la respuesta, incluido el estilo.

También puedes enviar otro mensaje mientras hay cambios en espera, y la IA los afina. Para revertir un cambio que
aceptaste, usa el deshacer del propio editor (Ctrl+Z, Cmd+Z en macOS) y luego guarda.

Si prefieres que los cambios vayan directamente al editor, haz clic en el botón del engrane (“Configuración del chat de
IA”) y desactiva “Revisar los cambios de la IA antes de aplicarlos al documento”. Los cambios llegan entonces sin
guardar, como lo que escribes tú, y “Deshacer cambios”, debajo de una respuesta, regresa el documento a como estaba
antes de esa respuesta. Ese botón solo funciona mientras nada haya cambiado desde entonces.

La app también revisa el trabajo de la IA por ti y hace que corrija lo que descompuso. Consulta
[Cómo se revisan los cambios](#how-edits-are-checked).

## Compara las afirmaciones con tu bitácora {#check-claims-against-your-journal}

<!-- covers RES-227..231 -->

Una IA puede exagerar lo que hiciste. La verificación de afirmaciones compara el documento con tu bitácora y tu
CV maestro, y muestra cada afirmación que no tiene respaldo en ellos. Se hace al final de “Adaptar CV”, y
“Verificar afirmaciones”, en el encabezado del chat, la hace en cualquier CV o carta de presentación.

Cada afirmación de la lista dice “No está en tu bitácora” o “Dice más que tu bitácora”, con el motivo.
Corrige las que estén mal. Cuando una afirmación es cierta y a la bitácora solo le falta el detalle, la
tarjeta puede hacerte una pregunta. Respóndela, haz clic en “Enviar respuestas”, y propone cambios a la bitácora para que
los revises y guardes.

La verificación también la hace una IA, así que lee el CV tú antes de enviarlo.

## Redacta respuestas a las preguntas de la postulación {#draft-answers-to-application-questions}

<!-- covers RES-184, RES-185, RES-187 -->

La [pestaña de una pregunta](/es/guide/resumes#answer-application-questions) tiene el mismo chat, con la misma
configuración de modelo. Haz clic en “Redactar respuesta” para iniciar una conversación nueva con “Draft an answer to
this question.” (Redacta una respuesta a esta pregunta). También puedes escribir tu propia petición, como un cambio a la
respuesta que ya tienes.

La IA escribe la respuesta completa en el campo “Respuesta”, y la respuesta se guarda sola, igual que cuando
escribes tú. “Deshacer cambios”, debajo del mensaje de la IA, regresa la respuesta que tenías antes, siempre que
no la hayas cambiado desde entonces.

## Elige un modelo y administra las conversaciones {#pick-a-model-and-manage-conversations}

<!-- covers RES-168, RES-173, RES-212 -->

El botón del engrane (“Configuración del chat de IA”) sirve para elegir el modelo y cuánto razona. Lo que elijas
se aplica a partir de tu siguiente mensaje.

Cada documento tiene su propia conversación, y sigue ahí cuando vuelves al documento.
Cuando una conversación se haya desviado, haz clic en “Nuevo chat” para empezar de cero. El documento se queda como está.

## Cómo funciona {#how-it-works}

Las reglas detrás de esta página, para cuando quieras saber por qué la app hizo lo que hizo.

### Qué recibe la IA {#what-the-ai-is-given}

<!-- covers RES-169, RES-177, RES-178, RES-186, RES-227, RES-236, RES-238 -->

Tu primer mensaje en un documento inicia una sesión, y a la IA se le envía:

- el texto del documento como está en el editor, incluidos los cambios sin guardar
- el archivo de estilo del documento
- tu bitácora
- tu plantilla de CV predeterminada, como tu CV maestro
- la vacante, cuando el documento está vinculado a una postulación
- las revisiones del CV que tienes activadas en [Configuración](/es/guide/settings): el límite de páginas, el límite de
  tamaño del archivo y, con “Imágenes y tablas” activada, la instrucción de acomodar todo sin tablas

Si tu proveedor es Claude Code, la IA también puede leer los demás documentos de la misma carpeta de CV.
Solo cambia el que tienes abierto.

“Verificar afirmaciones” envía el documento, tu bitácora y tu CV maestro. “Nuevo CV con IA…”, de los trabajos de
tu bitácora, envía solo las experiencias laborales que dejaste marcadas.

Los cambios que haces entre mensajes le llegan a la IA con tu siguiente mensaje, así que siempre trabaja con el
documento como está en ese momento.

En el caso de una pregunta, a la IA se le envía la pregunta, su límite de caracteres, tu respuesta hasta ahora, la
vacante de la postulación, lo que la app sabe de la empresa (y de la agencia que publicó el
puesto, si la hay) y tu bitácora.

La IA se ejecuta como una herramienta en tu computadora, con la sesión iniciada en tu propia cuenta. Todo lo que está en
estas listas pasa por esa herramienta al proveedor que elegiste, y two weeks nunca recibe una copia. Consulta
[Privacidad](/privacy).

### Cómo se revisan los cambios {#how-edits-are-checked}

<!-- covers RES-177, RES-178, RES-179, RES-188 -->

Después de una respuesta que hizo cambios, la app genera el resultado y lo revisa. Si los cambios impidieron
generar el PDF, lo hicieron rebasar tu límite de páginas o de tamaño, agregaron una tabla con la revisión “Imágenes y
tablas” activada o repitieron un título, la app se lo dice a la IA, que tiene hasta dos intentos para corregirlo.
Los problemas que quedan aparecen en rojo como “Los cambios dejaron problemas.”

Una respuesta que rebasa el límite de caracteres de una pregunta se le regresa a la IA para que la acorte, hasta dos
veces. Si aún se pasa, el chat dice por cuántos caracteres.

### Cuándo no se hacen los cambios {#when-edits-are-not-made}

<!-- covers RES-181 -->

“Algunos cambios no se pudieron aplicar.” significa que la IA señaló un texto que la app no encontró en el
documento. Los cambios que sí se aplicaron se quedan. “La IA perdió el hilo, así que se
descartó su respuesta” significa que la respuesta no siguió las instrucciones de la app. Envía otro mensaje para continuar.

### Qué conserva una conversación {#what-a-conversation-keeps}

<!-- covers RES-168, RES-173, RES-212 -->

La conversación de un documento se conserva cuando cierras el chat, cierras la pestaña o reinicias la app, y
tu siguiente mensaje la continúa. Se conserva también si renombras o mueves el documento. “Adaptar CV” y
“Redactar respuesta” empiezan de cero antes de enviar su mensaje, igual que “Nuevo chat”.

El modelo y el nivel de razonamiento son ajustes propios del chat de Documentos, aparte de los de la entrevista de la
Bitácora profesional.
