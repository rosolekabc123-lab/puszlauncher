package pl.puszek.koparka;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.slot.Slot;
import net.minecraft.screen.slot.SlotActionType;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Logika: kopanie zleca Baritone (komendy czatu z #), sprzedaz klika po GUI sklepu: komenda -> kompas -> czerwona welna -> ruda (Shift + PPM).
 * Kazdy krok ma limit czasu; po bledzie bot wraca do kopania.
 */
public final class Bot {
    enum State { IDLE, MINING, WAIT_SHOP, CLICK_COMPASS, CLICK_WOOL, CLICK_ORE, CLOSE_SHOP, CLEANUP, EATING }

    private static final Set<Item> JUNK = Set.of(Items.COBBLESTONE, Items.COBBLED_DEEPSLATE, Items.DIRT, Items.GRAVEL, Items.ANDESITE, Items.DIORITE, Items.GRANITE,
        Items.TUFF, Items.DEEPSLATE, Items.STONE, Items.NETHERRACK, Items.SAND, Items.CALCITE, Items.DRIPSTONE_BLOCK);
    private static final Pattern MONEY = Pattern.compile("(?:\\$\\s*(\\d[\\d\\s.,]*))|(?:(\\d[\\d\\s.,]*)\\s*\\$)");

    public static State state = State.IDLE;
    public static String status = "Zatrzymany";
    public static int mined, sells;
    public static double earned;
    public static long startedAt, nextSellAt;
    public static boolean sellNow;

    private static int wait, timeout, cleanSlot, eatTicks, prevSlot, lastDropCount;
    private static long moneyWindowUntil;

    private static boolean baritone() { return FabricLoader.getInstance().isModLoaded("baritone") || FabricLoader.getInstance().isModLoaded("baritone-unoptimized") || FabricLoader.getInstance().isModLoaded("baritone_unoptimized"); }
    private static void say(MinecraftClient c, String s) { if (c.player != null) c.player.networkHandler.sendChatMessage(s); }
    private static void info(MinecraftClient c, String s) { if (c.player != null) c.player.sendMessage(net.minecraft.text.Text.literal("§6[PuszKoparka] §f" + s), false); }
    private static Ore ore() { return Ore.byId(Config.get().ore); }

    public static boolean running() { return state != State.IDLE; }

    public static void start(MinecraftClient c) {
        if (c.player == null) return;
        if (!License.isValid()) { info(c, "§c" + License.message()); return; }
        if (!baritone()) { info(c, "§cNie widze moda Baritone - wrzuc baritone-api-fabric do folderu mods (patrz README)."); return; }
        mined = 0; sells = 0; earned = 0; startedAt = System.currentTimeMillis(); lastDropCount = count(c.player, ore().drop());
        nextSellAt = startedAt + Config.get().sellMinutes * 60_000L;
        say(c, ore().mineCommand());
        state = State.MINING; status = "Kopie: " + ore().label();
        info(c, "Start. F8 = awaryjny stop, F7 = sprzedaj teraz.");
    }

    public static void stop(MinecraftClient c, String why) {
        if (state == State.IDLE) return;
        if (c.player != null) { say(c, "#cancel"); c.options.useKey.setPressed(false); }
        if (c.currentScreen instanceof HandledScreen<?> && c.player != null) c.player.closeHandledScreen();
        state = State.IDLE; status = "Zatrzymany"; if (c.player != null) info(c, why);
    }

    public static void onMessage(String text) {
        if (System.currentTimeMillis() > moneyWindowUntil) return;
        Matcher m = MONEY.matcher(text);
        if (m.find()) {
            String g = m.group(1) != null ? m.group(1) : m.group(2);
            try { earned += Double.parseDouble(g.replace(" ", "").replace(",", ".").replaceAll("\\.(?=.*\\.)", "")); moneyWindowUntil = 0; } catch (NumberFormatException ignored) { }
        }
    }

    private static int count(ClientPlayerEntity p, Item it) {
        int n = 0;
        for (int i = 0; i < p.getInventory().size(); i++) { ItemStack s = p.getInventory().getStack(i); if (s.isOf(it)) n += s.getCount(); }
        return n;
    }

    /** Wywolywane co tick klienta. */
    public static void tick(MinecraftClient c) {
        License.tick();
        if (state == State.IDLE || c.player == null || c.world == null) return;
        if (!License.isValid()) { stop(c, "§cLicencja nieaktywna - zatrzymano."); return; }
        Config cfg = Config.get();
        if (wait > 0) { wait--; return; }

        switch (state) {
            case MINING -> {
                int now = count(c.player, ore().drop());
                if (now > lastDropCount) mined += now - lastDropCount;
                lastDropCount = now;
                if (cfg.autoEat && c.player.getHungerManager().getFoodLevel() <= cfg.eatBelow && hasFood(c)) { beginEat(c); return; }
                if (sellNow || (cfg.autoSell && System.currentTimeMillis() >= nextSellAt)) {
                    sellNow = false; say(c, "#cancel"); c.player.networkHandler.sendChatCommand(cfg.shopCommand);
                    state = State.WAIT_SHOP; status = "Otwieram sklep"; timeout = 120; wait = 10; moneyWindowUntil = System.currentTimeMillis() + 30_000;
                }
            }
            case EATING -> {
                eatTicks++;
                c.options.useKey.setPressed(true);
                boolean done = eatTicks > 40 && !c.player.isUsingItem();
                if (done || eatTicks > 120 || c.player.getHungerManager().getFoodLevel() >= 20) {
                    c.options.useKey.setPressed(false); c.player.getInventory().selectedSlot = prevSlot;
                    say(c, "#resume"); say(c, ore().mineCommand()); state = State.MINING; status = "Kopie: " + ore().label();
                }
            }
            case WAIT_SHOP -> { if (shopOpen(c)) { state = State.CLICK_COMPASS; timeout = 100; status = "Sklep: kompas"; } else if (--timeout <= 0) abortSell(c, "Sklep sie nie otworzyl (sprawdz komende w configu)."); }
            case CLICK_COMPASS -> step(c, java.util.List.of(Items.COMPASS), 0, SlotActionType.PICKUP, State.CLICK_WOOL, "Sklep: czerwona welna");
            case CLICK_WOOL -> step(c, java.util.List.of(Items.RED_WOOL), 0, SlotActionType.PICKUP, State.CLICK_ORE, "Sklep: " + ore().label());
            case CLICK_ORE -> step(c, ore().shopItems(), 1, SlotActionType.QUICK_MOVE, State.CLOSE_SHOP, "Sprzedaje");
            case CLOSE_SHOP -> { c.player.closeHandledScreen(); state = State.CLEANUP; cleanSlot = 9; wait = 6; status = "Porzadkuje"; }
            case CLEANUP -> {
                if (cfg.cleanJunk && cleanSlot <= 35) {
                    ScreenHandler h = c.player.playerScreenHandler;
                    for (; cleanSlot <= 35; cleanSlot++) {
                        if (JUNK.contains(h.getSlot(cleanSlot).getStack().getItem())) { c.interactionManager.clickSlot(h.syncId, cleanSlot, 1, SlotActionType.THROW, c.player); cleanSlot++; wait = 2; return; }
                    }
                }
                sells++; lastDropCount = count(c.player, ore().drop());
                nextSellAt = System.currentTimeMillis() + cfg.sellMinutes * 60_000L;
                say(c, ore().mineCommand()); state = State.MINING; status = "Kopie: " + ore().label();
            }
            default -> { }
        }
    }

    private static boolean shopOpen(MinecraftClient c) { Screen s = c.currentScreen; return s instanceof HandledScreen<?> hs && !(s instanceof net.minecraft.client.gui.screen.ingame.InventoryScreen) && hs.getScreenHandler().slots.size() > 36; }

    private static void step(MinecraftClient c, java.util.List<Item> targets, int button, SlotActionType type, State next, String nextStatus) {
        if (!shopOpen(c)) { if (--timeout <= 0) abortSell(c, "Okno sklepu zniknelo."); return; }
        ScreenHandler h = ((HandledScreen<?>) c.currentScreen).getScreenHandler();
        int containerSize = h.slots.size() - 36;
        for (int i = 0; i < containerSize; i++) {
            Slot s = h.slots.get(i);
            if (!s.getStack().isEmpty() && targets.contains(s.getStack().getItem())) {
                c.interactionManager.clickSlot(h.syncId, i, button, type, c.player);
                state = next; status = nextStatus; timeout = 100; wait = 10; return;
            }
        }
        if (--timeout <= 0) abortSell(c, "Nie znalazlem przedmiotu w sklepie (" + targets.get(0).getName().getString() + ").");
    }

    private static void abortSell(MinecraftClient c, String why) {
        info(c, "§cSprzedaz przerwana: " + why);
        if (c.currentScreen instanceof HandledScreen<?>) c.player.closeHandledScreen();
        nextSellAt = System.currentTimeMillis() + 60_000; say(c, ore().mineCommand()); state = State.MINING; status = "Kopie: " + ore().label();
    }

    private static boolean hasFood(MinecraftClient c) { return c.player.getInventory().getStack(8).getComponents().contains(net.minecraft.component.DataComponentTypes.FOOD); }
    private static void beginEat(MinecraftClient c) {
        say(c, "#pause"); prevSlot = c.player.getInventory().selectedSlot; c.player.getInventory().selectedSlot = 8;
        eatTicks = 0; state = State.EATING; status = "Jem"; wait = 2;
    }
    private Bot() { }
}
