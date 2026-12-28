---
title: Revisa un cambio de código escrito por una IA
description: En qué orden leer, cinco cosas que comprobar y cuándo descartar el cambio y empezar de nuevo.
---

Un asistente de código puede escribir cuarenta líneas en unos segundos. Leerlas bien lleva unos minutos, y esa es la parte que decide si el cambio es bueno. Esta guía te da un orden de lectura, para que dediques esos minutos a los sitios donde los errores son más probables.

## Empieza por la lista de archivos, no por el código

Antes de leer una sola línea, mira qué archivos han cambiado y pregúntate si esperabas cada uno. Pediste una comprobación en un formulario de acceso. Un cambio en el formulario es normal. Un cambio en la configuración de compilación no lo es, aunque todas sus líneas parezcan ordenadas.

Los archivos inesperados suelen significar una de estas tres cosas:

- La tarea no estaba clara y el asistente la amplió.
- El asistente encontró un error y cambió otra cosa para que el error desapareciera.
- El proyecto contiene un texto que le dijo al asistente que hiciera algo que tú no pediste.

En los tres casos, rechaza primero ese archivo y pregunta por qué hacía falta. El resto puedes aceptarlo después.

## Lee las líneas eliminadas antes que las añadidas

Las líneas añadidas gustan con facilidad, porque se explican solas. Las eliminadas son donde desaparece un comportamiento. Para cada línea eliminada, di qué hacía y busca dónde ocurre eso ahora. Si no lo encuentras, has dado con un fallo o con una limpieza que nadie pidió.

Mira dos veces las comprobaciones, el manejo de errores y las pruebas que se han eliminado. Una prueba borrada porque fallaba es una de las formas más habituales de que un cambio incorrecto parezca terminado.

## Comprueba cinco cosas en el código añadido

1. **Los extremos.** ¿Qué pasa con un valor vacío, uno muy largo y uno que falta?
2. **Nombres que no existen.** A veces los modelos llaman a una función u opción que suena bien, pero no existe. Tu editor o el comprobador de tipos las encuentra antes que tus ojos.
3. **Errores que se esfuman.** Busca un bloque `catch` que devuelva un valor normal o un valor por defecto que esconda un fallo.
4. **Dependencias nuevas.** Cada una es código de un desconocido. Comprueba cómo está escrito el nombre y si la necesitabas.
5. **Copias.** Puede que el proyecto ya tenga una función para esto. Pídele al asistente que la busque.

## Deja que una máquina compruebe lo que puede comprobar

Ejecuta el comprobador de tipos y las pruebas después de escribir un cambio, y lee tú las últimas líneas de la salida. «Todas las pruebas pasan» en un mensaje de chat es una frase, no un resultado. Si el asistente añadió una prueba, rompe el código nuevo a propósito una vez y asegúrate de que la prueba falla.

## Cómo funciona esto en Kloster

En los modos Editar y Agente, cada archivo cambiado aparece como una fila en la conversación. Abre la fila para ver las diferencias con números de línea. En una ventana ancha, las diferencias están junto a la conversación. Las partes largas sin cambios se pliegan, y el pliegue indica cuántas líneas oculta.

Después vienen dos pasos separados, salvo que hayas activado el piloto automático para la tarea:

1. **Aprobar cambio** registra tu decisión. El archivo del disco sigue siendo el anterior.
2. **Escribir en el archivo** cambia el archivo.

El segundo paso existe para que puedas aprobar varios archivos, pensarlo otra vez y todavía parar. Antes de escribir, la aplicación compara el archivo con la versión a partir de la cual se hizo el cambio. Si tú u otro programa lo habéis editado mientras tanto, se niega a escribir, así que tu edición no se pierde.

Si rechazas un cambio, di por qué cuando vuelvas a pedirlo. Una ejecución nueva en Editar o Agente parte solo de tu mensaje nuevo, así que repite la tarea y añade el motivo: «La comprobación del correo va en `validate.ts`, ya tenemos una allí».

## Cuándo dejar de revisar y empezar de nuevo

Si has pedido tres correcciones y las diferencias siguen creciendo, recházalo todo. Escribe la tarea otra vez con lo que has aprendido: el archivo que debe tocar, la función que debe usar y el resultado que quieres ver. Un segundo comienzo suele ser más rápido que un cuarto arreglo.
