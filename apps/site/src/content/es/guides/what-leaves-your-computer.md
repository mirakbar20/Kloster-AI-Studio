---
title: Mira qué sale de tu ordenador
description: Qué datos guarda Kloster en tu ordenador, qué envía a tu proveedor de IA y cómo borrarlo.
---

Kloster AI Studio funciona en tu ordenador y guarda allí sus datos. Algunos datos tienen que salir, porque el modelo se ejecuta en otro sitio. Esta página enumera las dos partes, para que puedas decidir en qué proyectos usarlo.

## Qué se queda en tu ordenador

- **Los archivos de tu proyecto.** La aplicación los lee en la carpeta que has elegido. No sube ni copia el proyecto.
- **Los chats, las ejecuciones y la salida de los comandos.** Están en un solo archivo de base de datos, `kloster.db`, en tu perfil de usuario. Ahí están también las imágenes adjuntas.
- **Las claves de tus proveedores y las de los servidores MCP.** Están en el almacén de credenciales de tu sistema operativo.
- **Tus servidores MCP y tus habilidades.** La lista de servidores y una copia de cada habilidad están en la misma base de datos.
- **Tu configuración,** como el idioma de la aplicación.

- **Una lista breve de problemas.** Cuando algo falla, la aplicación anota la hora, su versión y un código, pero nada del código de tu proyecto, ninguna clave y ningún mensaje. Guarda como máximo 50 entradas durante 30 días.
- **Una copia de la base de datos anterior a una actualización,** cuando la actualización cambia la base de datos. La aplicación la borra al iniciarse pasados 30 días.

{{#accounts-only}}Puedes crear una cuenta de Kloster, pero nada en la aplicación la necesita. Si lo haces, nuestro servidor recibe tu correo y tu dirección IP, y nunca tus tareas, archivos ni claves.{{/accounts-only}}{{#no-accounts}}No hay cuenta de Kloster.{{/no-accounts}} La aplicación no envía estadísticas de uso ni informes de fallos. Si quieres ayuda, abre **Configuración** y después **Ayuda**. En **Informar de un problema**, lee el texto y después cópialo o elige **Escribir un correo**, que lo pone en tu programa de correo. No sale nada hasta que tú lo envías.

## Qué va a tu proveedor

Cuando envías un mensaje, la aplicación manda esto al proveedor que has elegido:

- en el modo Preguntar, tu mensaje, los mensajes anteriores de la conversación y copias de los archivos que adjuntaste
- en los modos Editar y Agente, tu mensaje, los nombres de los archivos adjuntos, el nombre del proyecto, una lista de los archivos de su primer nivel y cada parte de un archivo que el modelo pidió leer
- los resultados de tus decisiones: qué cambios se aplicaron y la salida de los comandos que ejecutasteis tú o el piloto automático
- en los modos Editar y Agente, los nombres, las descripciones y las herramientas de los servidores MCP y de las habilidades activas, las habilidades que lee el modelo y las respuestas de los servidores
- en los modos Editar y Agente, notas que el modelo hizo para sí mismo en rondas anteriores de la misma ejecución. La mayoría de los proveedores las envía de una forma que solo ellos pueden leer, y esperan recibirlas de vuelta. La aplicación las guarda en su base de datos hasta que termina la ejecución y entonces las borra.
- las imágenes que adjuntaste y las reglas de `AGENTS.md` o `CLAUDE.md` de tu proyecto
- en los modos Editar y Agente, el texto de las páginas web que permitisteis tú o el piloto automático

Estos datos van a la dirección que aparece en la configuración de tu proveedor. Lo que pase después depende del proveedor. Lee en sus condiciones dos cosas: cuánto tiempo se guardan los prompts y si se usan para entrenar. Las reglas para el uso de la API suelen ser distintas de las del sitio de chat de la misma empresa. Con una clave de OpenRouter, los datos van a OpenRouter y de allí a la empresa que ejecuta el modelo que elegiste.

## Qué reciben los servidores MCP

No hay ninguno hasta que añades uno en **Configuración**, en **Servidores MCP**. Entonces el modelo puede pedir una acción del servidor, como una búsqueda o la creación de un aviso. Ves el servidor, la acción y todos los datos antes de que se envíe nada. El piloto automático los envía sin preguntar.

Un servidor en internet recibe esos datos, las claves que escribiste para él y tu dirección IP. Un servidor en tu ordenador es un programa con todos tus permisos de usuario: puede leer archivos y usar la red por su cuenta, y Kloster no lo limita. Añade solo servidores en los que confías y quita los que ya no uses.

## Qué reciben los sitios web

En los modos Editar y Agente, el modelo puede pedir leer una página web. Ves la dirección completa antes de que se envíe nada. El piloto automático la abre sin preguntar. El sitio recibe la dirección, tu dirección IP y el nombre y la versión de la aplicación, pero ni cookies ni sesiones iniciadas. Una dirección puede llevar palabras de tu proyecto, así que léela hasta el final.

## Qué ve GitHub

La aplicación instalada con nuestro instalador pregunta a GitHub si hay una versión nueva: al abrirse y cada 12 horas. La petición no contiene tu versión, tu sistema ni nada sobre ti. Como cualquier servidor web, GitHub ve tu dirección IP. Si pulsas «Actualizar y reiniciar», la aplicación descarga la versión nueva de GitHub. No instala nada por su cuenta.

Puedes desactivar esa búsqueda en Configuración, en Actualizaciones. Una copia que hayas compilado desde el código fuente nunca busca.

## Qué pasa con los enlaces

Un enlace de una respuesta se abre en tu navegador, pero solo si lo permites. Antes, el sistema muestra el sitio y la dirección completa. Léela: un modelo podría poner en la dirección una parte de tu proyecto, y el sitio la recibiría.

## Qué se retiene

Los archivos que suelen contener secretos no se muestran al modelo y no se pueden adjuntar. Los formatos de token conocidos se quitan de la salida de los comandos. Ambas cosas son redes de seguridad con agujeros. [No dejes contraseñas ni claves en los prompts](/guides/keep-secrets-out-of-prompts/) explica qué se les escapa.

## Dónde está la base de datos

| Sistema | Carpeta                                           |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**La base de datos está cifrada** desde la versión 0.2.5. Su clave está en el almacén de contraseñas de tu sistema. En **Ajustes → Seguridad** puedes guardar un archivo de recuperación: sin él ni la clave no se puede abrir el historial, por ejemplo tras reinstalar el sistema. Guarda ese archivo aparte y no lo enseñes a nadie. El cifrado no detiene a otros programas que se ejecutan con tu usuario, porque también pueden consultar el almacén de contraseñas. En un equipo sin almacén de contraseñas, algo posible en Linux, la base sigue siendo legible y **Ajustes → Seguridad** lo indica. Sigue mereciendo la pena activar el cifrado de disco, como BitLocker o FileVault.

## Borra tus datos

- Para borrar una tarea con sus mensajes, ábrela y elige la papelera junto a su título. Si la aplicación se actualizó en los últimos 30 días, la copia anterior a la actualización todavía puede contener la tarea. Es el archivo `kloster-before-update.db` de la carpeta de arriba, y puedes borrarlo.
- Para borrar la lista de problemas, elige **Vaciar la lista** en la configuración, en **Ayuda**.
- Para borrarlo todo, cierra la aplicación y borra la carpeta de arriba. Después quita del almacén de credenciales de tu sistema las entradas que empiezan por `ai.kloster.studio`.

Borrar los datos locales no borra lo que ha guardado un proveedor. Usa para eso las herramientas del propio proveedor.

## Antes de usarlo en el trabajo

Pregunta de quién es el código y si puedes enviar partes de él al proveedor que quieres usar. Muchas empresas tienen una lista de proveedores permitidos. Si la tuya no permite ninguno, un modelo en tu propio ordenador es una opción: con un servidor local, los prompts no salen de la máquina.
