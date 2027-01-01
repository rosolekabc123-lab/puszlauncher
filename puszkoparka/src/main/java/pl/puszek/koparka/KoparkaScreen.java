package pl.puszek.koparka;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.text.Text;

/** Menu po polsku (prawy Shift). */
public class KoparkaScreen extends Screen {
    private TextFieldWidget keyField;
    private ButtonWidget startBtn, oreBtn, intervalBtn, sellBtn, eatBtn, junkBtn, hudBtn, hudPosBtn;

    public KoparkaScreen() { super(Text.literal("PuszKoparka")); }

    private static String onoff(boolean b) { return b ? "§aWLACZONE" : "§cWYLACZONE"; }

    private void refresh() {
        Config c = Config.get();
        startBtn.setMessage(Text.literal(Bot.running() ? "§cSTOP" : "§aSTART"));
        oreBtn.setMessage(Text.literal("Ruda: §e" + Ore.byId(c.ore).label()));
        intervalBtn.setMessage(Text.literal("Sprzedaz co: §e" + c.sellMinutes + " min"));
        sellBtn.setMessage(Text.literal("Auto-sprzedaz: " + onoff(c.autoSell)));
        eatBtn.setMessage(Text.literal("Auto-jedzenie: " + onoff(c.autoEat)));
        junkBtn.setMessage(Text.literal("Wyrzucaj smieci: " + onoff(c.cleanJunk)));
        hudBtn.setMessage(Text.literal("HUD: " + onoff(c.hud)));
        hudPosBtn.setMessage(Text.literal("Pozycja HUD: §e" + (c.hudRight ? "prawo" : "lewo")));
    }

    private ButtonWidget btn(int x, int y, int w, Runnable r) {
        return addDrawableChild(ButtonWidget.builder(Text.empty(), b -> { r.run(); refresh(); }).dimensions(x, y, w, 20).build());
    }

    @Override protected void init() {
        Config c = Config.get();
        int w = 240, x = this.width / 2 - w / 2, y = this.height / 2 - 120;
        keyField = new TextFieldWidget(this.textRenderer, x, y + 26, w - 84, 20, Text.literal("Klucz"));
        keyField.setMaxLength(48); keyField.setText(c.licenseKey == null ? "" : c.licenseKey); keyField.setPlaceholder(Text.literal("Kod licencji XXXX-XXXX-XXXX-XXXX"));
        addDrawableChild(keyField);
        addDrawableChild(ButtonWidget.builder(Text.literal("AKTYWUJ"), b -> License.activate(keyField.getText())).dimensions(x + w - 80, y + 26, 80, 20).build());
        startBtn = btn(x, y + 56, w, () -> { if (Bot.running()) Bot.stop(client, "Zatrzymano."); else { Bot.start(client); if (Bot.running()) close(); } });
        oreBtn = btn(x, y + 80, w, () -> { c.ore = Ore.next(Ore.byId(c.ore)).id(); Config.save(); });
        intervalBtn = btn(x, y + 104, w, () -> { int[] v = {1, 2, 3, 5, 10}; int i = 0; while (i < v.length && v[i] != c.sellMinutes) i++; c.sellMinutes = v[(i + 1) % v.length]; Config.save(); });
        sellBtn = btn(x, y + 128, w, () -> { c.autoSell = !c.autoSell; Config.save(); });
        eatBtn = btn(x, y + 152, w, () -> { c.autoEat = !c.autoEat; Config.save(); });
        junkBtn = btn(x, y + 176, w, () -> { c.cleanJunk = !c.cleanJunk; Config.save(); });
        hudBtn = btn(x, y + 200, w / 2 - 2, () -> { c.hud = !c.hud; Config.save(); });
        hudPosBtn = btn(x + w / 2 + 2, y + 200, w / 2 - 2, () -> { c.hudRight = !c.hudRight; Config.save(); });
        refresh();
    }

    @Override public void render(DrawContext ctx, int mx, int my, float delta) {
        int w = 268, h = 262, x = this.width / 2 - w / 2, y = this.height / 2 - 132;
        ctx.fill(x, y, x + w, y + h, 0xF00D0D12);
        ctx.fill(x, y, x + w, y + 3, 0xFFFF8A1F);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§6§lPUSZ§f§lKOPARKA"), this.width / 2, y + 8, 0xFFFFFF);
        super.render(ctx, mx, my, delta);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§7" + License.message()), this.width / 2, y + h - 22, 0xFFFFFF);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§8Prawy Shift zamyka | F7 sprzedaj | F8 stop"), this.width / 2, y + h - 11, 0xFFFFFF);
    }

    @Override public boolean keyPressed(int key, int scan, int mods) {
        if (key == org.lwjgl.glfw.GLFW.GLFW_KEY_RIGHT_SHIFT && !keyField.isFocused()) { close(); return true; }
        return super.keyPressed(key, scan, mods);
    }
    @Override public boolean shouldPause() { return false; }
}
