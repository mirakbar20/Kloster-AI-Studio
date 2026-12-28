---
title: Elige entre Preguntar, Editar y Agente
description: Qué puede ver y proponer el modelo en cada modo, y cuál va mejor con tu tarea.
---

Kloster AI Studio tiene tres formas de trabajar con un modelo. Se diferencian en lo que el modelo puede ver y en lo que puede proponer. En las tres, tus archivos siguen como están hasta que decidas otra cosa, salvo que actives el piloto automático.

## Preguntar: dudas sobre el código

Preguntar es una conversación. El modelo ve tus mensajes y los archivos que adjuntas, y responde con texto. No puede buscar en tu proyecto, cambiar un archivo ni proponer un comando.

Úsalo para:

- entender una función o un mensaje de error
- comparar dos formas de resolver un problema
- pedir una segunda opinión sobre código que has escrito

Puedes adjuntar hasta cuatro archivos de texto del proyecto, cada uno de hasta 32 KB. El modelo recibe una copia del momento en que los adjuntas. Si editas el archivo después, adjúntalo otra vez. En los modos Editar y Agente, un adjunto es una indicación: el modelo recibe el nombre y lee el archivo por su cuenta.

También puedes adjuntar una imagen PNG, JPEG o WebP de hasta 3 MB, o pegarla con `Ctrl+V` (`Cmd+V` en un Mac). En todos los modos el modelo recibe la propia imagen. No todos los modelos pueden ver imágenes. Si el proveedor indica que el tuyo no puede, la aplicación te avisa.

## Editar: un cambio concreto

En el modo Editar, el modelo también puede mirar a su alrededor. Puede listar archivos, buscar y leer partes de archivos dentro de la carpeta del proyecto. Después propone cambios, y puede proponer un comando, por ejemplo ejecutar las pruebas.

Una ejecución en este modo es corta: hasta diez rondas con el modelo y 40 llamadas a herramientas. Va bien para un trabajo que podrías describir en una frase:

- «Añade un estado de carga a la página de pedidos.»
- «Cambia el nombre de esta opción y actualiza todos los sitios donde se usa.»

## Agente: trabajo en varios pasos

El modo Agente tiene las mismas herramientas y más margen: hasta 25 rondas y 100 llamadas a herramientas. El modelo empieza con un plan breve, que puedes leer en **Detalles** dentro de la conversación.

Úsalo cuando el modelo tenga que averiguar algo antes de empezar:

- «Averigua por qué falla esta prueba en Windows y arréglala.»
- «Reúne las funciones de fechas en un archivo y que sigan funcionando todas las importaciones.»

## Servidores MCP y habilidades

En los modos Editar y Agente puedes darle más recursos al modelo. Ambos están en **Configuración** y al principio están vacíos.

- Un **servidor MCP** ofrece herramientas adicionales, por ejemplo para un navegador, una base de datos o GitHub. Cada acción espera tu aprobación, igual que un comando. Kloster no puede deshacer lo que hizo un servidor.
- Una **habilidad** es una instrucción para un tipo de trabajo, como revisar código. El modelo la lee cuando encaja con la tarea. Puedes escribir una o añadir una carpeta con un `SKILL.md`.

## Páginas web

En los modos Editar y Agente, el modelo puede pedir leer una página pública, por ejemplo documentación. Primero ves la dirección completa y la apruebas como un comando. Después la aplicación abre la página sin tus sesiones iniciadas y da su texto al modelo. Las direcciones de tu propia red se rechazan. El modelo no puede buscar en la web por su cuenta. Para eso, añade un servidor MCP.

## Reglas de tu proyecto

Escribe cómo quieres que se trabaje en un archivo llamado `AGENTS.md` o `CLAUDE.md` en la carpeta principal del proyecto, por ejemplo cómo se ejecutan las pruebas. La aplicación se lo da al modelo en los tres modos. Si existen los dos, usa `AGENTS.md`. Las reglas no pueden eliminar tu aprobación.

## Cuál elegir

| Quieres                                            | Modo      |
| -------------------------------------------------- | --------- |
| Entender algo                                      | Preguntar |
| Cambiar algo, y sabes dónde                        | Editar    |
| Cambiar algo, y el modelo tiene que buscar primero | Agente    |

Si no lo tienes claro, empieza por Preguntar. Usa menos tokens, y la respuesta muchas veces te dice cómo escribir la tarea para los otros dos.

## Qué pasa cuando envías

En el modo Preguntar, la respuesta aparece palabra por palabra y puedes detenerla en cualquier momento. Una respuesta detenida o fallida tiene el botón **Intentar de nuevo**. Una respuesta que ha llegado a su límite de longitud lo dice y tiene el botón **Continuar la respuesta**.

En los modos Editar y Agente, la ejecución aparece en la conversación. Cuando necesita una decisión, ves una lista con todos los archivos y comandos propuestos. Cada uno lleva dos pasos: lo apruebas, y después **Escribir en el archivo** o **Ejecutar comando** hace el trabajo. Cuando no queda nada por decidir, **Continuar** devuelve los resultados al modelo.

Una ejecución que agota sus rondas o sus llamadas a herramientas se pausa. La aplicación te dice cuántas más permite **Continuar**, y tú decides si el trabajo hecho hasta ahora lo merece.

Puedes cerrar la aplicación mientras una ejecución espera. La próxima vez que la abras, Inicio muestra la tarea en **Esperan tu respuesta**.

¿Has cambiado de opinión sobre un cambio ya escrito? **Deshacer este cambio** devuelve el archivo a como estaba antes de la tarea. Si alguien lo ha modificado desde entonces, se queda como está.

## Piloto automático: sin preguntar en cada paso

El piloto automático es un interruptor debajo del cuadro de mensaje. Está desactivado hasta que lo activas y aceptas el riesgo. Mientras está activo, la aplicación aprueba y realiza por sí sola todos los cambios de archivos, comandos y acciones de servidores MCP que se propongan, sin el segundo cuadro de tu sistema, y devuelve los resultados al modelo. También lee las páginas que pide el modelo.

Funciona solo en la tarea para la que lo activaste, y solo mientras esa tarea está abierta en la pantalla. Se desactiva cuando falla un cambio o un comando, cuando detienes un comando, cuando no se conoce un resultado y cuando cierras la aplicación. Cuando se agotan las rondas o las llamadas a herramientas, te espera.

Los comandos no están limitados a la carpeta del proyecto. Usa el piloto automático solo en un proyecto en el que confías y con tu trabajo guardado en Git o en otra copia.

## Cuánto cuesta

La aplicación es gratuita. Con tu propia clave no necesitas una cuenta, y tu proveedor te cobra los tokens a sus propios precios. Leer muchos archivos usa muchos tokens, así que una tarea precisa también sale más barata.
