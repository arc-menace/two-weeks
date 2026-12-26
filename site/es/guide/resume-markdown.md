---
title: Markdown, estilos y plantillas del CV
description: Cómo escribir un CV o una carta de presentación en markdown, cambiar su estilo y sus fuentes, reutilizarlo como plantilla y compartir esa plantilla.
---

# Markdown, estilos y plantillas del CV {#resume-markdown-styles-and-templates}

En two weeks, un CV o una carta de presentación es un archivo de texto que escribes en markdown, más un estilo que lo
convierte en PDF. Esta página explica cómo escribir uno de arriba abajo, cambiar cómo se ve y
reutilizarlo como plantilla para la siguiente postulación. El editor y la vista previa están en
[CV y cartas de presentación](/es/guide/resumes).

En el disco, un documento es una carpeta dentro de tu carpeta de CV, y el nombre de la carpeta es el nombre del
documento. Adentro están `document.md`, tus palabras, y un archivo para el estilo, normalmente `style.typ`. Las imágenes
que agregas van junto a ellos.

## Completa el bloque de ajustes {#fill-in-the-settings-block}

<!-- covers RES-15, RES-17, RES-18, RES-203 -->

`document.md` empieza con un bloque de ajustes (front matter) entre dos líneas `---`. Contiene un
`key: value` (clave y valor) por línea. Aquí van tu nombre y tus datos de contacto, así que empieza por él. En el
editor, “Completar desde la bitácora”, en el menú “Insertar”, los completa con tu perfil de la
[Bitácora profesional](/es/guide/journal).

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
---
```

`name` es el nombre en grande al inicio de la página. `email`, `phone`, `location` y `links` forman la
línea de contacto debajo, en ese orden. Todas las claves son opcionales, así que omite lo que no quieras
mostrar.

`links` es una lista. El elemento más sencillo es solo un sitio, como `github.com/jane`, que se muestra sin
`https://` ni `www.` y es un enlace en el PDF. Para mostrar otro texto, escribe un par `text:` y `url:`
o un enlace de markdown entre comillas, `"[label](site)"`.

Una carta de presentación tiene algunas claves más para la parte de arriba: `date`, `recipient`,
`recipient-title`, `company` y `address`. Una carta de presentación que creas para una postulación ya trae la
empresa y la fecha de hoy.

[Todas las claves de ajustes](#every-settings-key) están al final de esta página.

## Escribe el contenido {#write-the-body}

<!-- covers RES-16, RES-19, RES-38, RES-40, RES-42, RES-96, RES-204 -->

Debajo del bloque de ajustes va markdown normal. Un CV usa además dos convenciones, y los
estilos están hechos en torno a ellas.

Una sección es un título de segundo nivel, como `## Experience`. El estilo Classic lo muestra en
mayúsculas con una línea debajo.

Una entrada, como un trabajo o una escuela, es un título de tercer nivel con sus partes separadas por `|`, todo
en una sola línea:

```markdown
### Puesto | Empresa | Ubicación | Fechas
```

La primera parte va en negritas, las de en medio le siguen después de “·”, y la última queda en el borde
derecho, donde suelen ir las fechas. Con dos partes tienes un título y un lado derecho. Termina la
línea con `|` para no poner nada a la derecha: `### Puesto | Empresa |` muestra “Puesto · Empresa” a la
izquierda.

Debajo de una entrada, escribe viñetas con `- `. Una línea de habilidades es una etiqueta en negritas y texto normal, como
`**Lenguajes:** TypeScript, Go`. Para empezar una página nueva en el PDF, pon `\newpage` (o `\pagebreak`)
en una línea por sí solo.

No tienes que escribir todo esto de memoria. El menú “Insertar” del editor agrega una sección, una entrada
o una línea de habilidades con texto de ejemplo por completar.

Para dar formato dentro de una línea:

| Para obtener | Escribe |
| --- | --- |
| Negritas, cursivas | `**texto**`, `*texto*` |
| Subrayado | `[texto]{.underline}` |
| Tachado | `~~texto~~` |
| Subíndice, superíndice | `~texto~`, `^texto^` |
| Versalitas | `[texto]{.smallcaps}` |
| Enlace | `[texto](https://example.com)` |

Para usar una imagen, pon su archivo en la carpeta del propio documento. Con un archivo de fuera de la carpeta no se
puede generar el PDF.

## Un ejemplo completo {#a-complete-example}

<!-- covers RES-15, RES-16, RES-42 -->

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
  - text: Portafolio
    url: https://jane.dev
accent: "#336699"
---

## Experience

### Senior Engineer | Acme | Denver, CO | Jan 2022 – Present

- Lideré el cambio a un nuevo sistema de facturación.
- Reduje el tiempo de carga de las páginas en **30%**.

## Skills

**Lenguajes:** TypeScript, Go, SQL

## Education

### Licenciatura en Ciencias de la Computación | Universidad Estatal | 2019
```

## Cambia el estilo {#change-the-style}

<!-- covers RES-15, RES-114, RES-118, RES-125, RES-127, RES-128 -->

El PDF de cada documento se genera con el archivo de estilo de su propia carpeta. Una copia conserva su estilo, y cambiar
un documento nunca cambia otro, así que puedes experimentar con libertad. Hay tres formas de cambiar un
estilo. Pruébalas en este orden, porque cada una requiere más trabajo que la anterior.

### Completa el formulario de Estilo {#fill-in-the-style-form}

El formulario abarca el tamaño del papel, los márgenes, la fuente, el color y el aspecto de los títulos, lo que basta para
la mayoría de los CV.

1. Abre el formulario con el botón de la paleta (“Estilo”) en la pestaña de markdown del documento o con “Editar estilo”
   en su menú del clic derecho.
2. Cambia un ajuste y observa cómo se vuelve a generar el PDF.
3. Guarda el documento.

El formulario funciona escribiendo por ti claves de estilo, como `accent: "#336699"` en el ejemplo de arriba, en el
bloque de ajustes. Nunca cambia el archivo de estilo. Así que un cambio en el formulario es un cambio al markdown:
se puede deshacer y hay que guardarlo. [Claves de estilo y sus valores predeterminados](#style-keys-and-their-defaults)
enumera las claves por si prefieres escribirlas.

### Toma el estilo de otra plantilla {#take-another-template-s-style}

Cuando otra plantilla ya se ve como quieres, haz clic en “Copiar estilo de…” en la pestaña Estilo y
elígela. La app copia el archivo de estilo de esa plantilla al documento. La plantilla tiene que ser del
mismo tipo. Tu texto y tus ajustes se quedan como están, y el estilo anterior se conserva en el
[historial de versiones](/es/guide/resume-history).

### Edita el archivo de estilo {#edit-the-style-file}

Para un diseño que el formulario no permite, cambia la pestaña Estilo de “Formulario” a “Archivo” para editar
`style.typ`, que está escrito en typst. Un estilo también puede agregar ajustes propios al formulario de Estilo.
[Estilos de CV personalizados](/es/guide/resume-styling) explica qué puede cambiar un estilo, cómo escribir uno y
los estilos avanzados.

## Fuentes {#fonts}

<!-- covers RES-126, RES-160, RES-161, RES-162 -->

Para cambiar la fuente de un documento, elige una en el campo “Fuente” del formulario de Estilo. El campo muestra
tres grupos:

- Las fuentes que puede usar cualquier documento: Libertinus Serif, New Computer Modern, DejaVu Sans Mono, Source
  Sans 3, Carlito, Liberation Sans y EB Garamond.
- Las fuentes de la carpeta `.fonts` dentro de tu carpeta de CV. Todos los documentos pueden usarlas.
- Las fuentes instaladas en esta computadora, cada una marcada “De esta computadora”.

Para usar un archivo de fuente propio, haz clic en “Agregar fuente…” y elige un archivo `.ttf` u `.otf`.

Cuando un documento menciona una fuente que no está disponible, el PDF se hace de todos modos, con la fuente
alternativa del estilo, y un mensaje arriba de la vista previa dice qué fuente falta.
[Cómo llega una fuente al PDF](#how-a-font-reaches-a-render) explica por qué puede faltar una fuente en
otra computadora y cómo lo evita la app.

## Plantillas {#templates}

<!-- covers RES-45, RES-57, RES-70, RES-71, RES-74, RES-110..113 -->

Cuando un CV ya se lee y se ve bien, conviértelo en el punto de partida del siguiente. Una plantilla es un
documento del que se copian documentos nuevos. Cada tipo (CV, carta de presentación) puede tener cuantas
plantillas quieras, y una de ellas es la predeterminada: aquella de la que parte un documento nuevo a menos que elijas
otra.

Las plantillas están en la pestaña “Plantillas” del panel y se editan como cualquier otro documento.
Haz clic derecho en un documento para cambiar lo que es:

- “Convertir en plantilla” hace del documento una plantilla.
- “Hacer plantilla predeterminada” hace que una plantilla sea la predeterminada. La anterior sigue siendo plantilla.
- “Quitar de las plantillas” vuelve a convertir una plantilla en un documento normal.

Para empezar una plantilla desde cero, haz clic en el + del encabezado “CV” o “Cartas de presentación” de la
pestaña “Plantillas”, que escribe una plantilla inicial Classic nueva.

Algo muy común es tener una plantilla predeterminada con tu CV completo y general, y copiar de ella cada CV
adaptado.

### Lleva los cambios de una plantilla a una copia {#bring-a-template-s-changes-into-a-copy}

Un documento hecho desde una plantilla recuerda de qué plantilla vino y de qué versión. Digamos que
agregas un trabajo nuevo a la plantilla después de hacer tres copias adaptadas. La próxima vez que abras una de
las copias, una barra te ofrece dos opciones:

- “Revisar cambios” muestra cada cambio con “Copiar a este CV” (o “Copiar a esta carta de presentación”).
  Si las líneas anteriores siguen en tu documento, se reemplazan. Si no, el texto
  nuevo se agrega más o menos en la misma línea para que lo muevas a donde corresponda.
- “Marcar como actualizado” no copia nada y oculta la barra hasta que la plantilla vuelva a cambiar.

## Comparte una plantilla {#share-a-template}

<!-- covers RES-85, RES-86, RES-140, RES-164, RES-165 -->

Puedes darle una plantilla a otra persona, o pasarla a otra computadora, como un solo archivo.

Para enviar una:

1. Haz clic derecho en el documento y elige “Exportar…”.
2. Guarda el paquete `.zip`. Contiene el documento, su archivo de estilo, sus imágenes y las fuentes de
   `.fonts` que menciona. Tu propio documento no cambia.
3. Lee el `document.md` del paquete antes de compartirlo. Tu `name`, `email`, `phone`,
   `location` y `links` se cambian por texto de ejemplo, pero el contenido se queda como lo escribiste, así que un
   paquete hecho con tu propio CV sigue teniendo tu historial laboral.

Para instalar una:

1. Haz clic en “Importar plantilla…” en la pestaña “Plantillas” y elige el `.zip`.
2. Revisa la ventana, que muestra el nombre, el tipo y las fuentes de la plantilla, con una vista previa generada en
   su propio estilo.
3. Haz clic en “Instalar”. La plantilla se agrega en el primer nivel de tu carpeta de CV principal, y sus fuentes
   van en `.fonts`.

Si al exportar aparece una ventana “Fuentes con licencia”, consulta
[Qué contiene un paquete compartido](#what-a-shared-package-holds).

## Cómo funciona {#how-it-works}

### Todas las claves de ajustes {#every-settings-key}

<!-- covers RES-15, RES-17, RES-18, RES-153, RES-203 -->

| Clave | Qué es |
| --- | --- |
| `kind` | `resume` o `cover-letter`. Se define al crear el documento. |
| `name` | El nombre en grande al inicio de la página. |
| `email`, `phone`, `location`, `links` | La línea de contacto debajo del nombre, en ese orden. |
| `date`, `recipient`, `recipient-title`, `company`, `address` | La parte de arriba de una carta de presentación, en ese orden. `address` es una lista de líneas. Sin `date`, se muestra la fecha de hoy. |
| `id`, `template`, `template-name`, `forkedFrom` | Las escribe la app. Deja `id` como está. Las demás se explican en [Cómo se marca una plantilla](#how-a-template-is-marked). |

Cada estilo está escrito para un tipo, así que deja `kind` como está. Si lo cambias, no se puede generar el PDF y el error
señala la línea de `kind`. Para cambiar de tipo, haz un documento nuevo desde una plantilla del otro tipo.

### Claves de estilo y sus valores predeterminados {#style-keys-and-their-defaults}

<!-- covers RES-15, RES-131 -->

Estas claves cambian el estilo en los estilos integrados Classic y Sans. El formulario de Estilo las escribe por
ti, y un documento sin ellas usa los valores predeterminados.

| Clave | Valores | Predeterminado |
| --- | --- | --- |
| `paper` | `letter`, `a4` | `letter` |
| `margin` | Una medida en in, cm, mm o pt, hasta 2in | `0.6in`, cartas de presentación `1in` |
| `font` | El nombre de una familia de fuentes | El del estilo |
| `font-size` | De 7 a 16pt | `10.5pt`, cartas de presentación `11pt` |
| `line-spacing` | `tight`, `normal`, `relaxed` | El del estilo |
| `accent` | Un color hexadecimal, como `"#336699"` | `"#1f4e79"` |
| `heading-case` | `upper`, `as-written` | El del estilo |
| `heading-rule` | `true`, `false` | El del estilo |
| `name-align` | `center`, `left` | El del estilo |
| `contact-separator` | `"\|"`, `"·"`, `"•"` | El del estilo |

Pon entre comillas los colores y el `|`, porque de otro modo YAML los lee como otra cosa. Con un
valor que no se puede usar, el PDF no se genera y el error indica la línea, por ejemplo
`No se pudo generar el PDF (línea 4): paper must be letter or a4, not "legal"`.

### Cómo llega una fuente al PDF {#how-a-font-reaches-a-render}

<!-- covers RES-126, RES-160, RES-161 -->

Al generar un PDF nunca se leen directamente las fuentes instaladas en tu computadora. Cuando eliges una fuente
marcada “De esta computadora”, la app copia sus archivos a `.fonts` y luego escribe la clave `font`,
así que el documento conserva su fuente en otra computadora. “Agregar fuente…” hace lo mismo con un archivo tuyo.

### Cómo se marca una plantilla {#how-a-template-is-marked}

<!-- covers RES-57, RES-70, RES-71, RES-74, RES-110 -->

En el archivo, una plantilla se marca en su bloque de ajustes: `template: true` para una plantilla,
`template: default` para la predeterminada y `template-name` para el nombre que se muestra. Un documento hecho desde
una plantilla registra la plantilla y su versión en la clave `forkedFrom`.

Si quitas o eliminas la predeterminada mientras su tipo tiene otras plantillas, la app te pide elegir
la nueva predeterminada.

### Qué contiene un paquete compartido {#what-a-shared-package-holds}

<!-- covers RES-84, RES-85, RES-86, RES-94, RES-140, RES-164, RES-165 -->

Un documento demasiado grande para compartirse, como uno con una imagen de más de 5 MB, no se exporta, y la
app dice por qué.

Las fuentes que vinieron con tu computadora o con Office, como Calibri o Arial, normalmente solo tienen licencia
para esa computadora. Una fuente cuyo propio texto de licencia no menciona una licencia abierta se deja fuera del
paquete, y una ventana “Fuentes con licencia” indica cuáles son. Si marcas “Incluir fuentes con
licencia”, se incluyen de todos modos, lo que puede violar su contrato de licencia.

Cuando un paquete instalado menciona una fuente que no trae y tú tienes esa fuente instalada, la
app la copia de tu computadora.

Las plantillas pueden venir de otras personas, así que un paquete solo puede contener un `document.md`, un archivo de
estilo, archivos de texto de licencias, imágenes y fuentes. Un paquete con cualquier otra cosa, como un filtro Lua, se
rechaza y no se instala nada.
