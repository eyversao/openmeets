<a id="readme-top"></a>

<div align="center">

<img src="media/banner-es.png" alt="Banner de OpenMeets: powerlifting en vivo, libre y abierto. Una barra cargada a 215 kg, tres luces blancas y un nuevo récord." width="100%">

<br><br>

<a href="../../README.md#readme-top"><img src="https://img.shields.io/badge/English-111111?style=for-the-badge" alt="English" height="30"></a>&nbsp;
<a href="#readme-top"><img src="https://img.shields.io/badge/Espa%C3%B1ol-1F3A5F?style=for-the-badge" alt="Español" height="30"></a>&nbsp;
<a href="README_zh.md#readme-top"><img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-111111?style=for-the-badge" alt="简体中文" height="30"></a>

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../marca/logotipo-blanco.svg">
  <img src="../../marca/logotipo-horizontal.svg" alt="OpenMeets" height="56">
</picture>

### Una competencia de powerlifting en vivo, desde un portátil en la mesa.

**Gratis y de código abierto. Úsalo en la web, o instálalo en el gimnasio y lleva todo el meet sin internet.**

[![Versión 1.3.1](https://img.shields.io/badge/versi%C3%B3n-1.3.0-1F3A5F)](../../CHANGELOG.md)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-111111)](../../LICENSE)
[![Pruébalo en línea](https://img.shields.io/badge/pru%C3%A9balo-openmeets.web.app-1F3A5F)](https://openmeets.web.app)
[![Instalador para Windows](https://img.shields.io/badge/Windows-OpenMeets--Setup.exe-111111?logo=windows&logoColor=white)](https://github.com/eyversao/openmeets/releases/latest)
[![Servidor en Rust](https://img.shields.io/badge/servidor-Rust-111111?logo=rust&logoColor=white)](#cómo-funciona)
[![Funciona sin internet](https://img.shields.io/badge/funciona-sin%20internet-1F3A5F)](#empezar)

[Empezar](#empezar) · [Por qué OpenMeets](#por-qué-openmeets) · [Funciones](#funciones) · [Federaciones](#federaciones) · [Desarrollo](#desarrollo) · [Preguntas](#preguntas-frecuentes) · [Documentación](../index.html)

<br>

<img src="media/openmeets-es.gif" alt="Marcador en vivo de OpenMeets: se cargan los discos hasta 215 kg, el atleta hace la sentadilla, se encienden tres luces blancas con Válido, el atleta sube al primer puesto de la clasificación y titila la tarjeta de Nuevo récord." width="100%">

</div>

---

## Qué es OpenMeets

Un solo equipo lleva la mesa. Los tres jueces votan con el teléfono y las luces se encienden a la vez en la pantalla de tarima, en la transmisión y en todos los teléfonos de la sala. Atletas, entrenadores y público siguen el meet en vivo desde su propio teléfono.

La versión **1.2.0** lo convierte en un sistema completo para el día del meet: organiza la competencia por fases y puestos, lleva casi solo la pantalla de tarima y la transmisión, deja que los entrenadores declaren intentos desde el teléfono y cierra con un informe oficial en PDF.

<p align="center">
  <img src="media/pantalla-tarima.png" alt="Pantalla de tarima: atleta, intentos, carga de discos, reloj con cuenta atrás, lo que necesita para ganar o subir al podio y la hora estimada de fin." width="100%">
</p>

## Por qué OpenMeets

OpenMeets no quiere servir para todo. Está hecho para quien organiza y necesita **una mesa fiable, una transmisión cuidada y ningún susto cuando se cae la Wi-Fi.** Esta es una comparación honesta, a diciembre de 2026.

| | **OpenMeets** | **Excel + proyector** |
| --- | --- | --- |
| Funciona sin internet en el gimnasio | Sí (app para Windows) | Sí |
| Código fuente | Abierto, MIT | No aplica |
| Los jueces votan desde el teléfono y las luces salen a la vez | Sí, y también mandos Bluetooth y USB | No |
| Reglas de federación integradas | IPF, IPL, USPA, WRPF, WPC, USAPL y perfiles genéricos | A mano |
| Overlay de transmisión para OBS | Dos diseños, escenas automáticas y control de OBS | A mano |
| Repetición instantánea con cámara | Sí | No |
| El entrenador declara intentos desde el teléfono | Sí, la mesa aprueba | No |
| Informe oficial de resultados en PDF | Automático | A mano |
| Puestos del equipo con PIN o QR | Sí | No |
| App en español e inglés | Sí | Depende |
| Madurez y tamaño de la comunidad | **Nuevo, pequeño** | Todo el mundo lo conoce |

Dónde LiftingCast va por delante hoy: tiene años de meets detrás, una comunidad grande y una experiencia móvil muy pulida para el público. Si ya lo usas y el recinto tiene buen internet, quizá no necesites cambiar. OpenMeets es para cuando quieres que el software sea tuyo, trabajar sin conexión, hablar español en la mesa o personalizar la transmisión.

<p align="right"><a href="#readme-top">↑ volver arriba</a></p>

## Empezar

OpenMeets se usa de dos formas. La app es la misma; cambia dónde vive el meet.

| | Web | App para Windows |
| --- | --- | --- |
| **Instalar** | Nada | `OpenMeets-Setup.exe` o `OpenMeets-Portable.exe` |
| **Internet en el gimnasio** | Hace falta | No hace falta |
| **Cuenta** | Google, para organizar | Ninguna |
| **Para** | Probarlo, meets pequeños o con buena Wi-Fi | El día de la competencia en un gimnasio |

### En la web

Entra en [openmeets.web.app](https://openmeets.web.app) e inicia sesión con Google para crear tus meets. Jueces, pantallas y público solo abren el enlace que compartes; nunca necesitan cuenta. El público solo inicia sesión si quiere seguir atletas o dar «Me gusta», y la cuenta del organizador nunca se muestra en las páginas públicas.

### En el gimnasio (app para Windows)

1. Descarga `OpenMeets-Setup.exe` (instalador, sin permisos de administrador) u `OpenMeets-Portable.exe` (sin instalar, se ejecuta desde una memoria USB) de la [última versión](https://github.com/eyversao/openmeets/releases/latest).
2. Ábrelo. El asistente te lleva por la licencia, la carpeta de instalación y los accesos directos.
3. Abre OpenMeets en el equipo de la mesa. Te muestra la dirección que deben abrir los teléfonos y el PIN del organizador.
4. Conecta a la misma Wi-Fi los teléfonos de los jueces, la pantalla de tarima y a quien quiera seguirlo. Si el gimnasio no tiene Wi-Fi, activa el hotspot del portátil o el de un teléfono.

La primera vez, Windows pregunta por el Firewall: permite las **redes privadas** para que se conecten los teléfonos. El resto está en la [guía rápida](../guia-rapida.html).

### Red local o en línea

- **Red local:** todo corre en el equipo de la mesa. Teléfonos y pantallas abren su dirección. Nada sale del recinto si no lo publicas.
- **En línea:** la web de openmeets.web.app son archivos estáticos en Firebase Hosting con Firestore detrás. No hay un servidor nuestro en medio y cada cuenta de Google es dueña de los meets que crea. Puedes alojarla en tu propio proyecto de Firebase.

## Cómo funciona

```mermaid
flowchart LR
  M["Equipo de la mesa<br/>servidor OpenMeets"] -- Wi-Fi --> J["3 jueces<br/>teléfonos"]
  J -- blanca / roja --> M
  M --> S["Pantalla de tarima<br/>+ transmisión"]
  M --> P["Atletas, entrenadores<br/>y público"]
  M --> O["OBS: escenas,<br/>repetición, tarjetas"]
```

El servidor es un único ejecutable en Rust con la web dentro, así que un portátil normal atiende todos los teléfonos del gimnasio. Los meets se guardan como archivos JSON en ese equipo y la app abre sin conexión.

## Funciones

### Novedades de la 1.3.0: más rápido de usar

- **Paleta de comandos** (Ctrl/⌘+K o `/`): busca atletas, meets y secciones, y haz cambios rápidos con palabras, con vista previa y deshacer, por ejemplo `rack andrés 13`, `intento 2 juan 220` o `grupo B`.
- **Atajos de teclado** en toda la app: `g` + una letra para cambiar de sección y `?` para ver los atajos de cada pantalla.
- **Panel**: todo el meet de un vistazo para el organizador, con cada tarima en vivo y una tabla de atletas e intentos editable como una hoja de cálculo.
- **Calentamiento** al estilo de LiftingCast en vivo, con el orden de salida, la cola de flights con cuenta atrás y tarjetas para seguir atletas.
- **Móvil y PC**: barra de navegación inferior en el teléfono, botones de 44 px y diseños más anchos en pantallas grandes.


### Antes del meet: organización por fases y puestos

El organizador avanza por cuatro fases (**Preparar, Puestos, Supervisar, Cerrar**) en lugar de una lista larga de pestañas. En **Puestos**, cada persona del equipo tiene su estación con enlace, **PIN** o **código QR**: pesaje, mesa, jueces, cargadores, calentamiento y transmisión. Cada quien ve en su teléfono solo lo que necesita.

<p align="center">
  <img src="media/puestos.png" alt="Organizar, Puestos: una tarjeta por estación (pesaje, mesa, jueces, cargadores, calentamiento, transmisión) con botones para abrir, enviar al teléfono y crear acceso." width="100%">
</p>

- **Inscripción y pesaje** dentro de OpenMeets, sin hoja de cálculo. Check-in en el pesaje, **credenciales con QR** para atletas y entrenadores, y un pesaje que propone el cambio de categoría de peso.
- **Perfiles de federación, equipamiento y modalidades.** Raw, con vendas, single-ply y multi-ply; powerlifting completo (SBD), solo banca, solo peso muerto y push-pull. Barras de 20 o 25 kg según la regla, con collarines.
- **Programa del día:** sesiones, flights con reparto sugerido, atletas retirados y no presentados, y hora estimada de cada flight.
- **Divisiones de premiación:** varias por atleta, un generador, coeficiente de masters e importación y exportación de CSV de LiftingCast.
- **Revisor de reglas** que contrasta el meet con el perfil de la federación antes de empezar.

<p align="center">
  <img src="media/puestos-claro.png" alt="La misma pantalla de Puestos con el tema claro." width="80%">
</p>

### En la mesa

- **Control de mesa** con reloj con cuenta atrás, peso de la barra y carga de discos, orden de salida, intentos y resultados, con **Deshacer** en cada acción.
- **Ajustes de tarima**, sincronizados entre varias mesas, y la mesa aprueba las declaraciones de los entrenadores con un toque.
- **Intento extra** por error de carga, **4.º intento** para récord, decisiones del jurado y lo que necesita cada atleta para el podio.
- **Jueces:** votan con el teléfono o con mandos Bluetooth y USB. Las luces solo se muestran cuando han votado los tres. La aprobación puede ser abierta, por la mesa o con un código de 6 dígitos.

<p align="center">
  <img src="media/mesa.png" alt="Mesa: la atleta en la tarima con 162,5 kg, los tres jueces, la carga de discos, el reloj y el orden de salida." width="100%">
</p>

### Zona de calentamiento

- **Racks y comborack** de cada atleta, con imágenes vectoriales de los brazos de seguridad y la altura del rack. Los racks se abaten solo en la sentadilla.
- La pantalla pública de calentamiento muestra quién sale y cuándo, y una **ventana flotante** con la transmisión en vivo se puede arrastrar, redimensionar, acoplar o minimizar.

<p align="center">
  <img src="media/calentamiento-racks.png" alt="Calentamiento: altura del rack y posición del comborack de cada atleta, con cinco opciones en imagen vectorial." width="100%">
  <img src="media/calentamiento-envivo.png" alt="Pantalla de calentamiento con la ventana flotante de la transmisión." width="100%">
</p>

### Pantalla de tarima y transmisión

- **Pantalla de tarima nueva:** reloj con décimas, «Necesita X kg» para ganar o llegar al podio, los siguientes atletas y los horarios estimados.
- **HUD de transmisión v3** con estilo liquid glass y **HUD v2 «Noche TV»** (añade `&v=2` a la dirección) con ficha centrada con foto, **pelea por el podio** animada y **resumen al final de cada flight**. Los overlays son translúcidos para que se vea la cámara.
- **Producción automática:** control de **OBS** por WebSocket para cambiar de escena, una bandeja de **tarjetas para redes** y **repetición instantánea** con cámara.

<p align="center">
  <img src="media/hud-noche-tv.jpg" alt="HUD Noche TV v2 sobre un fondo de gimnasio: tarjeta de mejor levantadora con nombre, club, puntos GL y total." width="100%">
</p>

### Atletas y entrenadores

- **Declaraciones del entrenador desde el teléfono:** cada atleta o entrenador recibe un código (o QR) para declarar el siguiente intento; la mesa lo aprueba.
- **Foto de perfil y canción de Spotify** del atleta (el puesto de Música) para su salida a la tarima.
- Un **perfil por atleta** con todos sus meets, marcas personales y una tabla de récords que guarda quién tenía cada marca antes.

<p align="center">
  <img src="media/coach-movil.png" alt="Vista del entrenador en el teléfono: nombre de la atleta, peso declarado del siguiente intento con botones de menos y más, y la sección de foto y canción." width="40%">
</p>

### Público y resultados

- **Página pública** de cada meet con en vivo, resultados, atletas, equipos y mejor levantador, en el mismo canal en vivo que la pantalla de tarima.
- **Seguir atletas y «Me gusta»** con inicio de sesión (versión en línea) y avisos con sonido.
- **Informe oficial de resultados en PDF**, generado automáticamente, además de la hoja oficial, el **acta de récords** y la exportación a **OpenPowerlifting**.

<p align="center">
  <img src="media/pagina-publica.png" alt="Página pública del meet con tema oscuro: tarima en vivo con la atleta, los siguientes y el horario." width="100%">
</p>

<table>
  <tr>
    <td width="50%"><img src="media/informe-portada.png" alt="Portada del informe oficial en PDF."></td>
    <td width="50%"><img src="media/informe-numeros.png" alt="Página del informe PDF con el torneo en números."></td>
  </tr>
</table>

### Nueva imagen

Una identidad nueva, **azul noche y acero**, en la app, la transmisión, el PDF y el manual de marca ([`marca/`](../../marca/LEEME.md)), con tema claro y oscuro.

## Federaciones

OpenMeets trae perfiles con las categorías de edad, las clases de peso, las reglas de récord y de 4.º intento de cada federación: **IPF, IPL, USPA, WRPF, WPC y USAPL**, además de perfiles genéricos. Cada perfil fija también el momento del pesaje, la barra y los discos y la fórmula de puntaje (GL, DOTS, Wilks). Los perfiles marcados como no confirmados (GPC, FCLP) son estimaciones prudentes: contrástalos siempre con el reglamento vigente de tu federación. Las fuentes están en [`docs/federaciones-reglas.md`](../federaciones-reglas.md).

## Requisitos

- **Web:** Chrome, Edge, Safari o Firefox recientes.
- **App para Windows:** Windows 10 u 11 en el equipo de la mesa. Los teléfonos y las pantallas solo necesitan un navegador.
- Los mandos de jueces Bluetooth y USB necesitan Chrome o Edge de escritorio. El control de OBS necesita OBS 28 o posterior con su WebSocket activado.

## Desarrollo

```bash
npm install
npm start          # servidor de desarrollo (Node.js) en la dirección que muestra
npm test           # pruebas contra el servidor de Node
npm run nativo     # compila la app nativa para Windows (servidor en Rust)
OPENMEETS_SERVIDOR=rust npm test   # las mismas pruebas contra el servidor de Rust
```

La especificación está en [`docs/ESPECIFICACION.md`](../ESPECIFICACION.md). La carpeta [`docs/`](../index.html) es un sitio estático: instalación, organizar un meet, inscripciones y pesaje, la mesa, jueces y mandos, pantalla de tarima y OBS, la transmisión, récords, el modo federación y las notas técnicas (API y modelo de datos). Abre `docs/index.html` en un navegador y deja las carpetas juntas.

## Preguntas frecuentes

<details>
<summary><strong>¿Necesito internet en el gimnasio?</strong></summary>

Con la app para Windows, no. El equipo de la mesa lo sirve todo por la red del gimnasio. La versión web sí necesita conexión.
</details>

<details>
<summary><strong>¿Qué necesitan los jueces?</strong></summary>

Un teléfono en la misma Wi-Fi que la mesa. Si prefieres mandos físicos, en la carpeta `mandos/` hay programas para Arduino y ESP32 para armarlos.
</details>

<details>
<summary><strong>¿Cómo evito que un extraño vote?</strong></summary>

Usa la aprobación **por la mesa**, donde la mesa aprueba el teléfono de cada juez con un toque, o el modo de **código**, donde la mesa reparte un código de 6 dígitos. Cambiar el código deja fuera a todos los teléfonos que tenían el anterior.
</details>

<details>
<summary><strong>¿Dónde están mis datos y cómo hago copia de seguridad?</strong></summary>

En la app para Windows, en `%LOCALAPPDATA%\OpenMeets\datos`. Copia esa carpeta para respaldarla. Desinstalar OpenMeets no la toca, salvo que marques la casilla que la borra. En la web, tus meets se guardan con tu cuenta de Google.
</details>

<details>
<summary><strong>¿OpenMeets está afiliado a LiftingCast o a alguna federación?</strong></summary>

No. Toma ideas de LiftingCast, pero no está afiliado a LiftingCast, a la IPF ni a ninguna otra federación.
</details>

## Licencia

[MIT](../../LICENSE) © 2026 Eyver Gomez. Puedes usarlo, copiarlo y cambiarlo, también en meets de pago.

## Créditos

Hecho por **Eyver Gomez** ([@eyversao](https://instagram.com/eyversao) · [GitHub](https://github.com/eyversao)). Mira también la [página de créditos](../creditos.html).

<p align="right"><a href="#readme-top">↑ volver arriba</a></p>
