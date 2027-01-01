---
title: Atajos de teclado y deshacer
description: Los atajos de teclado predeterminados, cómo cambiarlos y qué se puede revertir con deshacer y rehacer.
---

# Atajos de teclado y deshacer {#keyboard-shortcuts-and-undo}

Usa esta página para buscar una tecla, cambiar una que choca con tus costumbres o saber si un
error se puede deshacer. Todos los atajos tienen un valor predeterminado que puedes cambiar en Configuración.

En esta página, Mod significa Ctrl en Windows y Linux, y Cmd en macOS.

## Busca un atajo {#look-up-a-shortcut}

<!-- covers KEY-1, KEY-3, KEY-6 -->

Un atajo solo funciona en su propia página, y nunca mientras hay una ventana de diálogo abierta.

**En toda la app**

| Acción | Windows y Linux | macOS |
| --- | --- | --- |
| Ir atrás | Alt+← | Cmd+[ |
| Ir adelante | Alt+→ | Cmd+] |
| Deshacer | Ctrl+Z | Cmd+Z |
| Rehacer | Ctrl+Shift+Z | Cmd+Shift+Z |

**Postulaciones**

| Acción | Windows y Linux | macOS |
| --- | --- | --- |
| Agregar postulación | Ctrl+N | Cmd+N |
| Buscar postulaciones | Ctrl+F | Cmd+F |
| Guardar postulación | Ctrl+S | Cmd+S |
| Mover evento antes en la línea de tiempo (con un evento enfocado) | Ctrl+Shift+← | Cmd+Shift+← |
| Mover evento después en la línea de tiempo (con un evento enfocado) | Ctrl+Shift+→ | Cmd+Shift+→ |

**Documentos**

| Acción | Windows y Linux | macOS |
| --- | --- | --- |
| Guardar documento | Ctrl+S | Cmd+S |
| Negritas | Ctrl+B | Cmd+B |
| Cursivas | Ctrl+I | Cmd+I |
| Insertar enlace | Ctrl+K | Cmd+K |

**Pestañas, tanto en la página Postulaciones como en la página Documentos**

| Acción | Windows y Linux | macOS |
| --- | --- | --- |
| Cerrar pestaña | Ctrl+W | Cmd+W |
| Pestaña siguiente | Ctrl+Av Pág | Ctrl+Av Pág |
| Pestaña anterior | Ctrl+Re Pág | Ctrl+Re Pág |
| Última pestaña usada del grupo | Ctrl+Tab | Ctrl+Tab |
| Pestaña del grupo con más tiempo sin usar | Ctrl+Shift+Tab | Ctrl+Shift+Tab |
| Mover pestaña a la izquierda | Ctrl+Shift+Re Pág | Ctrl+Shift+Re Pág |
| Mover pestaña a la derecha | Ctrl+Shift+Av Pág | Ctrl+Shift+Av Pág |
| Ir a la pestaña 1 a 9 | Alt+1 a Alt+9 | Ctrl+1 a Ctrl+9 |
| Ir a la última pestaña | Alt+0 | Ctrl+0 |
| Enfocar panel 1 a 3 | Ctrl+1 a Ctrl+3 | Cmd+1 a Cmd+3 |

## Muévete entre pestañas con el teclado {#move-between-tabs-from-the-keyboard}

<!-- covers KEY-1, KEY-3 -->

Con varias postulaciones o documentos abiertos, las teclas de pestañas te ahorran usar el mouse.

Para volver a la pestaña en la que acabas de estar, mantén presionado Ctrl y presiona Tab. Sin soltar Ctrl, presiona Tab
otra vez para retroceder una pestaña más cada vez, empezando por las usadas más recientemente. Al soltar las teclas
modificadoras termina el recorrido. Ctrl+Shift+Tab recorre en el otro sentido.

Para recorrer las pestañas en el orden en que están en la pantalla, usa “Pestaña siguiente” y “Pestaña anterior”. Pasan
por todos los grupos y paneles y, al llegar al final, vuelven a empezar. “Ir a la pestaña” e “Ir a la última pestaña”
actúan sobre el grupo enfocado.

## Cambia un atajo {#change-a-shortcut}

<!-- covers SET-15..18, KEY-5 -->

Si una tecla predeterminada choca con otro programa, o ya usas otra por costumbre, asigna la tuya.

1. Abre el grupo “Atajos de teclado” en [Configuración](/es/guide/settings).
2. Haz clic en “Asignar” en la acción.
3. Presiona la nueva combinación y luego haz clic en “Guardar”.

“Restablecer” regresa una acción a su valor predeterminado, y “Restablecer todos” regresa todas las acciones.

Si la tecla que presionas ya la usa una acción con la que entra en conflicto, la ventana te avisa. Si guardas
de todos modos, esa otra acción queda “Sin asignar”, así que dale también una tecla nueva.
[Qué teclas se pueden asignar](#which-keys-can-be-mapped) enumera lo que se rechaza.

## Deshacer y rehacer {#undo-and-redo}

<!-- covers UNDO-1, UNDO-6, UNDO-7 -->

¿Eliminaste la postulación equivocada o cerraste una pestaña que necesitabas? Presiona Mod+Z para deshacer el último
cambio en la página actual y Mod+Shift+Z para rehacerlo. Al deshacer una eliminación, regresa todo lo que se
quitó con ella.

Cada vez que lo presionas aparece un ícono pequeño por un momento. Si el ícono es gris y se sacude, el cambio ya no se
puede revertir, porque el elemento ya no existe o cambió desde entonces. Ese cambio se quita del
historial.

Dentro de un campo de texto, Mod+Z es el deshacer del propio campo y revierte lo que escribiste.

Deshacer abarca crear y eliminar cosas. No abarca los cambios que guardaste con el botón “Guardar” de un
formulario. [Qué puedes deshacer](#what-you-can-undo) y [Qué no puedes deshacer](#what-you-can-t-undo) tienen
las listas completas.

## Cómo funciona {#how-it-works}

### Cuándo funciona un atajo {#when-a-shortcut-runs}

<!-- covers KEY-1, KEY-3, KEY-6 -->

Ir atrás, Ir adelante, Deshacer, Rehacer y Agregar postulación esperan mientras escribes en un campo de texto. Los
demás funcionan de todos modos.

Las letras, los dígitos y la puntuación se leen por su tecla física, así que Shift y la tecla Option de macOS
no cambian qué atajo activa una tecla.

### Qué teclas se pueden asignar {#which-keys-can-be-mapped}

<!-- covers SET-15..18, KEY-5, KEY-6 -->

Algunas teclas se rechazan:

- Una combinación necesita Ctrl, Cmd o Alt, a menos que la tecla sea de función (F1, F2, etc.). Shift
  por sí solo no basta.
- Las combinaciones para copiar, pegar, cortar, deshacer, rehacer y seleccionar todo se reservan para editar.

Dos acciones en páginas distintas pueden compartir una tecla; por eso “Guardar postulación” y “Guardar documento”
son ambas Mod+S. Una acción en “En toda la app” o en “Pestañas (postulaciones y CV)” no puede compartir
su tecla con ninguna otra acción.

Cuando una versión nueva de two weeks cambia una tecla predeterminada, recibes la nueva, a menos que hayas reasignado
esa acción.

### Cómo se conserva el historial de deshacer {#how-the-undo-history-is-kept}

<!-- covers UNDO-1, UNDO-6 -->

Cada página tiene su propio historial, y la página Postulaciones tiene uno por búsqueda de empleo. El historial
dura hasta que cierras la app.

Un cambio que la app hace en varias partes es un solo deshacer. Agregar una postulación junto con una empresa
nueva es un solo deshacer, y también cerrar varias pestañas a la vez.

### Qué puedes deshacer {#what-you-can-undo}

<!-- covers UNDO-2, UNDO-4, UNDO-5, UNDO-8, UNDO-9, SET-28 -->

- Crear o eliminar una postulación, un evento de la línea de tiempo, un pro o un contra, una empresa, una experiencia
  laboral, un destacado, un contacto o una referencia.
- Eliminar una búsqueda de empleo, un estado o una regla automática de pros y contras en Configuración, y “Restablecer
  predeterminados” en la lista de estados.
- Cerrar, fijar y desfijar pestañas.
- Crear, mover o eliminar una carpeta en el panel Documentos de la página Documentos, y arrastrar
  algo a una.
- Quitar el sueldo de una vacante o de un evento.

Una búsqueda de empleo eliminada regresa con sus postulaciones, y un estado o una regla que eliminaste vuelve a su lugar
anterior en la lista.

### Qué no puedes deshacer {#what-you-can-t-undo}

<!-- covers UNDO-3, BG-7 -->

- Los cambios guardados con el botón “Guardar” de un formulario. Las excepciones son guardar un contacto nuevo y quitar el
  sueldo, que sí se pueden deshacer.
- Los cambios en Configuración, aparte de los mencionados arriba.
- Una empresa o un contacto que creaste desde un selector dentro de otro formulario.
- La fijación automática de una pestaña cuando la editas.

Cuando la app inicia, lo que se eliminó hace más de 30 días se borra para siempre, junto con lo que
se quitó con ello.
