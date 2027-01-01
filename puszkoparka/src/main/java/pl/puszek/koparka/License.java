package pl.puszek.koparka;

/** Stan licencji w grze (kody offline, bez serwera). Chroni tez przed cofnieciem zegara systemowego. */
public final class License {
    private static volatile boolean valid;
    private static volatile long exp;
    private static volatile String message = "Brak licencji - wpisz kod w menu.";
    private static long lastCheck;

    public static boolean isValid() { return valid && exp > System.currentTimeMillis(); }
    public static String message() { return message; }

    public static void activate(String code) {
        Config c = Config.get();
        OfflineLicense.Result r = OfflineLicense.verify(code, LicenseSecret.SECRET);
        if (r.ok()) { c.licenseKey = code.trim(); Config.save(); apply(r); } else { valid = false; message = r.msg(); }
    }
    private static void apply(OfflineLicense.Result r) {
        long now = System.currentTimeMillis(); Config c = Config.get();
        if (now < c.lastSeen - 86_400_000L) { valid = false; message = "Zegar systemowy cofniety - licencja zablokowana."; return; }
        if (now > c.lastSeen) { c.lastSeen = now; Config.save(); }
        valid = true; exp = r.exp();
        message = "Licencja aktywna do " + new java.text.SimpleDateFormat("dd.MM.yyyy").format(new java.util.Date(r.exp() - 1));
    }
    /** Co tick - raz na minute sprawdza zapisany kod (wygasniecie, cofniecie zegara). */
    public static void tick() {
        long now = System.currentTimeMillis();
        if (now - lastCheck < 60_000 && lastCheck != 0) return;
        lastCheck = now;
        String k = Config.get().licenseKey;
        if (k == null || k.isBlank()) return;
        OfflineLicense.Result r = OfflineLicense.verify(k, LicenseSecret.SECRET);
        if (r.ok()) apply(r); else { valid = false; message = r.msg(); }
    }
    private License() { }
}
