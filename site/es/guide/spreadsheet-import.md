---
title: Importar desde una hoja de cálculo
description: Lleva a una búsqueda de empleo las postulaciones que tenías en una hoja de cálculo, paso a paso.
---

# Importar desde una hoja de cálculo {#import-from-a-spreadsheet}

Si antes llevabas tus postulaciones en una hoja de cálculo, no tienes que volver a escribirlas. “Importar
postulaciones” convierte las filas de la hoja en postulaciones y te muestra cada fila antes de guardar
nada. No se guarda nada hasta que presionas el botón de importar en el último paso. Después de eso, una
importación no se puede deshacer, así que el paso de revisión es donde hay que tener cuidado.

## Elige el archivo {#choose-the-file}

<!-- covers APPS-IMP-1..3, APPS-IMP-19, APPS-IMP-32 -->

1. Abre el importador con “Importar postulaciones…” en la sección Datos de
   [Configuración](/es/guide/settings) o con “Importar desde una hoja de cálculo” en “Agregar una postulación”.
2. Elige o suelta tu archivo. Puede ser .csv, .xlsx, .xls u .ods.
3. Revisa “Importar a”. Es la búsqueda de empleo que recibe las postulaciones.

Si el archivo tiene varias hojas, o los nombres de tus columnas no están en la primera fila, ajusta “Hoja”,
“Fila de encabezados” y “Los datos empiezan en la fila” para que la vista previa muestre tus columnas como esperas.

## Relaciona columnas con campos {#match-columns-to-fields}

<!-- covers APPS-IMP-6, APPS-IMP-8, APPS-IMP-18 -->

El paso Columnas muestra cada columna de tu hoja. Para cada una, elige el campo en el que se importa
o “No importar”. Una columna cuyo encabezado es el nombre de un campo, o un sinónimo común, ya aparece
relacionada, así que muchas veces solo confirmas lo que hay. Puesto es el único campo que tienes que relacionar.

![El paso Columnas: cinco columnas con valores de ejemplo, cada una asignada a un campo o a “No importar”, y una vista previa de tres filas.](shot:import-columns)

Tus celdas no necesitan un formato fijo. El importador lee las fechas, el sueldo y lo demás como la gente suele
escribirlos. [Cómo se leen las celdas](#how-cells-are-read) tiene las reglas.

Relaciona la columna de estado si tienes una. Es la que pone cada postulación en el punto correcto de su
línea de tiempo, y los siguientes pasos te preguntan qué significa cada uno de sus valores.

### Usa la IA en una hoja desordenada {#use-ai-on-a-messy-sheet}

<!-- covers APPS-IMP-20..23 -->

Con las funciones de IA activadas, el paso Columnas ofrece dos ayudas.

“Sugerir correspondencias” completa el campo de cada columna y las opciones de estado. Revisa sus sugerencias
antes de continuar.

“Reescribir filas con IA” es para hojas cuyas filas no encajan al relacionar columnas. Las filas reescritas pasan
por la misma revisión que las demás.

Las dos envían el contenido de la hoja al modelo por medio de tu proveedor de IA. Consulta
[Qué envían las ayudas de IA](#what-the-ai-helpers-send).

## Completa lo que falta desde los enlaces de las vacantes {#fill-gaps-from-the-listing-links}

<!-- covers APPS-IMP-24, APPS-IMP-25 -->

Una hoja de cálculo suele tener un enlace y poco más sobre el puesto. Si relacionaste una columna con URL de la vacante,
puedes marcar “Leer la URL de cada vacante para completar la descripción, el sueldo, la modalidad y la fecha de
publicación que falten”. El importador lee entonces los enlaces por ti, igual que la app
[lee una vacante desde un enlace](/es/guide/applications#what-a-link-read-fills) cuando agregas una
postulación.

Una vacante completa solo lo que la hoja dejó vacío. Los valores de la hoja siempre tienen prioridad. Una hoja larga
tarda un rato, y puedes detener la lectura en cualquier momento.

## Di qué significan tus estados {#say-what-your-statuses-mean}

<!-- covers APPS-IMP-9, APPS-IMP-10 -->

Si relacionaste una columna de estado, el paso Estados muestra cada valor que contiene, como “Llamada inicial” o
“No contestaron”. Para cada uno, elige uno de tus estados, “Crear opción” para agregar el valor a
tu lista en [Configuración](/es/guide/settings) o “Ignorar”.

## Revisa e importa {#review-and-import}

<!-- covers APPS-IMP-11, APPS-IMP-12, APPS-IMP-14, APPS-IMP-16 -->

El paso Revisión muestra cada fila como se va a importar. Recórrelo todo antes de importar.

- Desmarca las filas que no quieras.
- Una fila con una advertencia tiene un valor que no se pudo leer, como una fecha de postulación que no es una
  fecha. Se importa sin ese valor.
- Una fila duplicada empieza desmarcada, así que importar dos veces la misma hoja no duplica tu lista.
- Una fila sin puesto no se puede importar.

Luego presiona el botón de importar. Cada fila se guarda por separado, así que una falla no detiene a las demás.
Un resumen muestra las filas que fallaron, con el motivo.

Las postulaciones importadas están en la página [Postulaciones](/es/guide/applications), cada una con una línea de tiempo
hecha con su fecha de postulación y su estado.

## Cómo funciona {#how-it-works}

Las reglas detrás del importador, para cuando una fila no salió como esperabas.

### Límites del archivo y campos {#file-limits-and-fields}

<!-- covers APPS-IMP-4, APPS-IMP-5, APPS-IMP-6 -->

Un archivo puede tener hasta 20 MB y 5,000 filas por hoja.

Los campos son Puesto, Empresa, URL de la vacante, Fecha de postulación, Estado actual, Ubicación, Sueldo,
Descripción, Notas, Jornada, Modalidad, Fecha de publicación, Viajes, Nivel y Origen.

### Cómo se leen las celdas {#how-cells-are-read}

<!-- covers APPS-IMP-8, APPS-IMP-11, APPS-IMP-31 -->

| Campo | Cómo se lee la celda |
| --- | --- |
| Fechas | Una fecha sin año (“May 6”, “5/3”) es la más reciente de esas fechas que no sea posterior a hoy |
| Sueldo | Rangos, “k”, símbolos y códigos de moneda, y números solos. Un número solo se toma como sueldo por hora o anual según su tamaño. Se vuelve el sueldo base de la vacante |
| Jornada, Modalidad | El texto se relaciona con los valores propios de la app |
| Viajes | “25%”, “up to 25%” y “10-20%” (la cifra más alta, 20). “none” y “no travel” son 0 |
| Nivel | Etiquetas como “Senior”, “Sr.” y “Entry level” se vuelven los niveles de la app. Un valor que la app no conoce (“Band 4”) se conserva como está escrito |
| Origen | Un valor que nombra una sugerencia del campo Origen, como “Recomendación”, se guarda como esa sugerencia. Otro texto se conserva como está escrito |

Un valor que no se puede leer se deja vacío, y la fila tiene una advertencia en el paso de revisión.

### Cómo se leen los enlaces de las vacantes {#how-listing-links-are-read}

<!-- covers APPS-IMP-24..26, APPS-IMP-28 -->

El importador lee el enlace de cada fila a la que le falta la descripción, el sueldo, la modalidad o la fecha de
publicación. Entre solicitudes a un mismo sitio pasan 2 segundos. Cuando detienes la lectura, las filas que aún no se leen
conservan los valores de la hoja. Un enlace que no se puede leer no impide que su fila se importe.

Los enlaces de LinkedIn nunca se leen, porque los términos de LinkedIn no lo permiten. Esas filas se importan con los
valores de la hoja.

### Qué envían las ayudas de IA {#what-the-ai-helpers-send}

<!-- covers APPS-IMP-20..23 -->

Las dos ayudas usan el último modelo elegido para la entrevista con IA de la bitácora. “Sugerir correspondencias” envía
los encabezados y las primeras 20 filas de datos. “Reescribir filas con IA” envía las filas de la hoja. Una fila que la IA
considera que no es una postulación no se puede importar. Consulta [Configuración de la IA](/es/guide/ai).

### Duplicados y empresas {#duplicates-and-companies}

<!-- covers APPS-IMP-14, APPS-IMP-15, APPS-IMP-17 -->

Una fila es un duplicado cuando su enlace, o su empresa y su puesto juntos, coinciden con una postulación que ya está
en la búsqueda de empleo o con una fila anterior.

Un nombre de empresa que coincide con una de tus empresas se vincula a ella. La comparación ignora
mayúsculas, puntuación y sufijos legales como “Inc”. Cualquier otro nombre crea una sola empresa nueva, compartida
por todas las filas que la mencionan.

### La línea de tiempo de una postulación importada {#the-timeline-an-imported-application-gets}

<!-- covers APPS-IMP-16 -->

Cada postulación importada empieza con un evento “Guardada” con la fecha de postulación o con el momento de la
importación cuando la fila no tiene una. Una fila con fecha de postulación también recibe un evento “Enviada” en esa
fecha. Después sigue el estado actual de la fila como un evento ya ocurrido, sin fecha, a menos que el evento
“Guardada” o “Enviada” ya lo represente.
