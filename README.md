# Erguido · Coach de postura con IA

App web que usa la cámara para detectar malas posturas frente a la computadora y ayudarte a corregirlas en el momento.

## Qué hace

- Pausa automática: si no hay nadie frente a la cámara durante 30 segundos la sesión se detiene, y al volver se reanuda saludando con una mano a la altura de la cabeza (sostenida 1 segundo) o con el botón. La pausa con el botón también se quita saludando.
- Cuestionario inicial de 5 preguntas (si puede caminar en las pausas, si puede trabajar parado, molestias, equipo y lugar de trabajo) que configura la app y adapta los consejos. Se puede saltear y volver a responder desde Ajustes.
- Detecta 33 puntos del cuerpo en tiempo real con MediaPipe Pose, directamente en el navegador.
- Calibra con tu postura correcta y compara contra ella: encorvado o cabeza adelantada, demasiado cerca de la pantalla, hombros desnivelados y cabeza inclinada.
- Avisa solo si la mala postura se sostiene (3, 8 o 20 segundos) con alerta visual, sonido y notificación del sistema.
- Silueta guía: cuando hay algo para corregir dibuja sobre el video tu postura calibrada, para que te acomodes hasta encajar. Se pone verde al lograrlo.
- Resumen al terminar la sesión: puntaje, comparación con el promedio del último mes (con cuenta), problema principal y un consejo. Apaga la cámara y deja todo listo para otra sesión.
- Objetivo diario y racha (con cuenta): se elige la meta en Ajustes (60 a 90%, 70% de fábrica) y Progreso muestra cómo va el día, los últimos 7 y los días seguidos cumplidos. Un día cuenta con 10 minutos de uso o más, y los fines de semana sin uso no cortan la racha.
- Patrones por horario (con cuenta): guarda la postura de cada hora y, con al menos 3 días de datos, avisa a partir de qué hora empeora y qué problema aparece más.
- Muestra puntaje de sesión, tiempo por problema y línea de tiempo de los últimos 10 minutos.
- Pausa activa cada 30 minutos (configurable): 3 minutos de caminata (o, para quien no puede caminar, 3 minutos de ejercicios sin levantarse) y 4 estiramientos guiados, siguiendo la recomendación de la Asociación Americana de Diabetes de interrumpir el tiempo sentado cada 30 minutos.
- Ejercicios verificados con la cámara: en rotación e inclinación de cuello, círculos de hombros y brazos arriba, la app cuenta las repeticiones en vivo y avanza sola al completarlas. Los demás siguen con reloj. Durante la pausa activa no se mide la postura, y al terminar hay 10 segundos para volver a acomodarse. La pausa tiene sus propios sonidos, distintos del aviso de mala postura.
- Avisos por horas sentado en el día (4, 6 y 8 horas), basados en el metaanálisis de Ekelund et al. (The Lancet, 2016), que asocia estar más de 8 horas diarias sentado con mayor mortalidad en personas poco activas.
- Ventana flotante (Chrome y Edge de escritorio): una mini ventana siempre visible con la cámara, el estado y las alertas mientras trabajás en otras apps.
- Coach IA (Gemini): analiza las estadísticas de la sesión y arma una rutina personalizada.
- Análisis de escritorio: subís una foto de tu puesto de trabajo y la IA evalúa monitor, silla, teclado, luz y postura, con los cambios ordenados por impacto.
- Antes y después del escritorio (con cuenta): guarda cómo estaba cada elemento (no la foto) y Progreso compara los dos últimos análisis: qué mejoró, qué empeoró y qué conviene cambiar ahora.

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

## Historial de progreso (Supabase)

Cada usuario entra con su email (link mágico, sin contraseña) y la app guarda sus sesiones cada 30 segundos de uso y sus análisis de escritorio. La pestaña "Progreso" muestra la postura correcta de los últimos 7 días comparada con la semana anterior, un gráfico de los últimos 14 días, los problemas más frecuentes, el historial de análisis de escritorio y las últimas sesiones. En la pestaña Cámara, un aviso indica si el progreso se está guardando.

Los ajustes (sensibilidad, avisos, pausas, distancia mínima, sonido, notificaciones y proveedor de IA) se guardan en la tabla `preferencias` y siguen a la persona en cualquier dispositivo. Sin sesión iniciada se guardan en el navegador. La API key de la IA nunca se sube a la base: queda solo en el navegador.

Para conectarlo:

1. Crear un proyecto en [supabase.com](https://supabase.com).
2. En SQL Editor, pegar y ejecutar [supabase/schema.sql](supabase/schema.sql). Crea las tablas `sesiones`, `analisis_escritorio` y `preferencias` con seguridad por fila: cada usuario solo puede ver y modificar sus propios datos.
3. En Authentication → URL Configuration, poner `https://erguido.vercel.app` como Site URL y agregar `http://localhost:3010` en Redirect URLs.
4. En Project Settings → API, copiar la Project URL y la clave pública (anon / publishable) a [js/config.js](js/config.js).

La clave pública está pensada para ir en el navegador: la protección la dan las políticas de seguridad por fila. Nunca hay que poner la clave `service_role` (o secret) en el código.

## Deploy

Al ser HTML/CSS/JS puro, se publica en GitHub Pages sin build: Settings → Pages → rama `main`.
