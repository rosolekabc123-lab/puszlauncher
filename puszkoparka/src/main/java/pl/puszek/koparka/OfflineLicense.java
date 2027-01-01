package pl.puszek.koparka;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;

/**
 * Kod licencji offline: 16 znakow (base32) = 10 bajtow:
 *   2 bajty: dzien wygasniecia (dni od 2026-01-01, wazny do konca tego dnia UTC),
 *   2 bajty: losowy numer, 6 bajtow: skrocony HMAC-SHA256 (sekret + pierwsze 4 bajty).
 * Bez serwera. Uwaga: kod nie jest przypisany do komputera i nie da sie go cofnac - patrz README.
 */
public final class OfflineLicense {
    public record Result(boolean ok, long exp, String msg) { }
    private static final String ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final long EPOCH_DAY = LocalDate.of(2026, 1, 1).toEpochDay();

    public static boolean configured(String secret) { return secret != null && !secret.startsWith("WKLEJ") && secret.length() >= 16; }

    public static Result verify(String code, String secret) {
        if (!configured(secret)) return new Result(false, 0, "Licencja nieskonfigurowana w tej wersji moda (brak sekretu przy budowaniu).");
        String c = code == null ? "" : code.replaceAll("[\\s-]", "").toUpperCase();
        if (c.length() != 16) return new Result(false, 0, "Kod musi miec 16 znakow (XXXX-XXXX-XXXX-XXXX).");
        byte[] b = new byte[10]; int bits = 0, acc = 0, n = 0;
        for (char ch : c.toCharArray()) {
            int v = ALPHA.indexOf(ch);
            if (v < 0) return new Result(false, 0, "Kod zawiera niedozwolony znak: " + ch);
            acc = (acc << 5) | v; bits += 5;
            if (bits >= 8) { bits -= 8; b[n++] = (byte) ((acc >> bits) & 0xFF); }
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] full = mac.doFinal(new byte[]{b[0], b[1], b[2], b[3]});
            byte[] expect = java.util.Arrays.copyOf(full, 6), got = java.util.Arrays.copyOfRange(b, 4, 10);
            if (!MessageDigest.isEqual(expect, got)) return new Result(false, 0, "Nieprawidlowy kod licencji.");
        } catch (Exception e) { return new Result(false, 0, "Blad sprawdzania kodu."); }
        long day = ((b[0] & 0xFF) << 8) | (b[1] & 0xFF);
        long exp = (EPOCH_DAY + day + 1) * 86_400_000L;
        if (exp <= System.currentTimeMillis()) return new Result(false, exp, "Ten kod wygasl.");
        return new Result(true, exp, "OK");
    }
    private OfflineLicense() { }
}
