---
title: Descargar Kloster AI Studio
description: Cómo abrir la aplicación por primera vez y qué necesitas.
---

{{#unpublished}}
## Por qué aún no hay un archivo

Los instaladores funcionan en nuestras pruebas automáticas en Windows, macOS y Ubuntu, pero la primera versión no ha salido. Hasta entonces, no confíes en un instalador de Kloster de ningún otro sitio. Puedes [compilar la aplicación a partir de su código fuente](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## Ábrela por primera vez

Los archivos vienen de las [versiones del proyecto en GitHub]({{repository}}/releases/latest). No uses un instalador de Kloster de ningún otro sitio.

{{#windows-unsigned}}
### Windows

Nuestro instalador aún no tiene una firma de pago, así que Windows no puede saber quién lo hizo. Muestra «Windows protegió su PC». Comprueba el archivo como se explica más abajo y después elige **Más información** y **Ejecutar de todas formas**.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Nuestra aplicación aún no está registrada en Apple, por eso macOS no la abre enseguida.

1. Abre el archivo `.dmg` y arrastra la aplicación a la carpeta Aplicaciones.
2. Abre la aplicación una vez. macOS dice que no puede comprobarla. Cierra el mensaje sin moverla a la papelera.
3. Abre **Ajustes del Sistema** y después **Privacidad y seguridad**. Baja y elige **Abrir igualmente**.

macOS pregunta solo una vez.

{{/macos-unsigned}}
{{#linux}}
### Linux

En Ubuntu y Debian, abre el archivo `.deb` con el centro de aplicaciones o instálalo en la terminal:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

Una AppImage es un solo archivo que no se instala. Permite que se ejecute y ábrela:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

Si dice que falta FUSE, ábrela así:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Para guardar una clave, la aplicación necesita un servicio de contraseñas en marcha, como GNOME Keyring.

{{/linux}}
## Comprueba el archivo

Cada versión tiene una lista de [sumas SHA-256]({{repository}}/releases/latest/download/SHA256SUMS). Si la suma de tu archivo está en la lista, el archivo llegó tal como lo publicamos. Este comando la muestra:

| Sistema | Comando                   |
| ------- | ------------------------- |
| Windows | `Get-FileHash <archivo>`  |
| macOS   | `shasum -a 256 <archivo>` |
| Linux   | `sha256sum <archivo>`     |

## Versiones nuevas

La aplicación te avisa cuando sale una versión nueva y la instala cuando pulsas «Actualizar y reiniciar». Tus tareas y tu configuración se conservan. Un `.deb` no puede actualizarse solo: instala el archivo nuevo encima del anterior.

{{/published}}
## Qué más necesitas

- Una clave de OpenAI, Anthropic, Google Gemini u OpenRouter, o bien Ollama con un modelo en tu ordenador, o un servidor compatible con la API de OpenAI. [Cómo conectar un proveedor](/guides/connect-an-ai-provider/)
- Una carpeta de proyecto en tu ordenador. La aplicación no abre carpetas remotas.

## Cuánto cuesta

La aplicación es gratuita. Con tu propia clave no necesitas una cuenta, y tu proveedor de IA te cobra lo que usas, a sus propios precios.
