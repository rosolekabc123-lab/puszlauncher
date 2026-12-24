package pl.puszek.menu;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;

/** Ciemny panel z pomarańczowym akcentem; kliknięcie przełącza moduł. */
public class MenuScreen extends Screen {
    private static final int ORANGE = 0xFFFF8A1F;
    public MenuScreen() { super(Text.literal("PuszMenu")); }

    private static Text label(Modules.Entry e) {
        boolean on = Modules.isOn(e.id());
        return Text.literal((on ? "§aWŁ  §f" : "§cWYŁ §7") + e.name());
    }

    @Override protected void init() {
        int w = 260, x = this.width / 2 - w / 2, y = this.height / 2 - (Modules.ALL.size() * 26) / 2 + 6;
        for (Modules.Entry e : Modules.ALL) {
            addDrawableChild(ButtonWidget.builder(label(e), b -> { Modules.toggle(e.id()); b.setMessage(label(e)); })
                .dimensions(x, y, w, 22).tooltip(net.minecraft.client.gui.tooltip.Tooltip.of(Text.literal(e.desc()))).build());
            y += 26;
        }
    }

    @Override public void render(DrawContext ctx, int mx, int my, float delta) {
        int w = 292, h = Modules.ALL.size() * 26 + 64, x = this.width / 2 - w / 2, y = this.height / 2 - h / 2;
        ctx.fill(x, y, x + w, y + h, 0xF00D0D12);
        ctx.fill(x, y, x + w, y + 3, ORANGE);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§6§lPUSZ§f§lMENU"), this.width / 2, y + 12, 0xFFFFFF);
        super.render(ctx, mx, my, delta);
        ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal("§7Prawy Shift zamyka menu"), this.width / 2, y + h - 14, 0xFFFFFF);
    }

    @Override public boolean keyPressed(int key, int scan, int mods) {
        if (key == org.lwjgl.glfw.GLFW.GLFW_KEY_RIGHT_SHIFT) { close(); return true; }
        return super.keyPressed(key, scan, mods);
    }
    @Override public boolean shouldPause() { return false; }
}
