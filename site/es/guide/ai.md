---
title: Configuración de la IA
description: Cómo activar las funciones de IA, conectar una herramienta de IA instalada en tu computadora, elegir modelos, ajustar los prompts y qué envía cada función de IA.
---

# Configuración de la IA {#ai-setup}

Las funciones de IA son opcionales. two weeks no tiene una IA propia. Ejecuta una herramienta de IA instalada en
tu computadora y con sesión iniciada en tu propia cuenta, o un modelo que corre en tu computadora, así que
tú eliges la herramienta y puedes ver exactamente qué recibe. Esta página explica cómo conectar una
y probarla, y luego habla de los modelos, los prompts y lo que envía cada función.

## Activa las funciones de IA {#turn-ai-features-on}

<!-- covers SET-6, ONB-8, SET-26 -->

La configuración inicial lo pregunta una vez, en su último paso. Si lo omitiste, abre [Configuración](/es/guide/settings) y
activa “Funciones de IA” en el grupo IA.

Puedes volver a desactivarlas en cualquier momento. Con la opción desactivada, todos los botones y chats de IA se
ocultan y el resto de la app funciona como antes.

## Elige un proveedor {#pick-a-provider}

<!-- covers ONB-13, ONB-14, SET-42 -->

Un proveedor es la herramienta de IA que two weeks ejecuta por ti. Funciona con cuatro herramientas de línea de comandos:

- Claude Code, de Anthropic
- Codex, de OpenAI
- GitHub Copilot, de GitHub
- Antigravity, de Google

Si ya usas una de ellas, casi terminas. Si no:

1. Instala una, siguiendo las instrucciones de quien la hace. Cada una es un programa aparte que funciona con tu
   cuenta y tu plan con esa empresa, así que cualquier costo es entre tú y ella.
2. De regreso en Configuración, busca “Proveedor de IA”. Cuando activas las funciones de IA, la app busca las
   herramientas en tu computadora y muestra las que encuentra. Si instalaste una con la app abierta,
   haz clic en “Volver a revisar”.
3. Elige la que quieras usar.

Todos los proveedores ejecutan todas las funciones excepto una: la investigación de empresas necesita un proveedor
que pueda usar la web, es decir, cualquiera menos “Local model”, y tener activado “Permitir búsqueda web”.
[Qué puede hacer cada proveedor](#what-each-provider-can-do) tiene los detalles.

### Usa un modelo local {#use-a-local-model-instead}

<!-- covers SET-42 -->

Si prefieres que nada salga de tu computadora, elige “Local model” (modelo local) como proveedor. two weeks entonces
ejecuta modelos en tu propia computadora por medio de [Ollama](https://ollama.com). El prompt nunca sale de tu
computadora y no hay cuenta, pero la calidad y la velocidad de las respuestas dependen del modelo y de tu
equipo.

También funciona un servidor como LM Studio, que use la API de OpenAI. Pon su dirección en “Dirección del
servidor”, en Configuración. Solo se acepta una dirección en tu computadora.

## Inicia sesión en tu proveedor {#sign-in-to-your-provider}

<!-- covers SET-66, ONB-17 -->

El proveedor necesita tener la sesión iniciada en tu cuenta con la empresa que lo hace. Cómo hacerlo depende de la
herramienta.

Con Claude Code y Codex, two weeks puede iniciar el proceso. Cuando falta iniciar sesión, Configuración muestra
“No has iniciado sesión en Claude Code” (o “No has iniciado sesión en Codex”) en “Proveedor de IA”.

1. Haz clic en “Iniciar sesión”.
2. Termina en tu navegador. La página de inicio de sesión es de la empresa que hace la herramienta.
3. Con Claude Code, pega el código en la app si la página muestra uno. Con Codex, la app
   se da cuenta sola cuando terminas.

two weeks no conserva el código.

Con GitHub Copilot y Antigravity, inicia sesión en la propia herramienta. Ninguna de las dos puede decirle a la app si
tiene la sesión iniciada. Un modelo local no necesita iniciar sesión.

## Pruébala {#try-it}

<!-- covers JRN-AI-1, JRN-IMP-1, APPS-ADD-16, RES-166 -->

Con un proveedor elegido y la sesión iniciada, aparecen botones de IA en toda la app. Tres buenos lugares para empezar:

- En la página [Bitácora profesional](/es/guide/journal), haz clic en “Importar desde un CV” para que la IA complete tu
  historial laboral con un CV que ya tienes, o en “Entrevístame” en un trabajo para que te pregunte sobre él
  y redacte los destacados.
- Al [agregar una postulación](/es/guide/applications), haz clic en “Leer con IA” para completar una vacante que la
  primera lectura no leyó bien.
- En la página [Documentos](/es/guide/resumes), abre el [chat de IA](/es/guide/resume-ai) en un CV y pide
  un cambio.

La IA nunca guarda nada por su cuenta. El borrador de una entrevista, los elementos importados a la bitácora y la
investigación de empresas esperan tu revisión, y los cambios de un chat a un documento esperan a que los aceptes o los
rechaces.

Cada función envía a tu proveedor solo lo que necesita, y two weeks nunca recibe una copia.
[Qué envía cada función](#what-each-feature-sends) tiene la lista.

## Elige los modelos {#choose-models}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

No tienes que elegir nada: cada función empieza con un modelo predeterminado. Cámbialo cuando quieras otro
de los modelos de tu proveedor para cierto tipo de tarea.

Hay cuatro opciones, y cada una la comparten funciones relacionadas:

| Funciones | Dónde se elige |
| :- | :- |
| Entrevista con IA, Importar desde un CV, ayuda para importar hojas de cálculo | En la ventana de la entrevista o de la importación |
| Chat del CV y chat de preguntas | El botón del engrane en el encabezado del chat |
| “Leer con IA” | Configuración, IA, “Modelo para leer vacantes” |
| Investigación de empresas | Configuración, IA, “Investigación de empresas” |

Algunos modelos también tienen un nivel de razonamiento, de Bajo a Máximo. Con un nivel más alto, el modelo piensa más
tiempo antes de responder.

Cada elección se recuerda. Si cambias de proveedor, se restablecen a los valores predeterminados del nuevo.
[Modelos y sus valores predeterminados](#models-and-their-defaults) enumera lo que ofrece cada proveedor.

## Ajusta los prompts {#adjust-the-prompts}

<!-- covers SET-59..64 -->

Cada función de IA trabaja con instrucciones escritas por la app. Si una función insiste en hacer algo que no
quieres, como usar una ortografía o un tono que no te gusta, puedes ajustar sus instrucciones en
“Prompts”, en el grupo IA de Configuración, una función a la vez. Hay dos formas, y conviene probar primero
la primera.

Para agregar notas, abre la fila de una función y escribe en “Notas”. Dile algo que siempre deba saber o
hacer. Las notas se agregan después de las instrucciones de la app. Es la opción más segura, porque la función
sigue recibiendo el prompt de la app cuando una actualización lo mejora.

Para reemplazar el prompt, activa “Usar mi propio prompt” en “Avanzado” y edita el texto. La función
trabaja entonces con tu texto. Después de él siguen yendo las reglas de escritura de la app, tus notas y el formato de
respuesta que necesita. Cuando una actualización cambia el prompt de la app, la app te muestra qué cambió y te deja tomar
el texto nuevo o conservar el tuyo. “Volver al prompt de la app” lo restablece en cualquier momento.

## Corrige una respuesta que falló {#fix-a-reply-that-failed}

<!-- covers SET-65, SET-67, SET-74 -->

La mayoría de los errores dicen qué hacer. Estos tres son los más frecuentes:

| Lo que ves | Lo que pasó | Qué hacer |
| :- | :- | :- |
| Un mensaje de que no has iniciado sesión en el proveedor | Falta la sesión del proveedor o ya venció. | Inicia sesión de nuevo como se explica arriba y repite lo que estabas haciendo. |
| “La IA no envió nada durante 3 minutos” | La app dejó de esperar una respuesta que se quedó detenida. Una respuesta de chat o de entrevista que sigue generando texto no se corta. | Vuelve a enviar tu mensaje. |
| “La IA perdió el hilo, así que se descartó su respuesta” | Toda respuesta tiene que empezar con un marcador que pide la app y que tú nunca ves. Una respuesta sin él suele significar que la IA perdió de vista sus instrucciones, a menudo en una conversación muy larga, así que la app no muestra nada de ella ni hace ninguno de sus cambios. | Inténtalo de nuevo. |

## Elimina conversaciones de IA antiguas {#delete-old-ai-conversations}

<!-- covers SET-47, RES-212 -->

La app guarda las conversaciones de las entrevistas y el chat de cada documento y de cada pregunta de la postulación en
archivos en tu computadora. Por eso un chat sigue ahí después de cerrar su pestaña o reiniciar la app.

Para borrarlas, ve a “Datos” en Configuración y haz clic en “Eliminar conversaciones antiguas”. Esto elimina todas las
conversaciones que no se han actualizado en 30 días. Las conversaciones que Antigravity guarda en su propio
historial se administran en Antigravity.

## Cómo funciona {#how-it-works}

### A dónde va un prompt {#where-a-prompt-goes}

<!-- covers SET-42 -->

two weeks le entrega un prompt al proveedor en tu computadora, y el proveedor lo envía a la empresa que lo hace:
Anthropic con Claude Code, OpenAI con Codex, GitHub con GitHub Copilot, Google con Antigravity. Eso
se rige por tu contrato con ellas y su política de privacidad. two weeks nunca recibe una copia. Un
modelo local mantiene el prompt en tu computadora.

Los proveedores de IA también pueden guardar una copia de cada conversación en su propio historial. Lo que guardan
depende de ellos, y two weeks no lo sabe ni lo controla.

[Privacidad](/privacy) explica todo lo que sale de tu computadora.

### Qué envía cada función {#what-each-feature-sends}

<!-- covers JRN-AI-1, JRN-AI-12..14, JRN-IMP-1, JRN-IMP-8, APPS-ADD-16, APPS-ADD-29, APPS-IMP-20, APPS-IMP-21, CO-26, RES-166, RES-169, RES-184, RES-185 -->

| Función | Qué hace | Qué se envía |
| :- | :- | :- |
| Entrevista con IA, en la página [Bitácora profesional](/es/guide/journal) | Pregunta sobre un trabajo anterior y redacta destacados con tus respuestas. | Tus mensajes, ese trabajo y sus destacados y, del resto de la bitácora, tu ubicación, enlaces, formación académica, certificaciones, premios, destacados fuera del trabajo, notas y habilidades. Nunca tu correo ni tu teléfono. |
| Importar desde un CV, en la página [Bitácora profesional](/es/guide/journal) | Lee un archivo de CV y propone elementos de la bitácora para que los revises. | El texto del archivo del CV y tu bitácora guardada, para combinarlo con lo que ya hay. |
| “Leer con IA”, al [agregar una postulación](/es/guide/applications) | Lee la página de una vacante y completa sus campos y habilidades. | La página de la vacante y los nombres de las habilidades de tu bitácora. |
| Ayuda para [importar hojas de cálculo](/es/guide/spreadsheet-import) | Relaciona las columnas de tu hoja con los campos o reescribe las filas para que encajen en ellos. | El contenido de la hoja. Sugerir correspondencias envía los encabezados y las primeras 20 filas. |
| [Investigación de empresas](/es/guide/companies) | Busca una empresa en la web y propone datos y notas para que los revises. | El nombre, el sitio web y los datos del perfil de la empresa, y el enlace a reseñas y la calificación que guardaste. Nunca tus notas ni tus postulaciones. |
| [Chat del CV](/es/guide/resume-ai) | Edita un CV o una carta de presentación según lo que pidas. | El documento como está en el editor, su archivo de estilo, las revisiones del CV que tienes activadas, tu bitácora, tu plantilla de CV predeterminada y, si el documento está vinculado a una postulación, la vacante de ese puesto. Claude Code también puede leer los demás documentos de la misma carpeta de CV. |
| [Chat de preguntas](/es/guide/resume-ai) | Redacta o cambia la respuesta a una pregunta de la postulación. | La pregunta y tu respuesta hasta ahora, la vacante de la postulación, lo que la app sabe de la empresa y tu bitácora. |

La investigación de empresas es la única función que entra a la web, y solo con “Permitir búsqueda web” activado.
Tu proveedor consulta información de la empresa y lee las páginas que encuentra, así que el servicio de búsqueda y
esos sitios ven las solicitudes. Claude Code y Antigravity pueden buscar en la web y leer páginas, y nada más: ni
archivos ni comandos. Codex y GitHub Copilot no se pueden limitar de forma tan estricta.

### Qué puede hacer cada proveedor {#what-each-provider-can-do}

<!-- covers SET-42, SET-101, CO-26 -->

Los proveedores difieren en algo que importa aquí: la investigación de empresas funciona con todos los proveedores
menos “Local model”, que no puede usar la web.

También necesita “Permitir búsqueda web”, en el grupo IA de Configuración. Está desactivado hasta que lo activas y
se aplica solo a esta computadora. Si está desactivado, no se puede hacer clic en “Investigar con IA”
en la página de una empresa, que indica el motivo, y la pestaña “Investigación” de la página Empresas no aparece.

Claude Code y Antigravity se pueden limitar solo a herramientas web. Codex y GitHub Copilot no, y Configuración te
lo advierte cuando usas uno de ellos. GitHub Copilot puede abrir páginas web, pero no hacer búsquedas.

### Modelos y sus valores predeterminados {#models-and-their-defaults}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

Los modelos vienen de tu proveedor. Claude Code ofrece Haiku, Sonnet y Opus. Codex y Antigravity
ofrecen los modelos que ellos mismos muestran. GitHub Copilot ofrece solo Auto, que deja que Copilot elija el
modelo. Un modelo local ofrece los modelos instalados en su servidor.

| Funciones | Predeterminado con Claude Code |
| :- | :- |
| Entrevista con IA, Importar desde un CV, ayuda para importar hojas de cálculo | Sonnet, Bajo |
| Chat del CV y chat de preguntas | Opus, Medio |
| “Leer con IA” | Haiku |
| Investigación de empresas | Haiku |
