# Propuesta: lista de la compra inteligente para My Family

**Documento para revisar antes de desarrollar.** Las opciones y prioridades son propuestas, no funciones ya implementadas ni decisiones definitivas.

## 1. Objetivo

Crear una lista de la compra agradable, rápida y visual que sirva tanto para organizar compras personales como para colaborar en familia. La idea es inspirarse en la sencillez de Bring!, pero adaptarla a My Family e integrarla con sus recetas y el resto de la aplicación.

La prioridad no es acumular funciones: debe ser fácil añadir «leche», verla en la lista y marcarla como comprada, incluso mientras se camina por el supermercado.

## 2. Punto de partida

- My Family ya dispone de miembros, recetas, ajustes, almacenamiento local, sincronización mediante Google Apps Script y Google Sheets, y un sistema de notificaciones push.
- Las recetas guardan actualmente los ingredientes como **texto libre**, uno por línea. Se pueden ofrecer para añadir a la compra, pero interpretar automáticamente cantidades y unidades puede requerir confirmación.
- En la revisión realizada no se ha identificado una sección específica de lista de la compra.
- La página de Bring! solicitó iniciar sesión. La inspiración procede de su información pública; no se ha podido probar su lista privada ni verificar qué funciones están disponibles en todas sus versiones.
- La arquitectura actual permite plantear sincronización, pero no implica por sí sola actualización instantánea, resolución de conflictos ni privacidad individual garantizada.

## 3. Tipos de lista y privacidad

### Opción A: una lista familiar y listas personales

- **Lista familiar:** visible y editable por los miembros autorizados de la familia.
- **Listas personales:** para compras que cada persona quiera organizar por separado.
- Es posible crear listas adicionales: «Supermercado», «Farmacia», «Mascota» o «Vacaciones».

**Recomendación:** esta opción ofrece una entrada sencilla y permite crecer sin obligar a todo el mundo a organizarse igual.

### ¿Qué significa «personal»?

Hay dos posibilidades diferentes y es importante elegir conscientemente:

1. **Personal en este dispositivo:** se guarda solo en ese navegador. Es sencilla y útil sin cuenta, pero no se sincroniza con otros dispositivos y puede perderse al borrar los datos del navegador. No equivale a protección frente a quien use el mismo dispositivo.
2. **Personal privada y sincronizada:** se puede abrir en los dispositivos de la misma persona, pero requiere identidad de usuario y control de acceso real en el servidor. Seleccionar un nombre, ocultar una lista o usar un PIN de interfaz no garantiza privacidad.

Una lista familiar puede compartirse solo de forma segura si el servidor verifica quién accede y a qué familia pertenece. Antes de prometer listas privadas o compartir entre familias, hay que revisar e implementar esa protección. No se debe mostrar una opción de «privada» como segura si solo está oculta en la pantalla.

### Opción B: solo listas compartidas

Más simple de construir y utilizar, pero no cubre compras individuales. Podría servir como primera entrega limitada si se deja claro su alcance.

## 4. Experiencia de uso propuesta

### Pantalla principal

1. **Cabecera:** «La compra», con acceso a crear o cambiar de lista.
2. **Selector visual de listas:** por ejemplo, «Familia», «Mi lista» y listas adicionales, identificadas por nombre y color o icono.
3. **Añadir producto:** campo siempre visible, con botón «Añadir». Escribir y confirmar debe ser suficiente; los detalles son opcionales.
4. **Productos pendientes:** agrupados por categoría o mostrados en el orden elegido.
5. **Comprados:** sección separada y plegable, con opción para desmarcar.
6. **Indicador de conexión:** «Sincronizado», «Sin conexión» o «Cambios pendientes», según el estado real.
7. **Acciones secundarias:** buscar, ordenar, compartir según permisos, ver historial y ajustes de la lista.

Ejemplo orientativo:

```text
LA COMPRA                         + Nueva lista
[ Familia  5 ] [ Mi lista  2 ] [ Farmacia ]

[ Escribe un producto...             ] [ Añadir ]
Sugerencias: Leche · Huevos · Pan

PENDIENTES
Fruta y verdura
○ Tomates                 1 kg       ⋯
○ Plátanos                6 uds      ⋯

Lácteos
○ Leche                   2 litros   ⋯

COMPRADOS (2)                         ▾
✓ Pan                                 Deshacer
```

### Cómo debería sentirse

- Botones amplios y cómodos para móvil, texto legible y buen contraste.
- Pulsar un producto para marcarlo; permitir deshacer sin tener que volver a escribirlo.
- Editar cantidad, unidad, nota o categoría desde el producto, sin abrir formularios largos para la compra habitual.
- Confirmar las acciones que afectan a muchos productos y evitar confirmaciones para acciones fácilmente reversibles.
- Mantener una alternativa accesible al gesto: no depender solo de deslizar, arrastrar, colores o iconos.
- Adaptar la distribución a móvil y ordenador, respetando la apariencia actual de My Family.

## 5. Funciones esenciales

| Función | Comportamiento propuesto |
|---|---|
| Añadir | Escribir un nombre y añadirlo. Cantidad, unidad, categoría y nota opcionales. |
| Comprar y deshacer | Marcar o desmarcar sin borrar el producto inmediatamente. |
| Editar y eliminar | Cambiar nombre o detalles; eliminar con posibilidad de deshacer cuando sea viable. |
| Categorías | Asignar categorías como fruta, lácteos, limpieza u otras. Permitir corregirlas. |
| Listas | Crear, renombrar y seleccionar listas; diferenciar claramente el ámbito de cada una. |
| Buscar | Filtrar productos por nombre, sin perder el contexto de la lista. |
| Reutilizar | Volver a añadir un producto comprado anteriormente. |
| Guardado | Conservar los cambios localmente y, en listas sincronizadas, informar si falta enviarlos. |
| Colaboración | Mostrar los cambios de otros miembros autorizados y actualizar la lista sin recargar manualmente, con una frecuencia realista para la infraestructura elegida. |

Ejemplos de detalle: «2 kg», «sin lactosa», «marca concreta», «para la cena del sábado» o «comprar en farmacia». Las notas no deben ser obligatorias.

## 6. Opciones inteligentes

La inteligencia debe ayudar sin tomar decisiones silenciosas. Cada sugerencia debe poder ignorarse o corregirse.

### 6.1 Sugerencias basadas en hábitos

- **Productos frecuentes:** proponer los artículos que la familia vuelve a comprar.
- **Añadidos recientes:** recuperar fácilmente productos utilizados hace poco.
- **Favoritos fijados:** permitir que cada lista tenga accesos rápidos elegidos por sus usuarios.
- **Sugerencia contextual:** proponer un artículo cuando se detecte que suele comprarse con determinada frecuencia, explicando, por ejemplo, «Sueles comprarlo cada semana».

**Recomendación inicial:** favoritos y recientes. La predicción de frecuencia puede llegar después, cuando exista historial suficiente. No añadir productos automáticamente.

### 6.2 Detección de duplicados

Al añadir un nombre similar a uno pendiente, mostrar: «Ya tienes leche en esta lista». Ofrecer **sumar cantidad**, **mantener ambos** o **cancelar**.

No asumir que dos productos parecidos son iguales: «leche entera» y «leche sin lactosa» pueden ser compras distintas. Solo sumar cantidades con unidades compatibles; si no está claro, pedir confirmación.

### 6.3 Categorías sugeridas

Proponer una categoría a partir del producto o de elecciones anteriores. La persona puede cambiarla; los nombres desconocidos deben seguir pudiendo añadirse sin bloqueo.

### 6.4 Recetas → compra

Desde una receta, ofrecer «Añadir ingredientes a la compra»:

1. Elegir la lista de destino.
2. Mostrar cada línea de ingredientes para seleccionar o descartar.
3. Permitir revisar nombre, cantidad y unidad antes de añadir.
4. Avisar de posibles duplicados y pedir confirmación cuando no se puedan combinar con seguridad.

Más adelante se podría ajustar la receta por número de comensales. Como los ingredientes actuales son texto libre, el cálculo automático solo debe aplicarse cuando se interpreten correctamente cantidades y unidades; en otro caso, conservar el texto y pedir revisión.

### 6.5 Ideas avanzadas, opcionales

- **Voz:** dictar productos si el navegador y los permisos lo permiten; siempre con edición antes de confirmar.
- **Fotografía o escaneo:** capturar una nota o código de barras, sujeto a disponibilidad, permisos y coste del servicio elegido.
- **Despensa:** sugerir reposiciones cuando alguien indique que queda poco. No asumir existencias reales sin que alguien las actualice.
- **Precios y presupuesto:** introducir precios estimados manualmente y mostrar un total aproximado; ofertas externas solo si existe una fuente fiable y autorizada.
- **Planificación de menús:** enviar ingredientes seleccionados de varias recetas a la lista.
- **Asistente con IA:** interpretar frases como «compra cosas para una cena para cuatro» y presentar una propuesta editable. Requeriría decidir proveedor, coste, tratamiento de datos y consentimiento; no es necesario para la primera versión.

## 7. Colaboración familiar

### Opciones para compartir

| Opción | Ventaja | Consideración |
|---|---|---|
| Compartida automáticamente con la familia autorizada | Muy sencilla para el uso diario. | Requiere identificar y autorizar a los participantes. |
| Compartir con miembros concretos | Permite listas para grupos pequeños. | Exige gestionar participantes y permisos. |
| Enlace de invitación | Facilita incorporar a alguien. | Necesita caducidad, revocación y validación segura; un enlace no debe revelar datos por accidente. |

**Recomendación:** empezar con una lista para los miembros autorizados de la familia y estudiar invitaciones o grupos después. Los permisos pueden comenzar con «puede editar»; añadir «solo lectura» si resulta útil.

### Interacciones útiles

- Mostrar quién añadió o marcó un artículo cuando se conozca de forma fiable.
- Opción «Yo voy a comprar» o asignar responsable, sin bloquear a los demás.
- Avisar visualmente si otra persona acaba de marcar o modificar un producto.
- Ofrecer una acción «Compartir por texto» como alternativa, aclarando que envía una copia y no crea una lista sincronizada.

### Cambios simultáneos y sin conexión

- Guardar operaciones pendientes en el dispositivo y reenviarlas al recuperar conexión, sin mostrar que ya están sincronizadas antes de confirmarlo.
- Si dos personas cambian el mismo producto, evitar perder cambios silenciosamente: aplicar una regla conocida cuando no haya ambigüedad y mostrar una revisión cuando sí la haya.
- Evitar que un reintento duplique productos o revierta una acción posterior; identificar las operaciones y conservar el orden necesario.
- Si alguien borra un producto mientras otra persona lo edita, informar del conflicto y ofrecer recuperar o descartar la edición.
- Mostrar errores y permitir reintentar. Antes de cerrar o borrar datos locales con cambios pendientes, advertir cuando sea posible.

## 8. Notificaciones sin saturar

Opciones configurables por persona o dispositivo, según permitan la identidad y los permisos:

- Aviso cuando alguien comparte una lista o solicita acceso.
- Aviso opcional cuando se añaden productos a una lista compartida.
- Resumen agrupado de cambios, en vez de una notificación por cada producto.
- Recordatorio elegido por la persona: «Recuérdame la compra mañana».
- Horario de silencio y posibilidad de desactivar avisos.

**Recomendación:** no activar avisos por cada cambio de forma predeterminada. Se puede aprovechar el sistema de notificaciones existente, pero la selección segura de destinatarios y el agrupamiento deben diseñarse para esta función.

## 9. Alternativas de organización visual

### A. Lista compacta por categorías — recomendada

Filas con nombre, cantidad y casilla, agrupadas por tipo de producto. Cabe más información en pantalla y resulta práctica en el supermercado.

### B. Tarjetas visuales

Productos con iconos o imágenes grandes, fáciles de reconocer y atractivos para toda la familia. Ocupan más espacio y pueden dificultar listas largas.

### C. Vista combinada

Filas compactas para pendientes y una zona visual pequeña para favoritos o sugerencias. **Recomendación para My Family:** probar esta combinación antes de añadir imágenes para todos los productos.

Además, se podría ofrecer orden por categoría, orden manual o alfabético. El orden por pasillos y tiendas diferentes es interesante, pero conviene dejarlo para una fase posterior.

## 10. Cómo podría encajar técnicamente

Esta sección orienta el trabajo futuro; no es una especificación cerrada ni implica modificar ahora la base de datos.

- **Interfaz:** integrar una nueva sección en la aplicación actual y adaptar sus vistas móvil y ordenador.
- **Datos:** separar listas de productos. Cada lista necesitaría identificador estable, nombre, ámbito, propietario o familia, permisos y fechas. Cada producto necesitaría identificador, lista, nombre, cantidad y unidad opcionales, categoría, estado y fechas; autoría y responsables cuando puedan verificarse.
- **Persistencia:** guardar datos y operaciones pendientes localmente; sincronizar las listas compartidas con el servidor cuando haya conexión y autorización.
- **Backend actual:** valorar ampliar Apps Script y Sheets siguiendo sus convenciones de identificadores y borrado lógico. Medir latencia, cuotas y comportamiento con varios dispositivos antes de prometer actualizaciones en tiempo real.
- **Sincronización:** comparar consulta periódica u otro mecanismo compatible con el backend. Mostrar el estado real y definir conflictos, reintentos y borrados antes de construirla.
- **Seguridad:** comprobar identidad y permisos en el servidor para cada lectura y escritura. Un identificador familiar fijo, un nombre visible o un PIN solo de interfaz no son un mecanismo suficiente de autorización.
- **Datos personales:** guardar solo lo necesario, definir quién ve el historial y permitir borrar información. No enviar listas a servicios externos para funciones inteligentes sin informar y obtener la autorización correspondiente.
- **Notificaciones:** reutilizar la infraestructura existente cuando sea adecuado, ampliando destinatarios y preferencias según el diseño aprobado.

## 11. Fases propuestas

### Fase 1: compra útil y sencilla

- Pantalla de compra adaptada a móvil y ordenador.
- Lista familiar para participantes autorizados y opción personal con el alcance de privacidad que se decida.
- Añadir, editar, marcar, desmarcar y eliminar productos; cantidades y notas opcionales.
- Categorías sencillas, favoritos o productos recientes.
- Persistencia, indicadores de conexión, errores visibles y sincronización compartida fiable.
- Accesibilidad básica y pruebas de uso con dos dispositivos.

**Condición:** si todavía no existe autorización real, no presentar una lista sincronizada como privada ni como compartida de forma segura. Se puede entregar primero una lista local por dispositivo, dejando claramente indicada esa limitación.

### Fase 2: más colaboración e integración

- Añadir ingredientes desde recetas con revisión previa.
- Mejorar sugerencias y detección de duplicados.
- Asignación opcional, actividad y avisos agrupados.
- Historial y reutilización más cómodos.

### Fase 3: opciones avanzadas

- Menús, despensa y presupuesto aproximado.
- Voz, escaneo o IA, previa evaluación de permisos, costes, privacidad y utilidad real.
- Permisos más detallados, invitaciones y listas para grupos concretos si hacen falta.

El orden puede cambiar tras tu revisión. Cada fase debe poder usarse por sí sola.

## 12. Situaciones que habría que comprobar

- Añadir, editar, comprar y deshacer tanto con ratón como con teclado o táctil.
- Abrir la misma lista autorizada en dos dispositivos y comprobar que los cambios llegan sin perder información.
- Añadir o marcar productos sin conexión, cerrar y volver a abrir, y sincronizar al recuperar conexión.
- Editar simultáneamente un producto o editarlo mientras otra persona lo elimina.
- Detectar duplicados sin fusionar artículos diferentes ni sumar unidades incompatibles.
- Pasar ingredientes en texto libre desde una receta sin perder líneas ni cantidades dudosas.
- Verificar que una persona no autorizada no pueda leer ni modificar listas desde la aplicación **ni llamando directamente al servidor**.
- Comprobar que los avisos respetan permisos y preferencias y que un error de sincronización se muestra.
- Revisar legibilidad, foco, nombres accesibles de botones y uso sin gestos especiales.

## 13. Decisiones para revisar antes de empezar

1. **Listas personales:** ¿basta con una lista local por dispositivo o deben ser privadas y sincronizarse entre dispositivos de la misma persona?
2. **Compartición:** ¿toda la familia autorizada ve la lista familiar o se eligen participantes para cada lista?
3. **Primera versión:** ¿preferimos empezar por lo esencial o incluir desde el principio recetas y sugerencias?
4. **Aspecto:** ¿lista compacta, tarjetas visuales o combinación de ambas?
5. **Avisos:** ¿ninguno por defecto o un resumen opcional de cambios?
6. **Funciones avanzadas:** ¿cuáles aportan valor real: voz, despensa, presupuesto, menús o IA?
7. **Privacidad y acceso:** ¿cómo se identificará cada persona para proteger las listas y qué dispositivos podrán utilizarlas?

### Mi recomendación

Comenzar con **una experiencia combinada de lista compacta y favoritos visuales**, compra familiar compartida de forma segura, opción individual con privacidad claramente definida, modo sin conexión y estados de sincronización visibles. Después incorporaría recetas y sugerencias sencillas; dejaría voz, precios automáticos e IA para cuando exista una necesidad concreta y se conozcan sus costes y requisitos.

No se realizará ninguna implementación hasta revisar y acordar estas decisiones.
