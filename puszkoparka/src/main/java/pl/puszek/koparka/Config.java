package pl.puszek.koparka;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.Files;
import java.nio.file.Path;

/** Ustawienia zapisywane w config/puszkoparka.json. */
public class Config {
    public String ore = "copper";
    public int sellMinutes = 2;
    public boolean autoSell = true;
    public boolean autoEat = true;
    public int eatBelow = 14;          // je, gdy poziom glodu (0-20) <= tej wartosci
    public boolean cleanJunk = false;  // wyrzuca TYLKO smieci z listy (bruk, ziemia...), nigdy sprzetu
    public boolean hud = true;
    public int hudX = 6, hudY = 6, hudAlpha = 60; // polozenie i przezroczystosc HUD (edytor HUD w menu)
    public String shopCommand = "sklepzakase";
    public String licenseKey = "";
    public long lastSeen = 0;          // ochrona przed cofnieciem zegara

    private static Config inst;
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static Path file() { return FabricLoader.getInstance().getConfigDir().resolve("puszkoparka.json"); }

    public static Config get() {
        if (inst == null) {
            try { inst = GSON.fromJson(Files.readString(file()), Config.class); } catch (Exception e) { /* brak pliku */ }
            if (inst == null) inst = new Config();
        }
        return inst;
    }
    public static void save() { try { Files.writeString(file(), GSON.toJson(get())); } catch (Exception ignored) { } }
}
