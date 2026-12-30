---
title: Línea de comandos
description: Usa el comando two-weeks en una terminal para ver, agregar y actualizar postulaciones, trabajar con tu bitácora y tus CV, deshacer eliminaciones y automatizar tu búsqueda de empleo con scripts.
---

# Línea de comandos {#command-line}

two weeks incluye un comando, `two-weeks`, que hace en una terminal casi todo lo que hace la ventana:
ver y agregar postulaciones, registrar entrevistas y ofertas, editar tu bitácora, escribir y exportar
CV, y cambiar ajustes. Es para quienes prefieren una terminal, y para scripts. Esta página
deja el comando funcionando y luego recorre las tareas en las que más sirve. Para que un agente de IA
lo use por ti, consulta [Agentes de IA (MCP)](/es/guide/mcp).

## Activa el comando {#turn-the-command-on}

<!-- covers SET-120, SET-121, CLI-201..203 -->

El comando viene con la app instalada. Cómo llega a tu terminal depende de tu sistema.

En Windows, instalar la app lo activa. Abre una terminal nueva y ahí está.

En macOS, abre [Configuración](/es/guide/settings) y activa “Usar two-weeks en una terminal” en el
grupo “Línea de comandos”. macOS pide la contraseña de tu Mac, porque el comando se pone en una carpeta
del sistema. La app tiene que estar antes en tu carpeta Aplicaciones.

En Linux, el paquete deb o rpm instala el comando junto con la app.

Después de activarlo, abre una terminal nueva. Una terminal que ya estaba abierta no ve el
comando. Luego comprueba que funciona:

```sh
two-weeks status
```

Indica si la app está en ejecución. “Not running.” está bien: el comando inicia la app por su cuenta
cuando la necesita.

En Windows y macOS, “Nombre corto”, en el mismo grupo, le da al comando un segundo nombre más corto. Al
principio es `tw`, así que `tw apps list` es lo mismo que `two-weeks apps list`. Si otro programa de tu
computadora ya usa un nombre, ese nombre no se toca.

## Ejecuta tus primeros comandos {#run-your-first-commands}

<!-- covers CLI-1, CLI-6, CLI-16 -->

Muestra las postulaciones de tu búsqueda de empleo actual:

```sh
two-weeks apps list
```

La app no tiene que estar abierta. Si está cerrada, el comando la inicia en segundo plano, sin
ventana, te lo avisa y muestra tu lista.

Este comando muestra todos los comandos con sus opciones:

```sh
two-weeks --help
```

Esa lista es larga. Agrega `--help` después de un grupo o de un comando para ver solo esa parte, como en
`two-weeks apps --help` o `two-weeks apps add --help`.

## Agrega y actualiza postulaciones {#add-and-update-applications}

<!-- covers CLI-8, CLI-9, CLI-13, CLI-19 -->

Para guardar un empleo desde su enlace, como hace “Agregar postulación” en la ventana:

```sh
two-weeks apps add --url https://example.com/jobs/123
```

La app lee la página para obtener el puesto, la empresa y otros detalles. Si no tienes un enlace, o la
página no se puede leer, da tú los detalles. `--applied` registra además que te postulaste:

```sh
two-weeks apps add --title "Staff Nurse" --company "Riverbend Health" --applied
```

Cada comando que agrega o muestra algo imprime un id, como `3f9a2c1e`. Con ese id le indicas a los comandos
siguientes de qué postulación se trata, y bastan los primeros 4 caracteres cuando ningún otro id
empieza igual.

Para registrar lo que pasó después, agrega un paso a la línea de tiempo de la postulación. El paso lleva el
nombre de uno de tus estados de Configuración:

```sh
two-weeks apps step 3f9a Entrevista --date 2026-03-12 --time 14:00
```

`two-weeks apps show 3f9a` muestra la postulación con su línea de tiempo. `apps edit` cambia sus
detalles, `apps pay` define el sueldo y `apps favorite` la marca como favorita.

## Consulta tus datos {#look-things-up}

<!-- covers CLI-6, CLI-7 -->

Casi todos los grupos tienen un `list` y un `show`. Algunos que sirven en el día a día:

```sh
two-weeks apps list --status Entrevista
two-weeks companies show "Riverbend Health"
two-weeks contacts list
two-weeks journal jobs list
```

`apps list` acepta `--status` más de una vez, `--favorites` para ver solo las favoritas y
`--all` para ver todas las búsquedas de empleo a la vez.

## Trabaja con tus CV {#work-with-resumes}

<!-- covers CLI-181, CLI-183, CLI-186, CLI-187 -->

Tus CV y cartas de presentación son archivos en tu carpeta de CV, y los comandos `docs` identifican cada
uno por su ruta dentro de esa carpeta. `docs list` muestra las rutas:

```sh
two-weeks docs list
two-weeks docs show "Riverbend Health/Resume"
two-weeks docs render "Riverbend Health/Resume" --out resume.pdf
```

`docs show` muestra el markdown de un documento, y `docs render` escribe su PDF, como hace “Guardar PDF como…”
en la ventana. `docs check` le aplica las [revisiones del CV](/es/guide/resumes#check-a-resume-before-you-send-it).
`docs write` reemplaza el markdown de un documento con el contenido de un archivo. Así guarda en la app
un script u otro editor.

## Deshaz una eliminación {#undo-a-delete}

<!-- covers CLI-31, CLI-168, CLI-172 -->

Deshacer en la ventana (Ctrl+Z, o Cmd+Z en macOS) no cubre lo que elimina la línea de comandos. En su lugar, cada
eliminación imprime cómo deshacerla, en una línea que empieza con “Undo with:”. Ejecuta el comando de esa
línea para recuperar lo eliminado.

Si ya no tienes la línea, muestra lo que aún se puede recuperar, cada cosa con su
comando:

```sh
two-weeks trash list
```

Una eliminación se puede deshacer durante 30 días. Una eliminación que se lleva otras cosas, como una
postulación con su línea de tiempo, solo se ejecuta si agregas `--yes`.

Los CV y las cartas de presentación se recuperan de otra forma. `docs delete` imprime un comando
`docs restore`, y `two-weeks docs deleted` muestra los documentos eliminados, que no aparecen en `trash list`. Al
restaurar vuelve la última versión guardada, pero no se vincula de nuevo a sus postulaciones.

## Úsalo en scripts {#use-it-in-scripts}

<!-- covers CLI-16 -->

Agrega `--json` a cualquier comando para recibir su respuesta como JSON en lugar de texto:

```sh
two-weeks apps list --json
```

La respuesta es un solo objeto. `ok` es true o false. Si es true, `data` contiene el resultado. Si es false,
`error` contiene un `kind` y un `message`. Un script también puede guiarse por el código de salida. Están en
[Códigos de salida](#exit-codes). En la salida estándar solo se imprime la respuesta. Los avisos, como el
de que se inició la app, van a la salida de error, así que puedes pasar la salida a otro programa sin problema.

## Cómo funciona {#how-it-works}

### El comando y la app {#the-command-and-the-app}

<!-- covers CLI-1, CLI-2, CLI-4, CLI-5, CLI-14, CLI-15 -->

El comando nunca lee tus datos directamente. Se los pide a la app, así que un cambio hecho desde la línea de
comandos pasa por las mismas validaciones que uno hecho en la ventana, y una ventana abierta lo muestra de
inmediato.

Cuando la app no está en ejecución, el comando la inicia sin ventana. Una app iniciada así se cierra
sola después de 15 minutos sin recibir un comando. Estos comandos la controlan:

| Comando | Qué hace |
| :- | :- |
| `two-weeks status` | Indica si la app está en ejecución. Nunca la inicia. |
| `two-weeks open` | Abre la ventana, e inicia la app si hace falta. |
| `two-weeks quit` | Cierra la app. |

Si agregas `--ui` a cualquier otro comando, la ventana se abre después de que el comando termina.

### Ids y nombres {#ids-and-names}

<!-- covers CLI-13 -->

Las listas muestran los primeros 8 caracteres de cada id. Un comando acepta el id completo o cualquier inicio
de 4 caracteres o más que coincida con una sola cosa. Las empresas, los contactos, las búsquedas de empleo y
los estados también se pueden indicar por nombre, entre comillas cuando el nombre tiene un espacio. Para
vincular un contacto con `apps contacts` o `journal refs` se necesita su id.

En un comando que edita, una opción que no pones deja ese campo como está, y una opción con un
valor vacío, como `--location ""`, lo borra. Un campo obligatorio, como el título del puesto, no se puede borrar.

### Grupos de comandos {#command-groups}

| Grupo | Con qué trabaja |
| :- | :- |
| `apps`, `steps` | Las postulaciones, sus líneas de tiempo, sueldo, contactos, pros y contras, preguntas y documentos |
| `searches` | Las búsquedas de empleo |
| `companies`, `contacts` | Las empresas, sus oficinas y las personas |
| `journal` | Tu perfil, trabajos, destacados, formación académica, certificaciones, premios, habilidades y referencias |
| `docs` | Los CV y las cartas de presentación: los archivos, su historial, su estilo y las carpetas de CV |
| `settings`, `statuses`, `rules` | La configuración, tu lista de estados y los pros y contras automáticos |
| `prompts` | Los prompts y las notas de las funciones de IA |
| `restore`, `trash` | Recuperar lo eliminado |

### Códigos de salida {#exit-codes}

<!-- covers CLI-16 -->

| Código | Significado |
| :- | :- |
| 0 | El comando funcionó. |
| 1 | El comando falló, por ejemplo porque la app rechazó un valor. |
| 2 | El comando se escribió mal: un comando o una opción que no existe, o un valor que falta. |
| 3 | No se pudo contactar ni iniciar la app. |

### Lo que se queda en la ventana {#what-stays-in-the-window}

Algunas cosas no tienen comando: elegir el archivo de un logo o de una foto,
[importar una hoja de cálculo](/es/guide/spreadsheet-import), la entrevista con IA y los demás chats de IA. Para eso usa la ventana.
`two-weeks open` te lleva ahí.
