package pl.puszek.koparka;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import org.lwjgl.glfw.GLFW;

public class KoparkaClient implements ClientModInitializer {
    @Override public void onInitializeClient() {
        Config.get();
        KeyBinding menu = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.puszkoparka.menu", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_RIGHT_SHIFT, "category.puszkoparka"));
        KeyBinding sell = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.puszkoparka.sell", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_F7, "category.puszkoparka"));
        KeyBinding stop = KeyBindingHelper.registerKeyBinding(new KeyBinding("key.puszkoparka.stop", InputUtil.Type.KEYSYM, GLFW.GLFW_KEY_F8, "category.puszkoparka"));
        ClientTickEvents.END_CLIENT_TICK.register(c -> {
            while (menu.wasPressed()) if (c.currentScreen == null) c.setScreen(new KoparkaScreen());
            while (sell.wasPressed()) if (Bot.running()) Bot.sellNow = true;
            while (stop.wasPressed()) Bot.stop(c, "§cAwaryjny stop (F8).");
            Bot.tick(c);
        });
        ClientReceiveMessageEvents.GAME.register((msg, overlay) -> Bot.onMessage(msg.getString()));
        HudRenderCallback.EVENT.register((ctx, tick) -> hud(ctx));
    }

    /** Rozmiar HUD (dla edytora) - liczony tak samo jak przy rysowaniu. */
    private static void hud(DrawContext ctx) {
        Config cfg = Config.get();
        MinecraftClient c = MinecraftClient.getInstance();
        if (!cfg.hud || !(Bot.running() || c.currentScreen instanceof KoparkaScreen) || c.player == null) return;
        if (c.currentScreen instanceof KoparkaScreen ks && ks.hidesHud()) return;
        long secs = Math.max(0, (Bot.nextSellAt - System.currentTimeMillis()) / 1000);
        long up = (System.currentTimeMillis() - Bot.startedAt) / 1000;
        String[] lines = {
            "§6§lPuszKoparka §7- " + Bot.status,
            "§fWykopane: §e" + Bot.mined + " §7(" + Ore.byId(cfg.ore).label() + ")",
            "§fSprzedaze: §e" + Bot.sells + (Bot.earned > 0 ? " §7| §a" + String.format("%.2f", Bot.earned) + " $" : ""),
            "§fNastepna sprzedaz: §e" + (cfg.autoSell ? secs / 60 + ":" + String.format("%02d", secs % 60) : "wylaczona"),
            "§fCzas pracy: §e" + up / 3600 + "h " + (up / 60) % 60 + "m",
        };
        int w = 0; for (String l : lines) w = Math.max(w, c.textRenderer.getWidth(l));
        int x = cfg.hudX, y = cfg.hudY;
        ctx.fill(x - 4, y - 4, x + w + 4, y + lines.length * 11 + 2, (Math.max(0, Math.min(100, cfg.hudAlpha)) * 255 / 100) << 24 | 0x0D0D12);
        for (String l : lines) { ctx.drawTextWithShadow(c.textRenderer, l, x, y, 0xFFFFFF); y += 11; }
    }
}
