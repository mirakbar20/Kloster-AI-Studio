---
title: Cómo usar la IA para programar gratis
description: Modelos gratuitos, el nivel gratuito de Gemini y modelos en tu ordenador. Sus límites, qué pasa con tu código y cuál elegir.
---

La IA puede ayudarte de verdad con el código sin una suscripción de pago. Hay tres maneras honestas de hacerlo, y cada una tiene un precio que no es dinero: un límite diario, tus datos o el trabajo de tu propio ordenador. Esta guía las compara con los límites de diciembre de 2026.

## Tres maneras de no pagar

- **Modelos gratuitos en OpenRouter.** Una cuenta abre muchos modelos y algunos son gratuitos, con un límite diario.
- **El nivel gratuito de la API de Gemini.** Google ofrece gratis algunos de sus modelos, dentro de unos límites.
- **Un modelo en tu ordenador.** Sin límite y sin cuenta, pero necesitas memoria suficiente.

Una cuenta gratuita en una web de chat es otra cosa. Te deja hablar con un modelo en el navegador, pero no te da una clave de API, y un programa que trabaja con tus archivos necesita esa clave.

## Modelos gratuitos en OpenRouter

Los nombres de los modelos gratuitos terminan en `:free`. Los [límites](https://openrouter.ai/docs/api-reference/limits) dependen de si has comprado créditos alguna vez:

- Una cuenta que ha comprado menos de 10 créditos tiene 50 peticiones al día para modelos gratuitos.
- Una cuenta que ha comprado 10 créditos o más tiene 1000 peticiones al día. Un crédito es un dólar estadounidense.
- Las dos tienen un máximo de 20 peticiones por minuto.

Mantén el saldo por encima de cero. Con un saldo negativo, hasta los modelos gratuitos pueden negarse a responder.

Mira los ajustes de privacidad antes de la primera tarea. OpenRouter pasa tu texto a la empresa que ejecuta el modelo, y algunas empresas pueden entrenar con él. Puedes impedirlo, por separado para los modelos gratuitos y los de pago. Después pueden quedar menos modelos gratuitos.

## El nivel gratuito de Gemini

Google ofrece un [nivel gratuito](https://aistudio.google.com/docs/pricing) para algunos modelos. Los límites son de tu proyecto, no de una clave, y puedes verlos en [AI Studio](https://aistudio.google.com/rate-limit). La cuenta diaria empieza de nuevo a medianoche, hora del Pacífico.

Lee antes dos puntos de las [condiciones](https://aistudio.google.com/docs/terms). Hay que tener 18 años o más para usar la API. Y en el nivel gratuito, Google usa lo que envías para mejorar sus productos, y puede haber personas que lo lean. El propio Google pide que no envíes allí nada confidencial. En el nivel de pago no usa tus prompts para eso.

## Qué es una petición y por qué 50 se acaban pronto

Una pregunta en un chat es una petición. Un asistente que trabaja por pasos es distinto: lee un archivo, busca, lee otro archivo y propone un cambio. Cada paso es una petición. Una tarea de diez pasos gasta diez de tus 50, así que una tarde de trabajo puede acabar después de cinco tareas.

Cuatro costumbres alargan el límite:

1. Primero pregunta, después cambia. Una buena pregunta sobre el código ahorra muchos pasos inútiles.
2. Nombra el archivo. «Mira en `src/cart.ts`» ahorra la búsqueda.
3. Da una sola tarea cada vez y di cuál debe ser el resultado.
4. Empieza una tarea nueva para un tema nuevo. Una conversación larga se envía otra vez en cada paso.

## Cuál elegir

- **Para probar hoy:** un modelo gratuito en OpenRouter. Son unos minutos y basta un ordenador modesto.
- **Para código privado:** un modelo en tu ordenador. Lee [cómo ejecutarlo](/guides/run-ai-coding-locally/).
- **Para el trabajo diario:** una clave de pago con un límite de gasto mensual. Pagas lo que usas, y los modelos potentes se equivocan menos que los pequeños gratuitos.

Los modelos gratuitos aparecen y desaparecen. Si uno ya no está o responde despacio, elige otro de la lista.

## Cómo funciona en Kloster

Kloster AI Studio es una aplicación gratuita para Windows, macOS y Linux. No tiene un modelo propio, así que conectas una de las tres opciones:

- Para OpenRouter, elige **Iniciar sesión con OpenRouter**. Los modelos gratuitos están al principio de la lista.
- Para Gemini, pega tu clave.
- Para Ollama, ábrelo y elige **Buscar mis modelos**. No hace falta clave.

Las peticiones van directamente de tu ordenador a la empresa que elegiste, sin un servidor de Kloster en medio. Los pasos están en [la guía para conectar un modelo](/guides/connect-an-ai-provider/).
