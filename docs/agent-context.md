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
- 0.2.0: el dueño pidió letras de internet sincronizadas: LRCLIB (gratis, sin cuenta) con caché y un ajuste
  de sincronía por canción (Adelantar / Retrasar, 0,5 s). Arreglos: las canciones sueltas usaban la misma
  portada y fondo para todas (ahora cada canción lleva su imagen); al volver hacia arriba la página no
  llegaba al título (Steam solo desplaza hasta el botón enfocado). Transiciones suaves: fundido de portadas
  y fondo, entrada de títulos, paneles y páginas, y líneas de letra que se aclaran y desenfocan.
- Después (pedido del dueño): sin botones Adelantar/Retrasar; al cambiar de línea la letra vuelve a la
  línea en curso aunque se haya movido por ella; el crédito de LRCLIB va al final de la letra, no a la vista.
- Después: la letra de LRCLIB va antes que la de las etiquetas (el dueño la prefiere); el `.lrc` sigue
  primero. El panel de acceso rápido tiene el aspecto de Reproduciendo: portada difuminada de fondo,
  portada grande, controles redondos y barras propias de progreso y volumen. Los interruptores van plegados
  en "Ajustes" (el dueño quiere el panel limpio). La portada de Reproduciendo se ajusta al alto libre de la
  columna para que nada se corte arriba ni abajo.
- 0.3.0 (pedido del dueño): la cola ya no borra las canciones reproducidas (antes solo mostraba las
  siguientes, así que se vaciaba); ahora muestra las reproducidas atenuadas, la actual y las siguientes.
  Favoritos (♥ en Reproduciendo y en el menú Y) y playlists propias (pestaña Playlists, crear, renombrar,
  eliminar, añadir y quitar canciones), guardadas por id en los ajustes del plugin.
- Después: elegir una línea de la letra desplazaba la página entera (scrollIntoView mueve también los
  contenedores con overflow oculto) y volvían las franjas arriba y abajo. Ahora solo se desplaza la caja de
  la letra, la página usa `overflow: clip` y un guardián devuelve a 0 cualquier desplazamiento de la página.
- Después: cola como Apple Music (Historial arriba, al deslizar; A continuación al inicio; la canción en curso
  no es una fila). Encabezado de Biblioteca en dos filas fijas: título y Actualizar; pestañas a la izquierda y
  Ordenar solo en Álbumes, a la derecha. Actualizar ya no cambia de texto (gira el icono), nada se desplaza.
- Después (pedido del dueño): más animación. Indicador deslizante en las pestañas y contenido que entra
  desde el lado de la pestaña elegida; páginas que entran desde la derecha al abrir y desde la izquierda al
  volver; Reproduciendo sube como una hoja con la portada y los controles escalonados; filas y portadas que
  entran una tras otra; cada botón se encoge un instante al pulsarlo; play/pausa y el corazón cambian con un
  giro o rebote; Actualizar gira el icono y pulsa mientras busca.
- Después (pedido del dueño: menos palabras, que el movimiento hable): la cola es una sola lista sin
  títulos; la canción en curso sigue en ella como tarjeta más grande con ecualizador, las reproducidas arriba
  atenuadas. Las filas se identifican por posición, así que al cambiar de canción el resaltado se mueve y la
  lista se desliza en lugar de reconstruirse. Aleatorio/Repetir solo con iconos. Al cambiar de canción la
  portada da un pequeño rebote; una canción que pasa a sonar en una lista destella una vez.
- Después: desde Reproduciendo, el botón de álbum apilaba la página sobre el reproductor y B iba y venía
  entre ambos sin llegar a la Biblioteca. Ahora abrir un álbum o playlist desde Reproduciendo cierra el
  reproductor (como Apple Music), una página ya abierta en la pila se reutiliza en vez de repetirse, y álbumes
  y playlists tienen arriba un botón "‹ <página anterior>" que hace lo mismo que B.
- Después: el botón "‹ Biblioteca" entra deslizándose tras la página y su flecha se inclina al enfocarlo.
  En álbumes y playlists, al bajar, la portada grande se encoge, baja un poco y se desvanece, y aparece arriba
  una barra difuminada con la portada pequeña y el título (useCollapse: variables CSS por cuadro, sin re-render).
- 0.3.1 (pedido del dueño): Reproduciendo es monocromo como en Apple Music: el ecualizador de la cola y el
  corazón de favorito son blancos (contorno si no es favorita, relleno si lo es). El rojo queda en las listas.
- 0.3.1: al abrir la letra (desde la cola u otra página) se coloca al instante en la línea que suena y el
  foco entra por esa línea; antes empezaba arriba y esperaba a la siguiente línea. Las letras vistas en la
  sesión se guardan en memoria (40) para mostrarse sin "Buscando la letra…".
- 0.3.2: pantalla apagada, visor de capturas encima o consola suspendida. Al volver (visibilitychange, focus,
  online, RegisterForOnResumeFromSuspend) `player.wake()` relee la posición real y sube `wakes`; la letra se
  coloca al instante en la línea que suena, se recoloca si el cuadro cambia de tamaño (ResizeObserver) y no
  desliza si no se ve o el salto es largo. Una letra fallida sin conexión se busca de nuevo al volver. Si el
  audio de una canción ya empezada falla (conexión caída al suspender), se recarga una vez en el mismo
  segundo en vez de saltarla; solo sigue sonando si sonaba. Suspender pausa (lo hace Steam) y no se reanuda solo.
- 0.3.2: `window.WavesNowPlaying` (version 1) comparte con otros plugins (Glass) la canción actual:
  título, artista, portada y si suena; más `toggle()` y `subscribe()`. Se quita al descargar el plugin.
