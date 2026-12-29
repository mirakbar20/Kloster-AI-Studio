---
title: Una IA borró o estropeó mis archivos. ¿Cómo los recupero?
description: Para, mira y recupera. Comandos de Git para archivos borrados, commits perdidos y cambios perdidos, y qué hacer sin Git.
---

Un asistente borró un archivo, escribió encima de tu trabajo o ejecutó un comando que reinició el proyecto. Casi todo se puede recuperar si actúas con calma y en el orden correcto. Empieza por el primer apartado, aunque tengas prisa.

## Para antes de reparar

1. Detén al asistente. No le pidas que arregle lo que acaba de romper: cada paso nuevo puede escribir encima de algo que aún se podía salvar.
2. No cierres el editor. Un archivo abierto puede conservar el texto anterior, y **Deshacer** puede devolverlo.
3. Copia toda la carpeta del proyecto a otro sitio, incluida la carpeta oculta `.git`. Ahora puedes probar sin miedo.

Después mira qué ha pasado:

```bash
git status
git diff
```

Si Git responde que esto no es un repositorio, ve al apartado sobre archivos sin Git.

## Un archivo cambió o se borró, y estaba en un commit

Esto devuelve un archivo a como estaba en tu último commit:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

También funciona si el archivo se borró. Cuidado: descarta todo lo que cambió en ese archivo desde el último commit, también tus propios cambios. Si quieres conservar una parte, copia antes el archivo.

No empieces con `git reset --hard` ni con `git clean`. El primero descarta todos los cambios que no están en un commit. El segundo borra los archivos que Git no conoce, y Git no puede devolverlos.

## Han desaparecido commits

Después de un `git reset --hard` equivocado, los commits suelen seguir ahí. Git lleva un diario de dónde has estado:

```bash
git reflog
```

Busca la última línea buena, por ejemplo `HEAD@{1}`, y dale un nombre:

```bash
git branch rescue "HEAD@{1}"
```

Tu estado anterior está ahora en la rama `rescue`. No ha cambiado nada más, así que puedes mirarlo primero. Git suele guardar los commits perdidos en este diario al menos 30 días, pero solo en el ordenador donde se hicieron.

## Añadiste el archivo, pero no hiciste el commit

Si el archivo pasó una vez por `git add`, Git tiene una copia sin nombre:

```bash
git fsck --lost-found
```

Mira en la carpeta `.git/lost-found/other`. Los archivos tienen allí números largos en lugar de nombres, así que busca dentro una línea que recuerdes.

## El archivo nunca estuvo en Git

- **Tu editor.** VS Code guarda un historial local: abre el archivo, o uno nuevo con el mismo nombre, y mira **Timeline**. Los programas de JetBrains tienen **Local History**.
- **La papelera.** Mira allí, aunque un archivo borrado por un comando no suele pasar por ella.
- **Copias de seguridad.** El Historial de archivos en Windows, Time Machine en macOS o las versiones anteriores de tu carpeta en la nube.
- **La conversación.** Si el asistente leyó el archivo, el texto puede seguir allí.

Si nada ayuda y el archivo es importante, deja de usar ese disco y prueba un programa de recuperación desde otro.

## Que la próxima vez no dé miedo

1. Haz un commit antes de cada tarea, aunque el trabajo no esté terminado.
2. Deja que el asistente trabaje en su propia rama.
3. Envía a menudo tu trabajo a un repositorio remoto. Si se borra la carpeta del proyecto, su historial de Git se va con ella.
4. Aprueba los comandos de uno en uno y [léelos antes](/guides/check-a-command/). Los comandos borran archivos más a menudo que las ediciones.
5. No des nunca a un asistente la contraseña de una base de datos en producción.

## Cómo funciona en Kloster

En Kloster AI Studio, el asistente solo propone. Ves las diferencias, las apruebas y después las escribes en el archivo en un segundo paso. Si el archivo cambió mientras tanto, la aplicación se niega a escribir. Los comandos también esperan tu aprobación.

Si cambias de idea después de escribir, abre el cambio y elige **Deshacer este cambio**. El archivo vuelve a como estaba antes de la tarea, pero solo si nadie lo ha cambiado desde entonces.

Hay límites que conviene saber. Deshacer cubre los archivos que escribió la aplicación, no lo que hizo un comando. Un comando aprobado se ejecuta con tus permisos y puede borrar archivos, así que Git sigue siendo tu red de seguridad. Y con el [piloto automático](/guides/ask-edit-or-agent/) la aplicación no te pregunta nada, así que úsalo solo en un proyecto donde todo esté en un commit.
