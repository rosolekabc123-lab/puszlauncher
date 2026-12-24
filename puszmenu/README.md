# PuszMenu (Fabric 1.21.4) - menu modułów pod prawym Shiftem
Budowanie (JDK 21): `gradle wrapper` (raz) -> `gradlew build` -> gotowy plik w `build/libs/puszmenu-1.0.0.jar`.
Wersje Fabric (loom / yarn / loader / fabric-api) sprawdź na https://fabricmc.net/develop i w razie błędu popraw `gradle.properties`.
Stan modułów: `config/puszmenu.json`. Inne mody czytają go przez `pl.puszek.menu.Modules.isOn("id")`.
