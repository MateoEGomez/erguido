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
- Análisis de escritorio: subís una foto de tu puesto de trabajo y la IA evalúa monitor, silla, teclado, luz y postura, con los cambios ordenados por impacto.

## Privacidad

El video de la cámara se procesa 100% en el dispositivo y nunca se envía. Al coach solo le llegan números agregados (minutos, porcentajes, cantidad de alertas). La única imagen que se manda a la IA es la foto del escritorio que el usuario elige subir, achicada a 1280 px.

## Cómo correrla

La cámara requiere `localhost` o HTTPS. Desde esta carpeta:

```
npx http-server -p 3010 -c-1
```

y abrir http://localhost:3010 en Chrome o Edge.

## Proveedor de IA

En la tarjeta Coach IA se elige el proveedor y se carga su API key. Queda guardada solo en el navegador, nunca en el código. Al guardarla, la app la verifica y elige modelos económicos:

| Key | Coach | Foto del escritorio |
|---|---|---|
| Gemini gratuita ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)) | gemini-3.8-flash, con respaldo en otros modelos gratis | igual |
| Gemini paga | gemini-3.5-flash-lite | gemini-3.8-flash |
| Claude, beta ([platform.claude.com](https://platform.claude.com)) | Claude Haiku 5.5 | Claude Haiku 5.5 |

Para saber si una key de Gemini es paga, la app hace un pedido mínimo (16 tokens de salida como máximo) a un modelo que no tiene plan gratuito. La API de Claude siempre es paga, aunque los planes Max, Ultra y Team de claude.ai incluyen créditos mensuales para la API.

Si Gemini está saturado (503) la app reintenta y cambia de modelo sola.

## Deploy

Al ser HTML/CSS/JS puro, se publica en GitHub Pages sin build: Settings → Pages → rama `main`.
