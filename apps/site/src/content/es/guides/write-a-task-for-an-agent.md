---
title: Escribe una tarea que un agente de IA pueda terminar
description: Cuatro datos que toda tarea necesita, qué tamaño debe tener y cuándo empezar de nuevo.
---

Un agente que trabaja en varios pasos puede terminar mucho trabajo a partir de un solo mensaje. También puede gastar todos sus pasos en lo que no era. La diferencia está sobre todo en el mensaje. No hacen falta palabras especiales, pero cuatro datos ayudan siempre.

## Di dónde, qué, cómo lo comprobarás y qué no debe tocar

Compara estas dos tareas:

> Mejora el formulario de acceso.

> En `src/auth/login-form.ts`, muestra un error cuando el correo no sea válido o la contraseña esté vacía. Usa la función `isEmail` que ya tenemos. No cambies el código de red. Al final, ejecuta las pruebas de `src/auth`.

La segunda es más larga, pero elimina cuatro suposiciones: qué archivo, qué significa «mejorar», si hay que escribir una función nueva y cuándo está terminado el trabajo.

- **Dónde.** Nombra el archivo o la carpeta. Si no lo sabes, dilo y pide eso primero: «Busca dónde se calcula el total y dímelo antes de cambiar nada».
- **Qué.** Describe el resultado que vería una persona o una prueba, no el código que imaginas.
- **Cómo comprobarlo.** Nombra un comando o describe un caso: «Un pedido sin artículos debe mostrar 0,00».
- **Qué no tocar.** Una línea te ahorra unas diferencias que además cambian el nombre de tus variables.

## Hazla lo bastante pequeña para revisarla

El tamaño adecuado no es lo que el agente puede hacer. Es lo que tú puedes leer con atención. Si esperas más de unos cinco archivos o doscientas líneas cambiadas, divide la tarea. Buenos sitios para cortar:

1. Pide primero un plan con los archivos que tocaría. Corrige el plan, que sale barato.
2. Después mueve código sin cambiar el comportamiento.
3. Después cambia el comportamiento.

Mover código y cambiar su comportamiento a la vez es difícil de revisar, porque todas las líneas parecen nuevas.

## Da el motivo

«Los pedidos de más de 1.000 necesitan una segunda confirmación, porque a soporte le llegan peticiones de reembolso por errores al teclear» permite que el modelo elija con sensatez cuando encuentra un caso que olvidaste. Sin el motivo, sigue la tarea al pie de la letra y ahí se queda.

## Pon los datos en la tarea, no en tu cabeza

El agente no sabe que el servidor de pruebas es lento, que `utils-old.ts` está a punto de borrarse ni que el diseño cambió el lunes. Si alguien nuevo en el equipo tendría que saberlo, escríbelo. Lo que siempre es cierto va en un archivo del proyecto, así lo escribes una sola vez.

## Seguir o empezar de nuevo

En una conversación larga, los mensajes antiguos ocupan espacio en lo que el modelo puede leer y lo arrastran hacia la tarea anterior. Elige **Nueva tarea** cuando cambie el tema.

Si una ejecución va mal, no discutas mucho rato con ella. Rechaza los cambios, añade al primer mensaje el dato que faltaba y envíalo otra vez.

## Cómo funciona esto en Kloster

El modo Agente tiene un límite por ejecución: hasta 25 rondas con el modelo y hasta 100 llamadas a herramientas, como leer un archivo o buscar en él. El modo Editar es más pequeño, con diez rondas y 40 llamadas. Al llegar al límite, la ejecución se pausa y puedes dejar que siga. Cuando te necesita, se detiene y espera. Los cambios y los comandos se quedan en la conversación, también después de cerrar la aplicación, y **Continuar** sigue desde ahí.

Cada ejecución parte del mensaje que envías con ella y no lee la conversación anterior. Por eso, escribe cada tarea de forma que se entienda sola, también la segunda de la misma conversación.

Los límites son a propósito. Cada ronda cuesta tokens, y una tarea que no cabe muchas veces tendría que haber sido dos.
