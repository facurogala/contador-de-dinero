# Contador de Dinero

App móvil para Android e iOS (Capacitor + React) que lleva el control de pagos recibidos, gastos y ahorro, con un **tope diario que se ajusta solo** según lo que gastás.

## Qué hace

- **Pagos recibidos con origen**: sueldo, cliente, venta, transferencia, efectivo, changa u origen personalizado. Podés agregar un detalle libre (ej: "PRG Coaching Francisco") que se muestra abajo del origen en la lista. Los totales por origen se ven en Movimientos.
- **Categorías de ingresos con precio fijo**: desde Meta y Simulador creás servicios como "Asesoría PRG Coaching · 72.000" y al anotar un pago se completa el monto solo.
- **Gastos en 3 tipos**: comunes, **hormiga** (café, kiosco) y **grandes** (compras importantes). Se resumen por separado y se clasifican solos según el monto: por defecto hasta $10.000 es hormiga, desde $50.000 es grande y el resto común. Los umbrales se personalizan en Meta y Simulador, y al anotar un gasto se pueden cambiar a mano.
- **Tope diario automático**:  
  `(plata que queda antes de hoy) ÷ (días que quedan incluyendo hoy)`. Se recalcula cada día, así que si gastás de más el exceso se reparte entre los días restantes.
- **Ingresos del mismo día**: suben el tope de hoy y el promedio de los días que quedan. Cada gasto baja el número del día por su monto completo, aunque tengas un pago mayor ese día.
- **Tope semanal automático**: lo que queda hoy + los próximos días al ritmo prorrateado. Si al ciclo le quedan menos de 7 días, la tarjeta "Tu semana" muestra solo los días que quedan.
- **Carga rápida tipo chat**: escribís `40k`, tocás Enter, después `kiosko` y Enter. El botón Guardar queda siempre visible arriba del teclado.
- **Días restantes ajustables**: una vez creada la meta podés cambiar cuántos días faltan (incluyendo hoy) y el tope diario se recalcula solo.
- **Ajuste suave de sobrantes y excesos**: lo que no gastás hoy sube el tope de los días que quedan. Si te pasás, elegís qué pasa con un switcher instantáneo (desde Hoy o desde Meta y Simulador): bajar el tope de los días restantes o bloquear el gasto hasta que los días sin gastar recuperen el exceso. El cambio se aplica al momento, sin tocar tu plata inicial, tu meta ni el resto del presupuesto.
- **Aviso de exceso**: si gastás de más, te dice con cuánto arrancás mañana o si ya no te queda presupuesto para el ciclo.
- **Simulador de compra**: antes de comprar, probá el monto y te dice si entra en el día, con cuánto arrancás mañana o si te deja sin presupuesto para el resto del ciclo.
- **Exportar a Excel (CSV)**: desde Movimientos descargás un CSV con resumen por año, mes, semana ISO y día, más el detalle de cada movimiento. En Android abre el menú para compartirlo o guardarlo (Excel, Drive, etc.).
- **Cierre de ciclo**: al terminar el período te muestra si cumpliste la meta y arranca un ciclo nuevo con la plata que quedó, sin borrar el historial.
- **Montos con separador de miles**: al escribir ves `1.000.000` en vez de `1000000`.
- **Estética verde oscuro**: base verde profunda con tarjetas de vidrio (glass), brillos neón y acentos de color por categoría (verde, cian, violeta, ámbar, rojo, naranja y azul).
- **Todo local**: los datos se guardan en el celular (localStorage del WebView). No hay cuentas ni servidores.

## Ejemplo rápido

- Tenés $1.000.000 y querés conservar $500.000 en 20 días → tope **$25.000/día** (≈ **$175.000/semana**).
- Un día gastás $35.000 → al día siguiente arrancás con **$24.474/día** (el exceso se reparte entre los 19 días que quedan).
- Dos días seguidos sin gastar → el tope sube a **$27.778/día** (500.000 ÷ 18 días).
- Compra grande de $125.000 → te avisa que mañana arrancás con **$19.737/día** para sostener el mismo plan.

## Widget de Android

La app incluye un widget compacto de una sola fila que muestra **cuánto podés gastar hoy**.

Para agregarlo: mantené presionada una zona vacía del escritorio → **Widgets** → **Contador de Dinero** → arrastrá el widget.

Se actualiza automáticamente cada vez que abrís la app o anotás un pago/gasto. Si todavía no abriste la app después de instalarlo, muestra “Abrí la app para calcular”.

> El widget es solo para Android. Un widget de iOS requiere una extensión WidgetKit que se compila con Xcode en macOS.

## Desarrollo web

```bash
npm install
npm run dev      # app en el navegador
npm test         # tests del cálculo del presupuesto
npm run build    # build de producción en dist/
```

## Webapp / PWA

La app se publica como PWA en GitHub Pages mediante el workflow `.github/workflows/deploy-pages.yml` (cada push a `main` buildea, corre los tests y despliega `dist/`):

**https://facurogala.github.io/contador-de-dinero/**

- Se puede usar directo en el navegador o instalar como app: en Android/Chrome, menú → **Instalar app** (o "Agregar a pantalla principal"); en iPhone/Safari, **Compartir → Agregar a inicio**.
- Funciona offline después de la primera visita: el service worker (`pwa/sw.js`, que Vite genera como `dist/sw.js` con la lista de assets del build) precachea todo el shell.
- Los datos siguen guardándose en `localStorage` del navegador, separados de los de la app Android/iOS instalada.
- El `base: './'` de Vite hace que los assets carguen tanto en el subdirectorio de GitHub Pages como dentro de Capacitor.

## Android

Requisitos: JDK 21 y Android SDK (Android Studio).

```bash
npm run cap:sync:android
cd android
.\gradlew.bat assembleDebug
```

El APK de prueba queda en:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

También dejamos una copia lista para instalar en `apk/ContadorDeDinero-debug.apk` (en el celular hay que permitir "instalar apps de origen desconocido").

También podés abrir la carpeta `android/` con Android Studio y ejecutar directo en un celular conectado.

## iOS

Requiere macOS con Xcode (no se puede compilar iOS desde Windows).

```bash
npm run cap:sync:ios
npx cap open ios
```

En Windows, `cap sync ios` puede mostrar un error `EPERM` al crear symlinks; los assets web igual se copian y la generación final se hace en macOS.

## Estructura

```
src/
  lib/budget.ts        cálculo del tope diario prorrateado, semanal y simulador
  lib/storage.ts       persistencia local y categorías por defecto
  components/          pantallas Hoy, Movimientos, Meta/Simulador y hoja de carga
  types/finance.ts     tipos de movimientos y resumen
android/               proyecto nativo Android (Capacitor)
ios/                   proyecto nativo iOS (Capacitor)
assets/                fuentes del ícono y splash
```
