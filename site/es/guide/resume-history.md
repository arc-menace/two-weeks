---
title: Historial de versiones y copias enviadas
description: Vuelve a una versión anterior de un CV o una carta de presentación, recupera un documento eliminado y registra la versión exacta que enviaste con una postulación.
---

# Historial de versiones y copias enviadas {#version-history-and-sent-copies}

Cada cambio en tu carpeta de CV se conserva en un historial de versiones, sin que tengas que hacer nada. Ven
aquí cuando un cambio salió mal, cuando eliminaste algo que necesitabas o cuando quieras ver exactamente
qué recibió un empleador.

## Consulta y restaura una versión anterior {#see-and-restore-an-earlier-version}

<!-- covers RES-106, RES-107, RES-108 -->

Digamos que la semana pasada quitaste una sección y ahora la quieres de vuelta.

1. Abre el historial del documento con “Historial de versiones” en su menú del clic derecho o con el botón del reloj
   en el encabezado de su pestaña de markdown.
2. Elige una versión. “Cambios” la compara con el documento como está ahora, y “PDF” la muestra
   generada con el estilo que tenía en ese momento. También aparecen las versiones anteriores a un cambio de nombre.
3. Haz clic en “Restaurar esta versión” y confirma.

El texto y el estilo del documento vuelven a esa versión. Puedes probar sin riesgo: la versión que
se reemplaza queda en el historial, y la restauración se agrega como una versión nueva, así que puedes volver atrás otra
vez. Los cambios sin guardar se reemplazan, así que guarda primero si los quieres en el historial.

## Restaura un documento eliminado {#restore-a-deleted-document}

<!-- covers RES-109, RES-156 -->

Un documento eliminado también se puede recuperar desde el historial.

1. Haz clic en el botón “Restaurar un documento eliminado…” (un ícono de reloj), arriba en el panel Documentos.
   Muestra los documentos eliminados de todas las carpetas de CV, del más reciente al más antiguo.
2. Haz clic en “Restaurar” en el que quieras.
3. Vuelve a vincular el documento a su postulación, porque los vínculos con postulaciones no se restauran.

Toda la carpeta regresa a su ruta anterior, como estaba cuando se eliminó.
[Qué escribe una restauración](#what-a-restore-writes) tiene los límites.

## Marca un documento como enviado {#mark-a-document-as-sent}

<!-- covers RES-123, RES-124 -->

Cuando hayas entregado un CV o una carta de presentación, márcalo como enviado. La app registra qué versión
salió y la fecha, para que después puedas ver exactamente qué recibió ese empleador. Eso es útil
antes de una entrevista, cuando el CV ya cambió desde entonces. Puedes seguir editando el documento, y la
copia enviada no cambia.

Para marcar uno, abre la postulación en el panel Documentos de la página Documentos, haz clic derecho en el
documento o archivo adjunto que está debajo y elige “Marcar como enviado”. La app te pide guardar primero si
hay cambios sin guardar. Puedes hacer lo mismo desde la propia postulación. Consulta
[Detalles de la postulación](/es/guide/application-details).

Cuando un documento está marcado, el mismo menú tiene:

- “Abrir versión enviada”, que abre un PDF de solo lectura de la versión que se envió.
- “Volver a marcar como enviado”, que reemplaza el registro con la versión y la fecha de hoy. Úsalo cuando
  envíes una copia actualizada.
- “Quitar marca de enviado”, que quita el registro.

## Cómo funciona {#how-it-works}

Las reglas detrás de esta página, para cuando quieras saber por qué la app hizo lo que hizo.

### Cuándo se registra una versión {#when-a-version-is-recorded}

<!-- covers BG-6, RES-92 -->

La app registra una versión nueva por su cuenta: unos 2 minutos después de la última vez que guardaste, cuando se cierran
las pestañas de un documento y cuando cierras la app. Los cambios que otro programa hace en tus archivos se detectan en
menos de 5 minutos, o la próxima vez que la app inicie si estaba cerrada. Se registran todos los archivos de la carpeta de
un documento, incluidos su estilo y sus imágenes. Los PDF generados no, y tampoco los cambios que nunca guardaste.

### Dónde se guarda el historial {#where-the-history-is-kept}

<!-- covers BG-6, RES-92 -->

No se escribe nada en tu carpeta de CV. El historial está en la carpeta de datos de la app, uno por
cada carpeta de CV, así que un programa de sincronización nunca lo ve. Eso también significa que un respaldo de la carpeta
de CV contiene tus documentos, pero no su historial.

Si un historial se daña y no se puede leer, la app empieza uno nuevo y lo avisa en la página
Documentos. Tus archivos quedan intactos. Solo se pierden las versiones anteriores.

### Qué escribe una restauración {#what-a-restore-writes}

<!-- covers RES-108, RES-109, RES-156 -->

Al restaurar una versión, su texto y su estilo se escriben sobre los del documento, y se conservan los demás
archivos de su carpeta.

La lista de documentos eliminados abarca las últimas 500 entradas del historial, así que un documento eliminado hace
mucho puede no aparecer. Si ahora otra cosa tiene el nombre del documento eliminado, la restauración se rechaza.

### Qué es una copia enviada {#what-a-sent-copy-is}

<!-- covers RES-123, RES-124 -->

La copia enviada es el archivo guardado como estaba cuando lo marcaste. Un archivo adjunto no tiene “Abrir versión
enviada”, porque nunca cambia.
