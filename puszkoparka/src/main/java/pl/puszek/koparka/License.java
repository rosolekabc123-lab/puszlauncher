package pl.puszek.koparka;

import java.util.concurrent.CompletableFuture;

/** Stan licencji w grze. Sprawdzenie idzie w tle; przy braku sieci obowiazuje 6 godzin tolerancji od ostatniego sukcesu. */
public final class License {
    private static final long GRACE_MS = 6L * 3600_000, RECHECK_MS = 30L * 60_000;
    private static volatile boolean valid;
    private static volatile long exp, lastOk, lastTry;
    private static volatile String message = "Brak licencji - wpisz klucz w menu.";
    private static volatile boolean busy;

    public static boolean isValid() {
        long now = System.currentTimeMillis();
        return valid && exp > now && now - lastOk < GRACE_MS;
    }
    public static String message() { return message; }
    public static long expiresAt() { return valid ? exp : 0; }

    public static void activate(String key) {
        Config.get().licenseKey = key.trim(); Config.save();
        check(true);
    }
    /** Wywolywane co tick - odswieza licencje w tle co 30 min. */
    public static void tick() {
        String k = Config.get().licenseKey;
        if (k == null || k.isBlank() || busy) return;
        long now = System.currentTimeMillis();
        if (now - lastTry > RECHECK_MS) check(false);
    }
    private static void check(boolean manual) {
        String key = Config.get().licenseKey;
        if (key == null || key.isBlank()) { valid = false; message = "Wpisz klucz licencji."; return; }
        busy = true; lastTry = System.currentTimeMillis();
        if (manual) message = "Sprawdzam licencje...";
        CompletableFuture.runAsync(() -> {
            LicenseCheck.Result r = LicenseCheck.verify(key);
            if (r.ok()) { valid = true; exp = r.exp(); lastOk = System.currentTimeMillis(); message = "Licencja aktywna do " + new java.text.SimpleDateFormat("dd.MM.yyyy HH:mm").format(new java.util.Date(r.exp())); }
            else if (r.network()) { message = isValid() ? "Brak sieci - licencja dziala jeszcze do 6 h od ostatniego sprawdzenia." : r.msg(); }
            else { valid = false; message = r.msg(); }
            busy = false;
        });
    }
    private License() { }
}
