---
title: Estilos de CV personalizados
description: Ve más allá del formulario de Estilo. Edita el archivo de estilo de un CV, escribe un estilo propio, agrega ajustes al formulario de Estilo y conoce lo que se permite y lo que no al generar el PDF.
---

# Estilos de CV personalizados {#custom-resume-styles}

El formulario de Estilo abarca las opciones comunes: papel, márgenes, fuente, color y algunos ajustes de diseño. Cuando
quieres algo que no ofrece, el estilo mismo es un archivo que puedes reescribir. Esta página
explica cómo cambiar un estilo integrado, escribir uno propio y darle ajustes. Es para quienes
se sienten a gusto editando un archivo pequeño de código.

La misma referencia está dentro de la app. Haz clic en el botón del signo de interrogación (“Guía del CV”) en el
encabezado de una pestaña Estilo.

## Decide hasta dónde llegar {#decide-how-far-to-go}

<!-- covers RES-15, RES-114, RES-125, RES-137, RES-138 -->

Un CV o una carta de presentación es una carpeta que contiene `document.md`, tus palabras, y `style.typ`, su estilo.
El estilo está escrito en [typst](https://typst.app/docs/), un lenguaje de composición tipográfica.

Hay tres niveles de control, y cada documento puede estar en cualquiera de ellos. Empieza por el primero y
baja solo cuando un nivel no pueda hacer lo que quieres:

| Nivel | Qué editas | Sirve para |
| :- | :- | :- |
| El formulario de Estilo | Los ajustes al inicio de `document.md` | Papel, márgenes, fuente, color, aspecto de los títulos |
| El archivo de estilo | `style.typ` | Un diseño distinto, ajustes nuevos propios |
| Un estilo avanzado | `pandoc-template.typ` | Decidir en qué parte de la página va cada campo |

Cada documento tiene su propia copia de su estilo, así que no puedes descomponer otro documento por experimentar.
El estilo anterior se conserva en el [historial de versiones](/es/guide/resume-history). Cuando te guste un estilo,
convierte el documento en una [plantilla](/es/guide/resume-markdown#templates) para que los documentos nuevos partan de él.

## Conoce lo que puede cambiar un estilo {#see-what-a-style-can-change}

<!-- covers RES-15, RES-96 -->

La app define el título y el autor del PDF. El estilo decide todo lo demás sobre cómo se ven las palabras:

- la página: tamaño del papel, márgenes, columnas, un pie de página o números de página
- el encabezado: dónde van tu nombre y tus datos de contacto, como centrados, en una línea, en dos columnas
  o en una barra lateral
- los títulos de sección: tamaño, color, mayúsculas, una línea debajo, una barra al lado, una banda de color
- las entradas: cómo se acomodan las partes de una línea `### Puesto | Empresa | Ubicación | Fechas`, como las
  fechas en una columna a la izquierda
- el texto: fuentes, tamaños, grosores, colores y el espacio entre párrafos y viñetas
- las imágenes: un logo o una foto de la carpeta del documento

![El formulario de estilo con los ajustes de página, texto, títulos y encabezado, junto al PDF que cambian.](shot:style-form)

Piensa en quién lee primero un CV. Muchos empleadores pasan los CV por un lector automático, y estos
leen con mayor precisión una sola columna de texto real. Las columnas, las barras laterales y el texto dentro de imágenes
pueden salir revueltos o no salir. Las [revisiones del CV](/es/guide/resumes#check-a-resume-before-you-send-it)
leen tu PDF como lo haría un lector automático, así que hazlas después de cambiar el diseño.

## Edita el archivo de estilo {#edit-the-style-file}

<!-- covers RES-103, RES-118, RES-125, RES-137 -->

Editar el archivo es la forma de lograr un diseño que el formulario no ofrece. El estilo pertenece solo a este
documento, así que un error no afecta nada más.

1. Abre la pestaña Estilo del documento con “Editar estilo” en su menú del clic derecho.
2. Cambia la pestaña de “Formulario” a “Archivo”. Esto muestra `style.typ`.
3. Edita y guarda. El PDF se vuelve a generar cada vez que guardas.

Un error en el estilo aparece en la vista previa como “style.typ, línea 3:” y el mensaje de typst, e “Ir a la
línea” te lleva ahí. El último PDF que salió bien se queda a la vista hasta que el estilo vuelva a funcionar.

Es más fácil cambiar uno de los estilos integrados que empezar con un archivo vacío. Estos son algunos
cambios para mostrar cómo son las cosas. Cada uno reemplaza la parte correspondiente del estilo Classic.

Números de página en el pie:

```typst
set page(
  paper: paper,
  margin: margin,
  footer: context align(center, text(size: 0.8em, counter(page).display("1 of 1", both: true))),
)
```

Títulos de sección sobre una banda de color:

```typst
show heading.where(level: 2): it => block(
  above: 1.1em,
  below: 0.6em,
  width: 100%,
  inset: (x: 0.5em, y: 0.3em),
  fill: accent.lighten(85%),
  text(fill: accent, weight: "bold", upper(it.body)),
)
```

Tu nombre a la izquierda y tus datos de contacto apilados a la derecha:

```typst
if name != none {
  grid(
    columns: (1fr, auto),
    align: (left + bottom, right + bottom),
    text(size: 2.2em, weight: "bold", fill: accent, name),
    text(size: 0.9em, contact.join(linebreak())),
  )
}
```

Fechas en una columna a la izquierda de cada entrada:

```typst
#let entry(title, details, right) = heading(level: 3)[
  #grid(
    columns: (7em, 1fr),
    text(weight: "regular", right),
    [#title#for d in details [#text(weight: "regular")[ · #d]]],
  )
]
```

Para tomar el estilo completo de otra plantilla, usa “Copiar estilo de…” en la pestaña Estilo. Copia
el estilo de esa plantilla sobre el de este documento y no toca tu texto.

## Escribe un estilo desde cero {#write-a-style-from-scratch}

<!-- covers RES-103, RES-136 -->

Cuando ningún estilo integrado se acerca a lo que quieres, escribe el archivo tú. Un `style.typ` tiene que
definir dos cosas, y la app las llama por ti:

- Una función llamada `resume`, o `cover-letter` para una carta de presentación. Recibe los ajustes del documento
  como argumentos con nombre y el documento mismo como último argumento, y devuelve la página.
- Una función llamada `entry`, que dibuja una línea `### a | b | c`.

`resume` y `cover-letter` reciben:

| Argumento | Qué es |
| :- | :- |
| `name` | Tu nombre como contenido, o `none` cuando el documento no tiene `name` |
| `contact` | Una lista de contenido: el correo (como enlace), el teléfono, la ubicación y luego cada enlace |
| `paper` | `"us-letter"` o `"a4"` |
| `margin`, `font-size` | Medidas |
| `accent` | Un color |
| `font`, `line-spacing`, `heading-case`, `heading-rule`, `name-align`, `contact-separator` | Solo se pasan cuando el documento los define, así que dale a cada uno un valor predeterminado |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Solo en cartas de presentación. `address` es una lista de líneas |

`entry(title, details, right)` recibe la primera parte de la línea como `title`, la última como `right` y
las de en medio como la lista `details`. Devuelve un `heading(level: 3)` para que las reglas de los títulos se le sigan
aplicando.

Termina la lista de argumentos con `..rest`. Así, un ajuste que la app agregue después no descompone tu estilo.

Un estilo de CV completo y mínimo:

```typst
#let entry(title, details, right) = heading(level: 3)[
  #title#for d in details [ · #d]#h(1fr)#text(weight: "regular", right)
]

#let resume(
  name: none,
  contact: (),
  accent: rgb("#1f4e79"),
  paper: "us-letter",
  margin: 0.6in,
  font-size: 10.5pt,
  font: "Libertinus Serif",
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  set text(font: font, size: font-size, hyphenate: false)
  show heading.where(level: 2): it => block(above: 1em, text(fill: accent, it.body))
  if name != none {
    text(size: 2em, weight: "bold", fill: accent, name)
    linebreak()
    contact.join[ | ]
  }
  body
}
```

Si un estilo no define una de las funciones, el PDF no se genera y aparece “style.typ no define
entry”. Si su función no acepta un argumento que la app le pasa, aparece “style.typ:
unexpected argument:” y el nombre, algo que `..rest` evita.

## Agrega ajustes propios al formulario de Estilo {#add-your-own-settings-to-the-style-form}

<!-- covers RES-130, RES-132, RES-133, RES-134, RES-136 -->

Un estilo puede declarar ajustes, y el formulario de Estilo muestra entonces un control para cada uno. Así tú, o
cualquier persona con quien compartas la plantilla, puede ajustar el estilo sin abrir el archivo.

Define `settings` en `style.typ`. Cada elemento es una clave y su descripción:

```typst
#let settings = (
  accent: (type: "color", default: rgb("#1f4e79")),
  page-numbers: (type: "boolean", label: "Números de página", group: "Página", default: false),
  gap: (
    type: "length",
    label: "Espacio sobre las secciones",
    group: "Espaciado",
    unit: "in",
    default: 0.2in,
    min: 0in,
    max: 0.5in,
  ),
  columns: (type: "number", default: 1, min: 1, max: 3),
  title-case: (type: "choice", options: ("upper", "as written"), default: "upper"),
  body-font: (type: "font", default: "Libertinus Serif"),
)
```

| Campo | Significado |
| :- | :- |
| `type` | `"color"`, `"length"`, `"number"`, `"boolean"`, `"choice"` o `"font"` |
| `label` | El nombre del control en el formulario. Sin él, se usa la clave |
| `group` | La sección del formulario en la que va el control |
| `default` | Lo que muestra el formulario cuando el documento no ha definido la clave |
| `options` | Para `"choice"`: la lista de donde se elige |
| `unit`, `min`, `max` | Para `"length"`: la unidad de un número solo y sus límites. `"number"` también usa `min` y `max` |

El formulario escribe cada ajuste en el bloque de ajustes de `document.md` con su clave, como
`gap: 0.3in`. Una clave definida llega a tu función como un argumento con nombre de su tipo, así que agrega un
argumento con el mismo nombre y el mismo valor predeterminado: `gap: 0.2in`. Una clave sin definir no se pasa,
y se aplica el valor predeterminado de tu propia función.

Cuando un estilo declara `settings`, el formulario muestra solo esos. Para conservar un control integrado, como
`margin` o `font`, decláralo también. [Reglas de los ajustes declarados](#rules-for-declared-settings) tiene
el resto.

## Agrega typst suelto a un documento {#add-one-off-typst-to-a-document}

<!-- covers RES-96 -->

Para un solo lugar que markdown no puede describir, no necesitas tocar el estilo. Pon código typst en
un bloque delimitado y marcado con `{=typst}` en `document.md`, y va al PDF tal como lo escribiste. Esto agrega
espacio:

````markdown
```{=typst}
#v(1em)
```
````

Y esto pone una lista en dos columnas:

````markdown
```{=typst}
#columns(2, gutter: 1em)[
  - TypeScript
  - Go
  #colbreak()
  - SQL
  - Python
]
```
````

Dentro del bloque escribes typst, y ahí no se lee markdown.

## Escribe un estilo avanzado {#write-an-advanced-style}

<!-- covers RES-102, RES-222 -->

Un estilo recibe tus datos ya repartidos en `name`, `contact` y los demás. Un estilo avanzado
baja un nivel más: es la propia plantilla de pandoc, así que decide dónde queda cada campo del
bloque de ajustes y puede acomodar lo que sea. Pocos CV lo necesitan.

Un documento tiene uno cuando su plantilla venía con un `pandoc-template.typ` en lugar de `style.typ`.

En un estilo avanzado:

- `$body$` es el documento, y `$name$` y las demás claves del bloque de ajustes son variables de
  pandoc. Un `$` literal se escribe `$$`.
- Los ajustes integrados llegan ya revisados, como `$twPaper$`, `$twMargin$`, `$twFontSize$` y `$twAccent$`.
  Los opcionales, como `$twFont$`, solo existen cuando el documento los define, así que compruébalos
  con `$if(twFont)$…$endif$`.
- `$for(twContact)$[$twContact$]$endfor$` da los elementos de contacto.
- Aún tienes que definir `entry`, porque las líneas `###` la llaman.
- Los ajustes que declaraste siguen funcionando. Al convertir, se guardan en un archivo `template-settings.json`
  junto a `pandoc-template.typ`, y el formulario de Estilo los lee de ahí. Edita ese archivo si cambias qué
  ajustes acepta el estilo.

La carpeta de un documento necesita exactamente uno de los dos: `style.typ` o `pandoc-template.typ`.

## Cómo funciona {#how-it-works}

### De markdown a PDF {#from-markdown-to-pdf}

<!-- covers RES-15, RES-125 -->

Para hacer el PDF, la app convierte tu markdown a typst con pandoc, se lo entrega al estilo y
typst compone las páginas. Los dos programas vienen con la app y se ejecutan en tu computadora.

### Reglas de los ajustes declarados {#rules-for-declared-settings}

<!-- covers RES-130, RES-132, RES-133, RES-134 -->

- Cuando un estilo declara `settings`, el formulario muestra solo esos.
- Con un valor fuera de lo que declaraste, el PDF no se genera y un mensaje menciona la clave.
- Las claves que la app usa para el contenido, como `name`, `email` y `company`, no se pueden declarar.
- Los valores se pasan como datos. El texto escrito en los ajustes de un documento nunca puede ejecutarse como código.

### Qué no se permite al generar el PDF {#what-the-renderer-doesn-t-allow}

<!-- covers RES-84, RES-95, RES-96, RES-102, RES-160 -->

Los estilos y las plantillas pueden venir de otras personas, así que la generación del PDF está restringida. Un estilo no
puede salir de su propio documento:

| Límite | Qué significa |
| :- | :- |
| Sin paquetes de typst | `#import "@preview/…"` falla, y no se descarga nada. Todo lo que un estilo necesita tiene que estar escrito en él. |
| Sin archivos de otros lugares | typst solo lee de la carpeta del propio documento, así que una imagen tiene que estar en esa carpeta o en una subcarpeta. |
| Sin fuentes del sistema | El PDF usa las fuentes que vienen con la app y las de la carpeta `.fonts` de tu carpeta de CV. Consulta [Fuentes](/es/guide/resume-markdown#fonts) para agregar una. |
| Sin archivos incluidos ni filtros | Un estilo avanzado no puede traer otro archivo, y un paquete de plantilla compartido con un filtro Lua se rechaza. |
| Tamaño y tiempo | `document.md` puede pesar hasta 5 MB y un estilo, hasta 256 KB. pandoc y typst tienen 60 segundos cada uno para terminar. |

Las fuentes integradas abarcan los alfabetos latino, griego y cirílico. El texto en chino, japonés o coreano y los emojis necesitan una
fuente propia que los incluya.
