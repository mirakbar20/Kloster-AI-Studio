---
title: Compila Kloster AI Studio desde el código fuente
description: Las herramientas que necesitas en Windows, Linux y macOS, los cuatro comandos y soluciones a problemas habituales.
---

{{#published}}
La mayoría de la gente no necesita esta página: mejor [descarga el instalador](/download/). Compila la aplicación si antes quieres leer o cambiar el código.

{{/published}}
{{#unpublished}}
Todavía no hay un instalador público. Hasta que salga, puedes compilar la aplicación tú.

{{/unpublished}}
Son cuatro comandos. La primera compilación es lenta, porque incluye la parte nativa de la aplicación.

## Qué se ha probado

| Sistema         | Estado                                                                    |
| --------------- | ------------------------------------------------------------------------- |
| Windows 10 y 11 | Compilada, instalada y usada                                              |
| Ubuntu          | Nuestras pruebas automáticas la instalan, la abren y la quitan            |
| macOS           | Nuestras pruebas automáticas la instalan, la abren y la quitan: macOS 15 con chip Intel, macOS 26 con chip de Apple |

## Instala las herramientas

Necesitas esto en todos los sistemas:

- **Node.js** 20.19 o posterior. Nosotros usamos la versión 24.
- **pnpm** 12. Ejecuta `corepack enable`, o `npm install -g pnpm@12` si tu Node.js no trae Corepack.
- **Rust**, la versión estable actual, desde [rustup.rs](https://rustup.rs/).
- **Git**.

**En Windows**, instala además Visual Studio Build Tools 2022 con «Desarrollo para el escritorio con C++» y un Windows SDK actual. WebView2 ya forma parte de Windows 11.

**En Ubuntu o Debian**, instala las bibliotecas del sistema:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Para otros sistemas, sigue la [lista de requisitos de Tauri](https://tauri.app/start/prerequisites/).

## Compila y abre

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

La aplicación se abre en su propia ventana. `pnpm dev` sin `tauri` abre una vista previa en el navegador. La vista previa muestra la interfaz, pero no puede abrir proyectos ni enviar tareas.

## Crea un instalador para ti

Esto crea los instaladores para el sistema en el que estás:

```bash
pnpm --filter @kloster/desktop tauri build
```

Los encuentras en `apps/desktop/src-tauri/target/release/bundle/`: un instalador en Windows, un `.dmg` en macOS, una AppImage y un `.deb` en Linux. Windows muestra un aviso de SmartScreen cuando abres el instalador, porque no está firmado. Es normal en un archivo que has compilado tú. No ignores el mismo aviso en un archivo que te haya enviado otra persona.

Una copia compilada por ti no busca versiones nuevas. Para actualizarla, descarga el código nuevo y compila otra vez.

## Primera vez

1. **Elige una carpeta de proyecto.** Escoge un solo proyecto, no toda tu carpeta de usuario. Las herramientas de archivos llegan a todo lo que hay dentro y a nada de fuera.
2. **Conecta un modelo.** [Conecta tu propio proveedor de IA](/guides/connect-an-ai-provider/) describe los pasos.
3. **Escribe tu primera tarea.** Empieza con una pregunta en el modo Preguntar.

## Problemas habituales

**«Port 1420 is already in use.»** Hay otra copia en marcha. Cierra su ventana o termina su proceso en la terminal.

**«link.exe not found» en Windows.** Falta el componente de C++ en Build Tools. Añádelo en Visual Studio Installer y abre una terminal nueva.

**Falta una biblioteca con «webkit2gtk» en Linux.** Los paquetes de arriba no están instalados, o tu distribución es demasiado antigua para tener la versión 4.1.

**El disco está lleno.** La carpeta de compilación de Rust crece hasta varios gigabytes. Puedes borrar `apps/desktop/src-tauri/target` cuando quieras. La siguiente compilación la crea de nuevo.

**La aplicación se abre y se cierra enseguida.** Solo puede haber una copia en marcha. Busca una ventana que ya esté abierta.

Si falla otra cosa, [abre un aviso](https://github.com/mirakbar20/Kloster-AI-Studio/issues) con tu sistema, el comando y las últimas líneas de la salida. Quita antes los datos personales del texto.
