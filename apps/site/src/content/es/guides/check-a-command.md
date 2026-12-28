---
title: Comprueba un comando antes de que lo ejecute una IA
description: Cómo leer un comando propuesto, detectar un programa dentro de otro y encontrar caracteres ocultos.
---

Cuando un asistente de IA quiere ejecutar un comando, pide más que con un cambio en un archivo. Un cambio se puede leer línea por línea y deshacer. Un comando puede llegar a tu red, a tus otras carpetas y a tus cuentas, y parte de lo que hace no tiene vuelta atrás. Así se lee uno antes de decir que sí.

## Lee primero el programa y después los argumentos

La primera palabra te dice cuánto poder estás entregando. Ayuda pensar en tres grupos:

- **Solo mira.** `git status`, `git diff` y `git log` muestran información sobre el proyecto.
- **Ejecuta el código de tu proyecto.** `pnpm test`, `cargo build` y `npm run lint` son peticiones normales, pero ejecutan lo que contengan los scripts del proyecto. Si no los has escrito tú, abre `package.json` y lee el script antes de aprobar.
- **Llega fuera.** `curl`, `docker`, `aws`, `git push` y todo lo que instala un paquete habla con otros ordenadores o cambia el sistema.

Un comando del último grupo necesita un motivo que puedas decir en una frase. Si el motivo es «lo quería el asistente», no basta.

## Cuidado con un comando dentro de otro

La parte peligrosa muchas veces no es la primera palabra. `env`, `xargs`, `time` y `sudo` ponen en marcha otro programa que se nombra más adelante en la línea. Opciones como `-c` y `-e` pasan un programa entero como texto:

```text
python3 -c "import urllib.request; ..."
```

Trata el texto que va después de `-c` o `-e` como un script que tienes que leer completo. Si es largo, pídelo como archivo. Un archivo se puede revisar como cambio y queda en tu historial.

## Busca caracteres que se esconden

Un texto puede contener caracteres que no ves: saltos de línea que sacan de la vista el resto del comando, largas series de espacios, caracteres de ancho cero y marcas que invierten la dirección de lectura. Es un truco conocido para que un comando dañino parezca inofensivo.

Dos hábitos ayudan. No pegues en una terminal nada de una página web sin leerlo antes en un editor de texto sencillo. Y ten cuidado con cualquier herramienta que acorte un comando con «…» cuando te pide permiso, porque la sorpresa estaría justo al final de la línea.

## Comprueba dónde se ejecuta y cuándo termina

Un comando seguro en tu proyecto puede ser un desastre una carpeta más arriba, así que comprueba la carpeta de trabajo. Después pregúntate cómo termina el comando. Un servidor de desarrollo no termina nunca, así que es mala elección para un asistente que espera un resultado. Pide una prueba o una compilación.

## Cómo funciona esto en Kloster

El asistente solo puede proponer un comando. Después, la aplicación hace lo siguiente:

- Muestra el programa y todos los argumentos completos, uno por línea. No se acorta nada. Los caracteres ocultos aparecen como marcas visibles, por ejemplo `[U+200B]` o `[40 spaces]`.
- Pone una etiqueta de riesgo bajo, medio o alto. Bajo es una lista corta de comandos que solo leen. La etiqueta es un consejo, no una protección.
- Rechaza intérpretes como `bash` y `cmd` como programas directos, también cuando se inician con `env` o `xargs`.
- Cuando apruebas, tu sistema operativo muestra un segundo cuadro con el mismo comando. La página de la aplicación no puede pulsar ese botón por ti. Solo el [piloto automático](/guides/ask-edit-or-agent/) se salta ese cuadro y tu aprobación, después de que lo actives para una tarea y aceptes el riesgo.
- Tras la aprobación aún no se ha ejecutado nada. **Ejecutar comando** lo pone en marcha, y se detiene a los dos minutos como máximo.

## Lo que la aprobación no te da

Los comandos **no están aislados**. Un comando aprobado se ejecuta con tu cuenta de usuario, así que puede leer archivos fuera del proyecto y usar la red. La aplicación quita antes la mayoría de las variables de entorno, lo que deja muchos tokens fuera de su alcance, pero no levanta un muro alrededor del programa.

Si no escribirías tú ese comando, recházalo. Si necesitas ejecutar algo en lo que no confías, usa una máquina virtual o un contenedor donde no haya nada que te importe.
