# Erguido · Coach de postura con IA

App web que usa la cámara para detectar malas posturas frente a la computadora y ayudarte a corregirlas en el momento.

## Qué hace

- Detecta 33 puntos del cuerpo en tiempo real con MediaPipe Pose, directamente en el navegador.
- Calibra con tu postura correcta y compara contra ella: encorvado o cabeza adelantada, demasiado cerca de la pantalla, hombros desnivelados y cabeza inclinada.
- Avisa solo si la mala postura se sostiene (3, 8 o 20 segundos) con alerta visual, sonido y notificación del sistema.
- Muestra puntaje de sesión, tiempo por problema y línea de tiempo de los últimos 10 minutos.
- Propone pausas activas guiadas con temporizador.
- Ventana flotante (Chrome y Edge de escritorio): una mini ventana siempre visible con la cámara, el estado y las alertas mientras trabajás en otras apps.
- Coach IA (Gemini): analiza las estadísticas de la sesión y arma una rutina personalizada.

## Privacidad

El video se procesa 100% en el dispositivo. A la IA solo se envían números agregados (minutos, porcentajes, cantidad de alertas), nunca imágenes.

## Cómo correrla

La cámara requiere `localhost` o HTTPS. Desde esta carpeta:

```
npx http-server -p 3010 -c-1
```

y abrir http://localhost:3010 en Chrome o Edge.

## API key de Gemini

Se consigue gratis en https://aistudio.google.com/apikey y se carga desde la app (queda guardada en el navegador, no en el código). La app elige sola el modelo Flash disponible más nuevo.

## Deploy

Al ser HTML/CSS/JS puro, se publica en GitHub Pages sin build: Settings → Pages → rama `main`.
