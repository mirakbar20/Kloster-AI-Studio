---
title: No dejes contraseñas ni claves en los prompts
description: Por dónde se cuelan los secretos en un prompt, cómo preparar un proyecto para evitarlo y qué hacer si uno ha salido.
---

Todo lo que envías a un modelo de IA sale de tu ordenador. El proveedor lo recibe y lo guarda durante el tiempo que digan sus condiciones. Para la mayor parte del código no pasa nada. Para una contraseña sí, y los secretos viajan en los prompts más a menudo de lo que se cree, casi siempre por descuido.

## Por dónde se cuelan

- **Archivos adjuntos.** Adjuntas un archivo de configuración para preguntar por una opción. La contraseña de la base de datos está cuatro líneas más abajo.
- **Salida de la terminal.** Pegas un error. Encima del error, la herramienta imprimió todo su entorno.
- **Registros.** Los registros de peticiones suelen contener tokens de sesión en las cabeceras o en las direcciones web.
- **Cadenas de conexión.** `postgres://app:hunter2@db.example.com/shop` parece una dirección, pero contiene una contraseña.
- **Pruebas y ejemplos.** Alguien usó una clave real «solo por ahora» hace dos años.

Un asistente que lee archivos por su cuenta añade otra vía: puede abrir un archivo con secretos porque le pareció relevante.

## Prepara el proyecto para que sea difícil filtrar algo

1. Guarda los secretos en archivos con nombres habituales, como `.env`, `*.pem` y `credentials.json`. Las herramientas conocen esos nombres y pueden saltárselos.
2. Sube un archivo de ejemplo sin valores reales. `.env.example` dice a las personas y a los asistentes qué opciones existen, así nadie necesita abrir el de verdad.
3. Lee los secretos del entorno desde el código. Así, un archivo de código siempre se puede compartir.
4. Añade los archivos reales a `.gitignore` el primer día, no después del primer error.

## Limpia el texto antes de pegarlo

Léelo una vez de arriba abajo y busca cadenas largas al azar, las palabras `key`, `token`, `secret` y `password`, y cualquier cosa después de dos puntos en una dirección web. Cambia el valor, pero conserva la forma:

```text
Authorization: Bearer [quitado]
postgres://app:[quitado]@db.example.com/shop
```

El modelo necesita la forma para ayudarte. Nunca necesita el valor.

## Si un secreto ya ha salido

Borrar el chat no lo trae de vuelta. Trata el secreto como si fuera público:

1. Crea uno nuevo y empieza a usarlo.
2. Desactiva el antiguo en el servicio que lo emitió.
3. Mira el registro de actividad de ese servicio durante el tiempo intermedio.
4. Averigua cómo llegó al prompt y cierra esa vía.

Hazlo en este orden. Buscar al culpable puede esperar. La clave antigua, no.

## Cómo funciona esto en Kloster

Los archivos que suelen contener secretos no aparecen en el árbol de archivos, y el asistente no puede previsualizarlos, adjuntarlos ni leerlos. La lista incluye archivos `.env`, claves privadas, credenciales de la nube y de gestores de paquetes, bases de datos de contraseñas, el estado de Terraform y las copias de seguridad de todo ello. Los archivos que terminan en `.example` siguen visibles.

En la salida de los comandos se buscan formatos de token conocidos, y las coincidencias se quitan antes de guardar o enviar el texto. Esto solo detecta formatos conocidos. Una contraseña que parezca una palabra normal pasará, así que el consejo de leer sigue valiendo.

La clave de tu proveedor está en el almacén de credenciales de tu sistema operativo. La aplicación no vuelve a mostrarla después de guardarla.
