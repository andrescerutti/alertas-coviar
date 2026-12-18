# Relevamiento de Pegasus Mobile (14-12-2026)

Recorrido en la versión iOS (Recursiva SRL, `com.tecmes.pegasus.mobile`) corriendo en Mac. Es el punto de
partida, no el modelo a copiar.

## Pantallas

| Pantalla | Qué tiene |
|---|---|
| Inicio | Selector de estación y valores instantáneos |
| Gráficos | Sensor, período (anteriores a una fecha), fecha, botón «Ver gráfico» |
| Máximos y mínimos | Período, botón «Buscar» |
| Históricos | Sensor, fecha desde y hasta, botón «Buscar» |
| Mapa | Calle o satélite; al tocar una estación muestra sus datos instantáneos |
| Más | Configuración (imagen de fondo, programa para compartir), cerrar sesión, salir |

## Valores instantáneos

Temperatura, humedad, lluvia caída, precipitación acumulada diaria, dirección y velocidad de viento,
dirección y velocidad de ráfaga, presión atmosférica, punto de rocío, bulbo húmedo, sensación térmica y
batería. El API declara además otros sensores por estación (ids en `estaciones.json`; algunas, como San
Juan 02, tienen más): falta cruzar ids con nombres.

## Problemas vistos

- Colonia 3 de Mayo (estación por defecto) muestra datos del 09-11 sin avisar que son viejos.
- Gráficos e Históricos arrancan en la fecha de hoy: con una estación caída responden «No hay datos».
- Cada consulta pide completar un formulario.
- El mapa tarda varios segundos en aparecer.

## No visto

Un gráfico y una tabla con datos (la estación por defecto no tenía).

## Propuesta de UX

1. Inicio por estación: primero el riesgo de peronospora y la antigüedad del dato.
2. Todas las variables agrupadas (aire, agua, viento, equipo), cada una con su tendencia de 24 h.
3. Tocar una variable abre el gráfico: 24 h, 7 días, 30 días o campaña, sin formulario.
4. Mapa de toda la red coloreado por riesgo y por estado del equipo.
5. Compartir por WhatsApp en un toque.
