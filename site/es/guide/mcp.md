---
title: Agentes de IA (MCP)
description: Conecta un agente de IA, como Claude Code, a two weeks por MCP para que lea y actualice tus postulaciones, tu bitácora y tus CV cuando se lo pidas.
---

# Agentes de IA (MCP) {#ai-agents-mcp}

Si usas un agente de IA, como Claude Code, puedes dejar que trabaje directamente con tu búsqueda de empleo.
Se lo pides con tus palabras, “agrega este empleo y márcalo como enviado” o “¿qué postulaciones llevan
dos semanas sin respuesta?”, y el agente lee y cambia two weeks por ti. La conexión usa
MCP, el Model Context Protocol, que casi todos los agentes admiten.

Esto es aparte de las [funciones de IA](/es/guide/ai) de la app y no depende de la opción “Funciones de
IA”. Esas son herramientas que la app ejecuta por ti. Aquí, un agente que ejecutas tú usa la app.

## Antes de empezar {#before-you-start}

<!-- covers SET-120 -->

El agente llega a two weeks por medio del comando `two-weeks`, así que primero
[activa el comando](/es/guide/command-line#turn-the-command-on). Compruébalo en una terminal nueva:

```sh
two-weeks status
```

## Conecta tu agente {#connect-your-agent}

<!-- covers CLI-175 -->

En Claude Code, ejecuta esto una sola vez en una terminal:

```sh
claude mcp add two-weeks -- two-weeks mcp
```

Otros agentes y apps tienen un archivo de configuración o un formulario para los servidores MCP. Agrega un servidor
llamado `two-weeks` que ejecute el comando `two-weeks` con un solo argumento, `mcp`. En el formato JSON que usa
la mayoría, queda así:

```json
{
    "mcpServers": {
        "two-weeks": {
            "command": "two-weeks",
            "args": ["mcp"]
        }
    }
}
```

La documentación de tu agente dice dónde va esto. Reinicia el agente después para que detecte el
servidor.

Tú nunca ejecutas `two-weeks mcp`. El agente lo inicia cuando lo necesita, y la app no
tiene que estar abierta: la primera solicitud la inicia en segundo plano, sin ventana.

## Pruébalo {#try-it}

Pídele al agente algo que solo pueda responder con tus datos, por ejemplo:

- “Muéstrame mis postulaciones que están en etapa de entrevista”.
- “Agrega este empleo a two weeks y márcalo como enviado hoy”, con el enlace de la vacante.
- “Tengo una llamada inicial con Riverbend Health el jueves a las 2. Ponla en esa postulación”.
- “Lee mi bitácora y dime qué trabajos aún no tienen destacados”.

La primera vez, es probable que el agente te pida permiso para usar cada herramienta. Si la ventana está abierta,
ahí ves sus cambios conforme los hace.

## Revisa lo que cambió el agente {#review-what-the-agent-changed}

<!-- covers CLI-15, CLI-168, CLI-172 -->

Un agente puede entender mal lo que le pides, así que revisa su trabajo como revisarías el de cualquiera. Sus
cambios aparecen en la ventana igual que los tuyos.

Deshacer en la ventana (Ctrl+Z, o Cmd+Z en macOS) no cubre los cambios de un agente. Una eliminación se puede
recuperar durante 30 días: pídele al agente que la restaure, o ejecuta `two-weeks trash list` en una terminal
y luego el comando que aparece para ella. Para un CV o una carta de presentación, busca su ruta
con `two-weeks docs deleted` y ejecuta `two-weeks docs restore` con ella. Consulta [Deshaz una eliminación](/es/guide/command-line#undo-a-delete). Una edición no tiene un
deshacer así. Para una edición, dile al agente qué debe volver a poner. Los documentos conservan
[su historial](/es/guide/resume-history).

## Cómo funciona {#how-it-works}

### Qué puede hacer un agente {#what-an-agent-can-do}

<!-- covers CLI-175, CLI-176, CLI-177 -->

Cada comando de la [línea de comandos](/es/guide/command-line#command-groups) que lee o cambia datos
es una herramienta para el agente. Su nombre son las palabras del comando unidas con `_`: `apps list` es
`apps_list`, y `journal jobs edit` es `journal_jobs_edit`. Así, un agente puede hacer lo mismo que la línea
de comandos: postulaciones y sus líneas de tiempo, empresas, contactos, la bitácora, CV y cartas de
presentación, configuración y recuperar lo eliminado. Los cambios pasan por las mismas validaciones que los
hechos en la ventana.

`status`, `open` y `quit` no son herramientas, y lo que
[se queda en la ventana](/es/guide/command-line#what-stays-in-the-window) también está fuera del alcance de un
agente. Donde un comando lee texto de un archivo, el agente da la ruta de un archivo.

### Qué ve el agente {#what-the-agent-sees}

La conexión entre el agente y two weeks se queda en tu computadora. Lo que el agente le pide hacer a la app sí
puede usar internet, igual que en la ventana: agregar una postulación por su enlace lee esa página, por
ejemplo, y los datos de uso se envían si los tienes activados. El agente pide datos que están en tu
computadora y los recibe. A partir de ahí se tratan como cualquier otra cosa que le das a ese agente: lo que
lee normalmente va a la empresa que opera su modelo. Eso puede incluir los nombres y datos de tus contactos,
tus cifras de sueldo y tus notas. Si eso te importa, usa un agente que ejecute un modelo en tu propia
computadora, o no conectes ninguno. La [página de privacidad](/privacy) indica lo que envía la app.

### Si el agente no encuentra el comando {#if-the-agent-can-t-find-the-command}

Algunas apps no buscan en las mismas carpetas que una terminal, y avisan que no encuentran `two-weeks`.
Dales la ruta completa del comando en lugar de `two-weeks`. En una terminal, `which two-weeks`
la muestra en macOS y Linux, y `where.exe two-weeks` en Windows.
