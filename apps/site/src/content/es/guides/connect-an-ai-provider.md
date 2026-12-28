---
title: Conecta tu propio proveedor de IA
description: Añade una clave de OpenAI, Anthropic, Gemini u OpenRouter, o usa un modelo en tu propio ordenador.
---

Kloster AI Studio no trae un modelo. Conectas un proveedor con tu propia clave, y la aplicación habla con él directamente desde tu ordenador. No hay ningún servidor de Kloster en medio.

## Qué necesitas

Una de estas cosas:

- una clave para la API de **OpenAI**, **Anthropic** o **Google Gemini**
- una clave de **OpenRouter**, un servicio que pasa tus peticiones a modelos de muchas empresas
- **Ollama**, un programa gratuito que ejecuta modelos en tu propio ordenador, sin clave
- la dirección de un servidor **compatible con la API de OpenAI**, con clave o sin ella

Una clave de API no es lo mismo que una suscripción a un sitio de chat. Se crea en la consola para desarrolladores del proveedor, y el uso se factura aparte. Pon allí un límite de gasto mensual antes de empezar. Es la protección más sencilla contra las sorpresas.

Crea la clave en una de estas páginas y cópiala enseguida, porque la mayoría de los proveedores la muestra una sola vez:

- [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) para Claude
- [platform.openai.com/api-keys](https://platform.openai.com/api-keys) para los modelos de ChatGPT
- [aistudio.google.com/apikey](https://aistudio.google.com/apikey) para Gemini
- [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) para OpenRouter

## Añade la clave

La primera vez que abres la aplicación, te pide una carpeta de proyecto y después la clave. Más tarde se hace en la configuración:

1. Abre **Configuración** y busca **Modelos y claves**.
2. Pega la clave de tu proveedor y elige **Conectar**. La aplicación pide al proveedor su lista de modelos. Si funciona, la clave es válida.
3. Abre **Modelos**, justo debajo, para enviar una pregunta de prueba a un modelo.
4. Elige el modelo en el cuadro de mensaje, en Inicio o dentro de una tarea.

La lista de modelos viene del proveedor, así que los nuevos aparecen sin actualizar la aplicación. Un modelo de la lista puede aun así rechazar una función. Si un modelo no acepta herramientas, los modos Editar y Agente pasan a un formato más sencillo.

## Una clave para muchos modelos

Elige OpenRouter y después **Iniciar sesión con OpenRouter**. Se abre el navegador, permites allí el acceso y la aplicación guarda la clave por sí sola. También puedes pegar una clave.

Con OpenRouter pagas a una empresa y eliges entre cientos de modelos. En la aplicación, la lista está ordenada por empresa, y los modelos gratuitos están arriba.

Algunos modelos pueden pensar más o menos tiempo. Para ellos aparece junto al modelo un menú con niveles de bajo a máximo. Un nivel más alto ayuda en las tareas difíciles, pero la respuesta tarda más y cuesta más.

- Los modelos gratuitos tienen un límite diario. En diciembre de 2026 eran 50 peticiones al día para una cuenta que no ha comprado créditos. Una tarea de agente envía una petición en cada paso, así que una tarea larga puede agotar el límite.
- Tu código va a OpenRouter y de allí a la empresa que ejecuta el modelo. Es una empresa más que con una clave propia de Anthropic, OpenAI o Google. Lee las reglas de ambas, sobre todo para los modelos gratuitos.

## Modelos en tu propio ordenador

[Ollama](https://ollama.com/download) ejecuta modelos en tu ordenador. Ábrelo, descarga un modelo que sepa usar herramientas, y después elige Ollama en la aplicación y **Buscar mis modelos**. No hay clave ni nada que pagar, y tus prompts no salen del ordenador. Los modelos que Ollama ejecuta en sus propios servidores no se muestran.

Espera menos que de los modelos grandes. Un modelo pequeño comete más errores, una tarea puede tardar minutos y una tarea larga necesita más memoria.

## Dónde se guarda la clave

La clave va al almacén de credenciales de tu sistema operativo: Administrador de credenciales en Windows, Llavero en macOS y Secret Service en Linux. No se escribe en la base de datos de la aplicación, ni en su configuración, ni en sus registros. Después de guardarla, la aplicación no puede volver a mostrártela. Para cambiarla, pega una nueva.

En Linux tiene que estar en marcha un servicio de contraseñas como GNOME Keyring. Sin él, la aplicación no puede guardar una clave y te lo dice.

## Usa tu propio servidor

Elige **Otro**. Para DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq y LM Studio, la dirección ya está en la lista. Para cualquier otro servidor compatible con la API de OpenAI, escríbela tú. Se puede conectar un servidor de este tipo a la vez. Las reglas para la dirección son estrictas a propósito:

- `http` sin cifrar se acepta para este ordenador, por ejemplo `http://localhost:1234/v1`.
- Para otro ordenador de tu red privada, `http` sin cifrar solo funciona sin clave.
- Todo lo demás necesita `https`.
- Si cambias la dirección del servidor, se elimina la clave guardada. Una clave pertenece al servidor para el que la escribiste, así que tienes que pegarla otra vez.

Con un modelo en tu propio ordenador, tus prompts no salen de él.

## Si no funciona

**La prueba dice que la clave no se acepta.** Mira si falta un carácter al principio o al final, y si la clave es del proveedor que has elegido. Algunos proveedores además piden un método de pago antes de que funcione una clave nueva.

**La lista de modelos está vacía.** Puede que tu servidor no ofrezca una lista. Busca en su documentación la dirección de los modelos.

**Ayer funcionaba.** Mira primero tu uso y tu límite de gasto en la consola del proveedor.

**La conexión falla en el trabajo.** La red de una empresa puede bloquear la dirección. La aplicación no sigue redirecciones, así que una página de acceso de la red también parece una conexión fallida.
