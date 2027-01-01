package pl.puszek.koparka;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.time.Duration;
import java.util.Base64;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

/**
 * Sprawdzanie licencji na serwerze autora (Cloudflare Worker). Bez zaleznosci od Minecrafta - da sie testowac osobno.
 * Na serwer wysylane sa WYLACZNIE: klucz licencji, skrot SHA-256 identyfikatora komputera i losowy nonce.
 * Odpowiedz jest podpisana kluczem prywatnym (Ed25519); mod sprawdza podpis kluczem publicznym wpisanym ponizej.
 */
public final class LicenseCheck {
    /** ADRES WORKERA - wpisz swoj (koparka-licencja/README.md). */
    public static final String URL = "https://puszkoparka.TWOJA-NAZWA.workers.dev/verify";
    /** KLUCZ PUBLICZNY (base64 DER/SPKI) - wygeneruj przez `node gen-keys.js` i wklej tutaj. */
    public static final String PUBLIC_KEY_B64 = "WKLEJ_KLUCZ_PUBLICZNY";

    public record Result(boolean ok, boolean network, long exp, String msg) { }

    public static boolean configured() { return !URL.contains("TWOJA-NAZWA") && !PUBLIC_KEY_B64.startsWith("WKLEJ"); }

    public static String hwid() {
        try {
            String raw = System.getProperty("user.name") + "|" + System.getProperty("os.name") + "|" + System.getProperty("os.arch") + "|" + System.getenv().getOrDefault("COMPUTERNAME", "") + System.getenv().getOrDefault("PROCESSOR_IDENTIFIER", "");
            return hex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { return "unknown"; }
    }
    private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }

    public static Result verify(String key) {
        if (!configured()) return new Result(false, false, 0, "Licencja nieskonfigurowana (brak adresu serwera lub klucza publicznego w kodzie moda).");
        try {
            byte[] nb = new byte[16]; new SecureRandom().nextBytes(nb);
            String nonce = hex(nb), hw = hwid();
            JsonObject body = new JsonObject();
            body.addProperty("key", key); body.addProperty("hwid", hw); body.addProperty("nonce", nonce);
            HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(URL)).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body.toString())).build(), HttpResponse.BodyHandlers.ofString());
            JsonObject j = JsonParser.parseString(r.body()).getAsJsonObject();
            if (!j.has("ok") || !j.get("ok").getAsBoolean()) return new Result(false, false, 0, j.has("error") ? j.get("error").getAsString() : "Licencja odrzucona.");
            long exp = j.get("exp").getAsLong();
            byte[] sig = Base64.getDecoder().decode(j.get("sig").getAsString());
            if (!verifySig(publicKey(), key, hw, exp, nonce, sig)) return new Result(false, false, 0, "Nieprawidlowy podpis odpowiedzi serwera.");
            if (exp < System.currentTimeMillis()) return new Result(false, false, exp, "Licencja wygasla.");
            return new Result(true, false, exp, "OK");
        } catch (Exception e) {
            return new Result(false, true, 0, "Brak polaczenia z serwerem licencji.");
        }
    }

    static PublicKey publicKey() throws Exception {
        return KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(PUBLIC_KEY_B64)));
    }
    public static boolean verifySig(PublicKey pk, String key, String hwid, long exp, String nonce, byte[] sig) throws Exception {
        Signature s = Signature.getInstance("Ed25519");
        s.initVerify(pk);
        s.update((key + "|" + hwid + "|" + exp + "|" + nonce).getBytes(StandardCharsets.UTF_8));
        return s.verify(sig);
    }
    private LicenseCheck() { }
}
