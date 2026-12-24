package pl.puszek.menu;

import com.google.gson.*;
import net.fabricmc.loader.api.FabricLoader;
import java.nio.file.*;
import java.util.*;

/** Lista modułów + zapis stanu do config/puszmenu.json. Inne mody czytają: Modules.isOn("id"). */
public final class Modules {
    public record Entry(String id, String name, String desc) {}
    public static final List<Entry> ALL = List.of(
        new Entry("kopiarka_hud", "Kopiarka: HUD i licznik", "Pokazuje licznik skopiowanych itemów"),
        new Entry("kopiarka_effects", "Kopiarka: efekty maszyny", "Podświetlenie i pasek postępu maszyny"),
        new Entry("autorynek_hud", "Autorynek: HUD", "Statystyki sprzedaży na ekranie"),
        new Entry("auto_reconnect", "Auto-reconnect", "Ponowne łączenie po rozłączeniu"),
        new Entry("anti_afk", "Anti-AFK", "Ruch zapobiegający wyrzuceniu za AFK"));
    private static final Map<String, Boolean> STATE = new LinkedHashMap<>();
    private static final Path FILE = FabricLoader.getInstance().getConfigDir().resolve("puszmenu.json");

    public static void load() {
        for (Entry e : ALL) STATE.put(e.id(), true);
        try {
            if (Files.exists(FILE)) {
                JsonObject o = JsonParser.parseString(Files.readString(FILE)).getAsJsonObject();
                for (Entry e : ALL) if (o.has(e.id())) STATE.put(e.id(), o.get(e.id()).getAsBoolean());
            }
        } catch (Exception ignored) { }
    }
    public static boolean isOn(String id) { return STATE.getOrDefault(id, true); }
    public static void toggle(String id) { STATE.put(id, !isOn(id)); save(); }
    private static void save() {
        try {
            JsonObject o = new JsonObject();
            STATE.forEach(o::addProperty);
            Files.writeString(FILE, new GsonBuilder().setPrettyPrinting().create().toJson(o));
        } catch (Exception ignored) { }
    }
}
