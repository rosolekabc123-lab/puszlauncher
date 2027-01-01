# Serwer licencji PuszKoparka (Cloudflare Worker, darmowy plan wystarcza)

## Jednorazowa konfiguracja
1. Na swoim komputerze (Node.js): `node gen-keys.js` – wypisze KLUCZ PUBLICZNY i KLUCZ PRYWATNY.
2. Konto na https://dash.cloudflare.com → **Workers & Pages → Create → Worker**, nazwa np. `puszkoparka`. Wklej całą zawartość `worker.js` i zapisz (Deploy).
3. **Storage & Databases → KV → Create namespace** (np. `puszkoparka-keys`). W Workerze: **Settings → Bindings → Add → KV namespace**, nazwa zmiennej **KEYS**.
4. **Settings → Variables and Secrets → Add** (typ Secret): `PRIVATE_KEY` = klucz prywatny z kroku 1, `ADMIN_TOKEN` = własne długie hasło admina.
5. W repo otwórz `puszkoparka/src/main/java/pl/puszek/koparka/LicenseCheck.java` i wpisz: `URL` = adres Twojego Workera + `/verify`, `PUBLIC_KEY_B64` = klucz publiczny z kroku 1. Zapisz (commit) – GitHub zbuduje moda z Twoimi danymi.

Klucza prywatnego nigdy nie wpisuj do kodu ani do repozytorium.

## Codzienna obsługa (PowerShell / terminal)
Generowanie 5 kluczy na 30 dni:
`curl -X POST https://TWOJ-WORKER.workers.dev/admin/create -H "Authorization: Bearer TWOJ_ADMIN_TOKEN" -d "{\"days\":30,\"count\":5,\"note\":\"klient\"}"`

Pozostałe akcje (wszystkie `POST`, body `{"key":"PK-XXXX-XXXX-XXXX"}`): `/admin/revoke` (blokada), `/admin/unrevoke`, `/admin/reset` (przeniesienie na inny komputer), `/admin/extend` (+ `"days":30` – odnowienie). Lista: `GET /admin/list`.

## Jak to działa
- Licencja startuje przy pierwszej aktywacji i trwa tyle dni, ile podano przy tworzeniu (domyślnie 30). Klucz wiąże się z jednym komputerem.
- Mod wysyła na serwer tylko: klucz, skrót SHA-256 identyfikatora komputera i losowy nonce. Serwer odsyła datę ważności podpisaną (Ed25519); mod weryfikuje podpis kluczem publicznym.
- Przy braku internetu mod działa jeszcze do 6 h od ostatniego udanego sprawdzenia; sprawdza się też co 30 min.
- Uczciwie: zabezpieczenie po stronie klienta zawsze da się obejść przez edycję pliku moda. Ten system wystarcza przeciwko zwykłemu dzieleniu się kluczami i fałszywym serwerom licencji, ale nie zatrzyma zdeterminowanej osoby.

## Panel do generowania kluczy (Cloudflare Pages, pages.dev)
1. **Workers & Pages → Create → Pages → Upload assets** (albo połącz repo z katalogiem `koparka-licencja/panel`). Wgraj zawartość folderu `panel/` (pliki `index.html` i `_headers`). Dostaniesz adres `https://twoja-nazwa.pages.dev`.
2. W Workerze dodaj zmienną **ALLOWED_ORIGIN** = dokładny adres panelu, np. `https://twoja-nazwa.pages.dev` (bez ukośnika na końcu). Bez tego przeglądarka zablokuje zapytania.
3. Otwórz panel, wpisz adres Workera i ADMIN_TOKEN → POŁĄCZ. Możesz generować klucze, blokować je, przedłużać i przenosić na inny komputer.
Panel nie zawiera żadnych sekretów - hasło wpisujesz ręcznie i nie jest zapisywane. Adres panelu warto zachować dla siebie (strona ma noindex).
