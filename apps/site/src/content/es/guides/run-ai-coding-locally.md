---
title: Ejecuta una IA para programar en tu propio ordenador
description: Qué necesita Ollama, qué modelo cabe en tu memoria, por qué importa el tamaño del contexto y qué esperar de un modelo pequeño.
---

Un modelo en tu ordenador no tiene límite diario, no cuesta nada por petición y deja tu código en casa. A cambio, trabaja tu ordenador y las respuestas son más flojas que las de los grandes modelos de pago. Esta guía te ayuda a elegir un modelo que quepa y a evitar el error más común: un contexto demasiado pequeño.

## Qué necesitas

[Ollama](https://ollama.com/download) es un programa gratuito que descarga y ejecuta modelos. Lo que decide todo es la memoria. El modelo entero debería caber en la memoria de tu tarjeta gráfica. Si no cabe, una parte se ejecuta en el procesador. Funciona, pero es mucho más lento.

El tamaño de la descarga es una buena primera estimación. Suma unos gigabytes para el texto que el modelo tiene que recordar y deja sitio para el editor y el navegador.

## Elige un modelo que sepa usar herramientas

Un asistente lee archivos y propone cambios mediante herramientas. Un modelo que no sabe usarlas solo puede conversar, así que busca la marca `tools` en su página de la [biblioteca de Ollama](https://ollama.com/search?c=tools). Algunos ejemplos, con los tamaños de diciembre de 2026:

- `qwen3:4b` es una descarga de 2,5 GB. Cabe casi en cualquier sitio y sirve para preguntas cortas.
- `qwen3:8b` ocupa 5,2 GB. Es un comienzo razonable para una tarjeta de 8 GB.
- `gpt-oss:20b` ocupa 14 GB y necesita una tarjeta de 16 GB o más para ir rápido.
- `qwen3-coder:30b` ocupa 19 GB. Está hecho para programar y pide 24 GB o más.

Los nombres que terminan en `-cloud` no se ejecutan en tu ordenador. Ollama los ejecuta en sus propios servidores, así que tu texto sale de tu ordenador.

## Ejecútalo y mira el reparto

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

El primer comando descarga el modelo y el segundo abre un chat. Mientras el modelo está cargado, ejecuta el tercero en otra terminal. La columna `PROCESSOR` muestra dónde trabaja el modelo. Lo ideal es `100% GPU`. Si una parte grande está en la CPU, usa un modelo más pequeño.

## El contexto: por qué olvida tu archivo

El contexto es todo lo que el modelo ve a la vez: tu tarea, los archivos que ha leído y sus propias respuestas. En una tarjeta con menos de 24 GB, Ollama empieza con unos 4000 tokens. Es más o menos un archivo mediano. Cuando el resto no cabe, el modelo no se queja. Simplemente responde como si nunca hubiera visto el principio.

[Ollama aconseja](https://docs.ollama.com/context-length) al menos 64 000 tokens para herramientas de programación. El tamaño se cambia en los ajustes de la aplicación de Ollama. Un contexto mayor necesita más memoria, así que comprueba otra vez el reparto.

Si tu tarjeta no llega, da tareas más pequeñas: un archivo, un cambio y después una tarea nueva.

## Qué hace bien un modelo pequeño

- Explicar una función o un mensaje de error.
- Escribir una prueba para código que ya funciona.
- Cambiar nombres y hacer cambios sencillos en un archivo.
- Escribir una expresión regular o un script corto.

Se le dan peor los cambios en muchos archivos, las bibliotecas poco comunes y las tareas largas de muchos pasos. También inventa funciones más a menudo, así que lee [cada cambio](/guides/review-an-ai-change/) y ejecuta las pruebas.

## ¿Es privado de verdad?

Ollama dice que no ve tus prompts cuando el modelo se ejecuta en tu ordenador. Hay dos cosas que aún pueden enviar texto fuera: un modelo `-cloud` y una herramienta que conectes al asistente, como una búsqueda en la web. Sin ellas, puedes incluso desenchufar el cable de red y seguir trabajando.

## Cómo funciona en Kloster

Abre Ollama, elígelo en Kloster AI Studio y después **Buscar mis modelos**. No hay clave ni cuenta.

La aplicación ajusta el contexto por sí sola. Empieza con unos 16 000 tokens y sube hasta 131 000 cuando una tarea lo necesita, así que no tienes que cambiar nada en Ollama. Cuando sube, Ollama vuelve a cargar el modelo y ese paso tarda más. Los modelos que Ollama ejecuta en sus propios servidores no se muestran.

Si usas LM Studio, elige **Otro**. Su dirección ya está en la lista. Hay más sobre los dos en [la guía para conectar un modelo](/guides/connect-an-ai-provider/).
