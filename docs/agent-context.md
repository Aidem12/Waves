# Contexto para agentes

## Decisiones del dueño

- Reproductor de música con la estética del reproductor de Apple Music (fondo difuminado con la portada,
  letra grande, botones redondeados, acento rojo `#fa2d48`).
- La música sale de la carpeta Música: cada carpeta con canciones es un álbum (descargar un álbum y
  poner su carpeta ahí).
- Todo desde el modo juego con los controles; nunca pedir el modo escritorio ni la terminal.

## Detalles de diseño

- El audio lo reproduce el navegador de Steam (`HTMLAudioElement`): sin programas ni códecs extra.
  El backend sirve los archivos por un servidor HTTP propio en `127.0.0.1` con token aleatorio,
  porque Decky no sirve archivos de fuera del plugin.
- El reproductor vive fuera de React: la música sigue con el panel y la página cerrados y durante un juego.
- Sin librerías de Python externas: las etiquetas se leen con `backend/tags.py` (solo biblioteca estándar).
- El orden de la cola guarda también el orden original para poder quitar el aleatorio.
- La página se abre en una pila de vistas (biblioteca → álbum → reproduciendo); B vuelve atrás.
- Botones de Steam: `onOptionsButton` es **Y**; ☰ es `onMenuButton`. Los menús usan los dos.

## Historial

- 0.1.0: primera versión. Biblioteca por álbumes y canciones, página de álbum, Reproduciendo con letra
  sincronizada (.lrc o etiquetas) y cola (aleatorio, repetir), volumen, panel de acceso rápido,
  y continuar donde se quedó. Probado en WSL (pruebas y compilación); falta probarlo en la Steam Deck.
