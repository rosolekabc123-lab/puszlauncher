// Gotowe zestawy dodatków. Każdy wpis: slug projektu na Modrinth (a gdy go nie ma - fraza do wyszukania).
module.exports = {
  fps: [
    { slug: 'sodium', name: 'Sodium', desc: 'Szybszy silnik renderowania' },
    { slug: 'lithium', name: 'Lithium', desc: 'Optymalizacja logiki gry' },
    { slug: 'ferrite-core', name: 'FerriteCore', desc: 'Mniejsze zużycie pamięci' },
    { slug: 'entityculling', name: 'Entity Culling', desc: 'Nie rysuje ukrytych obiektów' },
    { slug: 'immediatelyfast', name: 'ImmediatelyFast', desc: 'Szybsze rysowanie interfejsu' },
    { slug: 'modernfix', name: 'ModernFix', desc: 'Szybszy start i mniej zacięć' },
    { slug: 'dynamic-fps', name: 'Dynamic FPS', desc: 'Mniej FPS, gdy gra jest w tle' },
  ],
  lunar: [
    { slug: 'zoomify', name: 'Zoomify', desc: 'Przybliżanie (zoom) jak w Lunarze' },
    { slug: 'freelook', name: 'Freelook', desc: 'Swobodny obrót kamery', query: 'freelook' },
    { slug: 'appleskin', name: 'AppleSkin', desc: 'Pokazuje nasycenie głodu' },
    { slug: 'modmenu', name: 'Mod Menu', desc: 'Menu zainstalowanych modów' },
    { slug: 'betterf3', name: 'BetterF3', desc: 'Czytelniejszy ekran F3' },
    { slug: 'iris', name: 'Iris Shaders', desc: 'Obsługa shaderów (wymaga Sodium)' },
    { slug: 'replaymod', name: 'Replay Mod', desc: 'Nagrywanie i odtwarzanie rozgrywki', query: 'Replay Mod' },
  ],
};
