Vigía Manglar es una herramienta de ciencia ciudadana para monitorear en tiempo real el manglar del Atlántico. Cualquier persona, colegio o turista reporta lo que ve con una foto geolocalizada, aunque no tenga internet. La C.R.A. recibe esos reportes validados en un panel de control. Esta guía dice cómo se ve y cómo habla todo lo que lleva la marca: la app, el panel, el pitch, la ficha técnica y la señalética en campo.

## Principios

- **Se entiende de un vistazo.** Quien reporta está de pie en un sendero, al sol, a veces con señal débil. Una acción por pantalla, letra grande (`cuerpo`, 17 px) y botones de al menos 48 px de alto.
- **El lugar manda.** Todo reporte tiene coordenadas. Muéstralas siempre en `coordenada` (mono), con el nombre del sector: «Ciénaga de Mallorquín · 11.0418° N · 74.8556° O».
- **Confiable antes que bonito.** Cada reporte muestra su estado (Pendiente, En revisión, Validado, Descartado) y su código (`VM-2026-0142`), para que la C.R.A. pueda citarlo en un expediente.
- **Quien reporta es un guardián.** Lo nombramos así en toda la marca y le damos insignias (Guardián semilla, Guardián raíz, Guardián mangle) para que siga participando después del evento.

## Logo

El logo es un pin de ubicación con un mangle dentro: la copa en `zaragoza`, las raíces de zanco en `cienaga` y una línea de agua en `mangle-blanco`. Dice «aquí hay manglar y alguien lo está cuidando».

| Archivo (grupo Logos) | Cuándo |
|---|---|
| `vigia-logo-claro.svg` | Logo horizontal sobre `mangle-blanco` o blanco: encabezado del panel, ficha técnica, documentos. |
| `vigia-logo-oscuro.svg` | Logo horizontal sobre `mangle-negro` o `bloque-profundo`: barra superior de la app, diapositivas del pitch. |
| `vigia-simbolo.svg` | Solo el pin: ícono de la app, avatar en redes, marcador de reportes en el mapa. |
| `vigia-simbolo-blanco.svg` | Pin a una tinta blanca sobre fotos o sobre `cienaga-profunda`. |
| `favicon.svg` | Pestaña del navegador, de 16 a 32 px. Lleva menos raíces para que no se emborrone. |

- Deja alrededor del logo un margen libre igual a la mitad del ancho del pin.
- Tamaño mínimo: el símbolo, 24 px de alto; el logo horizontal, 140 px de ancho.
- No lo deformes, no lo rotes, no le cambies los colores ni le pongas sombra, contorno o degradado.
- El nombre en el logo va en Sora: «Vigía» en 700 y «Manglar» en 400 color acento. En archivos para imprenta, convierte el texto a trazos.

## Nombre y voz

- Escribe siempre **Vigía Manglar**: dos palabras, ambas con mayúscula inicial y tilde en la í. Nunca «VigiaManglar», «VIGÍA» ni «la Vigía».
- Lema: «Ciencia ciudadana · Atlántico». Frase de invitación: «Lo que ves en el manglar, cuéntalo aquí».
- Habla de tú, en español de Colombia, con frases cortas que empiezan por el verbo: «Toma la foto», «Marca el lugar», «Envía el reporte».
- Para el ciudadano, palabras de todos los días: «tala», «basura», «relleno», «quema», «agua sucia», «animal herido». En el panel de la C.R.A., añade entre paréntesis el término técnico cuando haga falta: «Relleno (afectación de cobertura)».
- Confirma lo que pasó y lo que sigue, sin «exitosamente» ni signos de exclamación:
  - Sí: «Reporte enviado. Un guardián validador lo revisará en las próximas horas.»
  - Sí: «Sin internet. Guardamos tu reporte y lo enviamos cuando vuelva la señal.»
  - No: «¡Su solicitud ha sido procesada exitosamente!»
- Los errores dicen qué pasó y qué hacer: «La foto no se pudo cargar. Inténtalo de nuevo o envía el reporte sin foto.»
- Sin emojis en la interfaz ni en el pitch.

## Color

Los colores de marca llevan el nombre de las especies de mangle del Atlántico y de la Ciénaga de Mallorquín. En las interfaces usa los tokens de propósito (`fondo`, `superficie`, `tinta`, `acento`…), que cambian solos entre tema claro y oscuro. Los de marca son para el logo, la portada y las piezas gráficas.

- Página en `fondo`; tarjetas y hojas en `superficie` con borde `borde`. Texto en `tinta`; fechas y ayudas en `tinta-suave`.
- `acento` para enlaces, botón principal, pestaña activa y anillo de foco. El texto del botón principal va en `sobre-acento`.
- No uses `cienaga` como color de texto sobre fondos claros: no se lee bien. Usa `cienaga-profunda`, que es lo que pone `acento` en el tema claro.
- `zaragoza` y `sol-caribe` son para ilustraciones e insignias, no para texto.
- `mangle-rojo` se reserva para amenazas activas en el mapa. Nunca decorativo.
- Proporción en piezas de marca (pitch, afiches): 60 % `mangle-negro`, 25 % `mangle-blanco`, 10 % `cienaga`, 5 % `zaragoza` y `sol-caribe`.

### Prioridad de conservación

Responde visualmente a la primera pregunta del reto: dónde ocurre una amenaza y con qué prioridad. Se usa igual en el mapa ciudadano, en el panel y en las exportaciones.

| Nivel | Texto | Fondo del chip | Ícono |
|---|---|---|---|
| Alta | `prioridad-alta` | `prioridad-alta-fondo` | triángulo de alerta |
| Media | `prioridad-media` | `prioridad-media-fondo` | reloj |
| Baja | `prioridad-baja` | `prioridad-baja-fondo` | hoja |

El color nunca va solo: cada chip y cada marcador lleva la palabra («Alta», «Media», «Baja») o su ícono, por las personas daltónicas y las pantallas al sol.

## Tipografía

Tres familias de Google Fonts, cada una con un trabajo:

- **Sora** (`display`): títulos y logo. Geométrica y cercana. Úsala en `titulo-portada`, `titulo-1` y `titulo-2`, nunca en párrafos.
- **Atkinson Hyperlegible** (`texto`): todo lo que se lee. El Braille Institute la diseñó para distinguir letras parecidas (I, l, 1). Así ayuda a niños, adultos mayores y lectores con baja visión. Úsala en `cuerpo`, `cuerpo-chico` y `etiqueta`.
- **JetBrains Mono** (`mono`): datos que se copian o se comparan, como coordenadas, horas y códigos. Úsala en `coordenada` y `codigo`.

Escribe las coordenadas en grados decimales, con cuatro decimales y punto cardinal: `11.0418° N · 74.8556° O`. Las horas, en formato de 24 h: `14:32`. Las fechas: `27 nov 2026`.

## Espacio y forma

- Margen lateral mínimo en el celular: `espacio-4`. Entre tarjetas: `espacio-6`. Entre secciones: `espacio-8`.
- Tarjetas y botones con `radio-md`; campos y fotos en miniatura con `radio-sm`; chips e insignias con `radio-pildora`.
- Las tarjetas se separan con borde, no con sombra. `sombra-hoja` es solo para la hoja que sube sobre el mapa y el botón flotante «Reportar».
- Los recursos gráficos salen del logo: arcos como raíces de zanco, el pin y la línea de agua ondulada. Úsalos en el pitch y los afiches, en `cienaga` sobre `mangle-negro`.

## Iconografía

- Usa [Tabler Icons](https://tabler.io/icons) en su versión de contorno, con trazo de 2 px, a 20 o 24 px. Íconos clave: `map-pin` (ubicación), `camera` (foto), `alert-triangle` (prioridad alta), `clock` (media o en revisión), `leaf` (baja), `circle-check` (validado), `wifi-off` (sin conexión) y `download` (exportar datos).
- Los íconos toman el color del texto al que acompañan. Los de prioridad, el token de su nivel.
- El pin del logo (`vigia-simbolo.svg`) es el marcador de reporte en el mapa. No lo uses como ícono genérico de ubicación dentro de formularios: para eso está `map-pin`.

## Imágenes

- Fotos reales del manglar del Atlántico tomadas por guardianes, con crédito: «Foto: guardián del Colegio Tubará». Nada de fotos de banco de otros lugares.
- En tarjetas, recorte horizontal 4:3 con `radio-sm`. Sobre fotos, el logo va en `vigia-simbolo-blanco.svg`.

## Aplicaciones

- **App ciudadana (celular).** Barra superior en `mangle-negro` con `vigia-logo-oscuro.svg`, cuerpo en `fondo` y botón flotante «Reportar» en `acento` con `sombra-hoja`. Funciona sin conexión y lo avisa con el ícono `wifi-off` y el texto «Sin internet».
- **Panel de la C.R.A.** Tema claro por defecto y encabezado con `vigia-logo-claro.svg`. El mapa va a la izquierda y la lista de reportes a la derecha, con filtros por prioridad, estado y sector. El botón «Exportar datos» entrega GeoJSON y CSV.
- **Pitch (7 minutos).** Fondo `mangle-negro`, títulos en Sora blanca, una idea por diapositiva y la demostración en vivo en el centro. Cierra con el logo y el lema.
- **Ficha técnica (una página).** Fondo blanco, logo claro arriba a la izquierda, y las herramientas e IA usadas en una tabla.
- **Señalética en senderos.** Placa con el símbolo, la frase «Lo que ves en el manglar, cuéntalo aquí» y un código QR que abre la app.
