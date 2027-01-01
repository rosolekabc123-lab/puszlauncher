package pl.puszek.koparka;

import net.minecraft.item.Item;
import net.minecraft.item.Items;
import java.util.List;

/** Ruda do kopania: nazwy blokow dla Baritone oraz przedmioty, ktore rozpoznajemy w sklepie i w plecaku. */
public record Ore(String id, String label, List<String> blocks, Item drop, List<Item> shopItems) {
    public static final List<Ore> ALL = List.of(
        new Ore("copper", "Miedz", List.of("copper_ore", "deepslate_copper_ore"), Items.RAW_COPPER, List.of(Items.RAW_COPPER, Items.COPPER_INGOT, Items.COPPER_ORE)),
        new Ore("iron", "Zelazo", List.of("iron_ore", "deepslate_iron_ore"), Items.RAW_IRON, List.of(Items.RAW_IRON, Items.IRON_INGOT, Items.IRON_ORE)),
        new Ore("gold", "Zloto", List.of("gold_ore", "deepslate_gold_ore"), Items.RAW_GOLD, List.of(Items.RAW_GOLD, Items.GOLD_INGOT, Items.GOLD_ORE)),
        new Ore("coal", "Wegiel", List.of("coal_ore", "deepslate_coal_ore"), Items.COAL, List.of(Items.COAL, Items.COAL_ORE)),
        new Ore("redstone", "Redstone", List.of("redstone_ore", "deepslate_redstone_ore"), Items.REDSTONE, List.of(Items.REDSTONE, Items.REDSTONE_ORE)),
        new Ore("lapis", "Lapis", List.of("lapis_ore", "deepslate_lapis_ore"), Items.LAPIS_LAZULI, List.of(Items.LAPIS_LAZULI, Items.LAPIS_ORE)),
        new Ore("diamond", "Diament", List.of("diamond_ore", "deepslate_diamond_ore"), Items.DIAMOND, List.of(Items.DIAMOND, Items.DIAMOND_ORE)),
        new Ore("emerald", "Szmaragd", List.of("emerald_ore", "deepslate_emerald_ore"), Items.EMERALD, List.of(Items.EMERALD, Items.EMERALD_ORE)),
        new Ore("quartz", "Kwarc", List.of("nether_quartz_ore"), Items.QUARTZ, List.of(Items.QUARTZ, Items.NETHER_QUARTZ_ORE))
    );
    public static Ore byId(String id) { for (Ore o : ALL) if (o.id.equals(id)) return o; return ALL.get(0); }
    public static Ore next(Ore o) { return ALL.get((ALL.indexOf(o) + 1) % ALL.size()); }
    public String mineCommand() { return "#mine " + String.join(" ", blocks); }
}
