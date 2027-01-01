package pl.puszek.koparka;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.item.ItemStack;
import net.minecraft.text.Text;
import java.util.ArrayList;
import java.util.List;

/** Menu w stylu panelu: lista zakladek po lewej, kafelki rud, przelaczniki, edytor HUD (przeciaganie myszka). */
public class KoparkaScreen extends Screen {
    private static final int BG = 0xF0101016, SIDE = 0xFF15151C, CARD = 0xFF1E1E2A, CARD_HI = 0xFF2A2A3A, LINE = 0xFF2E2E40,
        ACC = 0xFFFF8A1F, TXT = 0xFFEDEEF6, MUT = 0xFF9A9DB0, GREEN = 0xFF4ADE80, RED = 0xFFF87171;
    private static final String[] PAGES = {"Panel glowny", "Kopanie", "Sprzedaz", "Ekwipunek", "Statystyki", "Edytor HUD", "Ustawienia"};
    private static int page = 1;

    private record Hit(int x, int y, int w, int h, Runnable r) { }
    private final List<Hit> hits = new ArrayList<>();
    private TextFieldWidget codeField;
    private boolean draggingHud;
    private int dragDx, dragDy;

    public KoparkaScreen() { super(Text.literal("PuszKoparka")); }

    /** W edytorze HUD prawdziwy HUD jest ukryty, bo rysujemy go sami (zeby mozna go bylo chwycic). */
    public boolean hidesHud() { return page == 5; }

    @Override protected void init() {
        int W = 380, x0 = (this.width - W) / 2, y0 = (this.height - 240) / 2;
        codeField = new TextFieldWidget(this.textRenderer, x0 + 112, y0 + 70, 170, 18, Text.literal("Kod"));
        codeField.setMaxLength(24); codeField.setText(Config.get().licenseKey == null ? "" : Config.get().licenseKey);
        codeField.setPlaceholder(Text.literal("XXXX-XXXX-XXXX-XXXX"));
        addDrawableChild(codeField);
    }

    // ---------- rysowanie pomocnicze ----------
    private static void rr(DrawContext c, int x, int y, int w, int h, int col) { c.fill(x + 1, y, x + w - 1, y + h, col); c.fill(x, y + 1, x + w, y + h - 1, col); }
    private void txt(DrawContext c, String s, int x, int y, int col) { c.drawTextWithShadow(this.textRenderer, s, x, y, col); }
    private void ctxt(DrawContext c, String s, int cx, int y, int col) { c.drawTextWithShadow(this.textRenderer, s, cx - this.textRenderer.getWidth(s) / 2, y, col); }
    private void btn(DrawContext c, int x, int y, int w, int h, String label, int col, int mx, int my, Runnable r) {
        boolean over = mx >= x && mx < x + w && my >= y && my < y + h;
        rr(c, x, y, w, h, over ? (col | 0xFF000000) : ((col & 0xFFFFFF) | 0xCC000000));
        ctxt(c, label, x + w / 2, y + (h - 8) / 2, 0xFFFFFFFF);
        hits.add(new Hit(x, y, w, h, r));
    }
    private void toggle(DrawContext c, int x, int y, int w, String label, boolean on, Runnable r, int mx, int my) {
        txt(c, label, x, y + 2, TXT);
        int sx = x + w - 24;
        rr(c, sx, y, 24, 12, on ? 0xFF7C5CFF & 0 | ACC : 0xFF3A3A4E);
        c.fill(on ? sx + 13 : sx + 2, y + 2, on ? sx + 22 : sx + 11, y + 10, 0xFFFFFFFF);
        hits.add(new Hit(x, y - 2, w, 16, r));
    }
    private void chips(DrawContext c, int x, int y, int[] vals, int cur, String suffix, java.util.function.IntConsumer set) {
        int cx = x;
        for (int v : vals) {
            String s = v + suffix; int w = this.textRenderer.getWidth(s) + 10;
            rr(c, cx, y, w, 14, v == cur ? ACC : CARD_HI);
            txt(c, s, cx + 5, y + 3, v == cur ? 0xFF1A1000 : TXT);
            final int vv = v; hits.add(new Hit(cx, y, w, 14, () -> set.accept(vv)));
            cx += w + 4;
        }
    }

    @Override public void render(DrawContext ctx, int mx, int my, float delta) {
        hits.clear();
        Config cfg = Config.get();
        int W = 380, H = 240, x0 = (this.width - W) / 2, y0 = (this.height - H) / 2;
        codeField.visible = page == 6; codeField.setX(x0 + 112); codeField.setY(y0 + 72);

        if (page != 5) {
            rr(ctx, x0, y0, W, H, BG); rr(ctx, x0, y0, 96, H, SIDE);
            ctx.fill(x0 + 96, y0 + 8, x0 + 97, y0 + H - 8, LINE);
            txt(ctx, "PuszKoparka", x0 + 10, y0 + 10, ACC); txt(ctx, "Automatyzacja kopania", x0 + 10, y0 + 21, MUT);
            txt(ctx, "NAWIGACJA", x0 + 10, y0 + 40, 0xFF6A6D80);
            for (int i = 0; i < PAGES.length; i++) {
                int ty = y0 + 52 + i * 22; boolean sel = i == page;
                if (sel) { rr(ctx, x0 + 6, ty - 3, 84, 18, CARD_HI); ctx.fill(x0 + 6, ty - 3, x0 + 8, ty + 15, ACC); }
                txt(ctx, PAGES[i], x0 + 14, ty + 2, sel ? TXT : MUT);
                final int ii = i; hits.add(new Hit(x0 + 6, ty - 3, 84, 18, () -> page = ii));
            }
            txt(ctx, Bot.running() ? "§aPracuje" : "§7Gotowy do pracy", x0 + 10, y0 + H - 14, MUT);
            txt(ctx, "WERSJA 1.0 - FABRIC 1.21.4", x0 + W - 6 - this.textRenderer.getWidth("WERSJA 1.0 - FABRIC 1.21.4"), y0 + 8, 0xFF6A6D80);
            txt(ctx, "PRAWY SHIFT: MENU | F7: SPRZEDAJ | F8: STOP", x0 + W - 6 - this.textRenderer.getWidth("PRAWY SHIFT: MENU | F7: SPRZEDAJ | F8: STOP"), y0 + H - 12, 0xFF6A6D80);
            int cx = x0 + 108, cw = W - 120, cy = y0 + 30;
            switch (page) {
                case 0 -> pagePanel(ctx, cx, cy, cw, mx, my);
                case 1 -> pageMining(ctx, cfg, cx, cy, cw, mx, my);
                case 2 -> pageSell(ctx, cfg, cx, cy, cw, mx, my);
                case 3 -> pageInv(ctx, cfg, cx, cy, cw, mx, my);
                case 4 -> pageStats(ctx, cx, cy, cw);
                case 6 -> pageSettings(ctx, cx, cy, cw, mx, my);
                default -> { }
            }
        } else pageHud(ctx, cfg, mx, my);
        if (page == 6) super.render(ctx, mx, my, delta);
    }

    private void startStop(DrawContext c, int x, int y, int w, int mx, int my) {
        if (Bot.running()) btn(c, x, y, w, 20, "STOP", 0xFFB23A3A, mx, my, () -> Bot.stop(client, "Zatrzymano."));
        else btn(c, x, y, w, 20, "ROZPOCZNIJ KOPANIE", 0xFF5B8DEF & 0 | 0xFFE07612, mx, my, () -> { Bot.start(client); if (Bot.running()) close(); });
    }

    private void pageTitle(DrawContext c, String t, String sub, int cx, int cy) { txt(c, t, cx, cy - 20, TXT); txt(c, sub, cx, cy - 9, MUT); }

    private void pagePanel(DrawContext c, int cx, int cy, int cw, int mx, int my) {
        pageTitle(c, "Panel glowny", "Stan bota i szybki start.", cx, cy);
        rr(c, cx, cy + 6, cw, 44, CARD);
        txt(c, "Status: " + Bot.status, cx + 8, cy + 14, TXT);
        txt(c, License.message(), cx + 8, cy + 28, License.isValid() ? GREEN : RED);
        txt(c, "Ruda: " + Ore.byId(Config.get().ore).label(), cx + 8, cy + 40, MUT);
        stat(c, cx, cy + 58, cw / 2 - 3, "Wykopane", String.valueOf(Bot.mined));
        stat(c, cx + cw / 2 + 3, cy + 58, cw / 2 - 3, "Sprzedaze", String.valueOf(Bot.sells));
        startStop(c, cx, cy + 112, cw, mx, my);
    }
    private void stat(DrawContext c, int x, int y, int w, String label, String val) {
        rr(c, x, y, w, 40, CARD); txt(c, label, x + 8, y + 8, MUT); txt(c, val, x + 8, y + 22, ACC);
    }

    private void pageMining(DrawContext c, Config cfg, int cx, int cy, int cw, int mx, int my) {
        pageTitle(c, "Kopanie i wydobycie", "Wybierz surowiec i rozpocznij kopanie.", cx, cy);
        int tw = (cw - 8) / 3, th = 30;
        for (int i = 0; i < Ore.ALL.size(); i++) {
            Ore o = Ore.ALL.get(i); int tx = cx + (i % 3) * (tw + 4), ty = cy + 4 + (i / 3) * (th + 4);
            boolean sel = o.id().equals(cfg.ore);
            rr(c, tx, ty, tw, th, sel ? CARD_HI : CARD);
            if (sel) { c.fill(tx, ty, tx + tw, ty + 1, ACC); c.fill(tx, ty + th - 1, tx + tw, ty + th, ACC); c.fill(tx, ty, tx + 1, ty + th, ACC); c.fill(tx + tw - 1, ty, tx + tw, ty + th, ACC); }
            c.drawItem(new ItemStack(o.drop()), tx + 6, ty + 7);
            txt(c, o.label(), tx + 28, ty + 11, sel ? TXT : MUT);
            hits.add(new Hit(tx, ty, tw, th, () -> { cfg.ore = o.id(); Config.save(); }));
        }
        int ty = cy + 4 + 3 * (th + 4);
        toggle(c, cx, ty + 2, cw, "Automatyczna sprzedaz", cfg.autoSell, () -> { cfg.autoSell = !cfg.autoSell; Config.save(); }, mx, my);
        toggle(c, cx, ty + 20, cw, "Automatyczne jedzenie", cfg.autoEat, () -> { cfg.autoEat = !cfg.autoEat; Config.save(); }, mx, my);
        startStop(c, cx, ty + 40, cw, mx, my);
    }

    private void pageSell(DrawContext c, Config cfg, int cx, int cy, int cw, int mx, int my) {
        pageTitle(c, "Sprzedaz", "Jak czesto bot ma sprzedawac w sklepie.", cx, cy);
        txt(c, "Sprzedawaj co:", cx, cy + 8, MUT);
        chips(c, cx, cy + 20, new int[]{1, 2, 3, 5, 10}, cfg.sellMinutes, " min", v -> { cfg.sellMinutes = v; Config.save(); });
        toggle(c, cx, cy + 46, cw, "Automatyczna sprzedaz", cfg.autoSell, () -> { cfg.autoSell = !cfg.autoSell; Config.save(); }, mx, my);
        rr(c, cx, cy + 68, cw, 30, CARD);
        txt(c, "Komenda sklepu: /" + cfg.shopCommand, cx + 8, cy + 74, TXT);
        txt(c, "Zmiana: config/puszkoparka.json", cx + 8, cy + 86, MUT);
        btn(c, cx, cy + 108, cw, 20, "SPRZEDAJ TERAZ (F7)", 0xFF2F7D57, mx, my, () -> { if (Bot.running()) Bot.sellNow = true; });
    }

    private void pageInv(DrawContext c, Config cfg, int cx, int cy, int cw, int mx, int my) {
        pageTitle(c, "Ekwipunek", "Jedzenie i porzadek w plecaku.", cx, cy);
        toggle(c, cx, cy + 6, cw, "Automatyczne jedzenie", cfg.autoEat, () -> { cfg.autoEat = !cfg.autoEat; Config.save(); }, mx, my);
        txt(c, "Jedz, gdy glod <=", cx, cy + 30, MUT);
        chips(c, cx, cy + 42, new int[]{10, 12, 14, 16, 18}, cfg.eatBelow, "", v -> { cfg.eatBelow = v; Config.save(); });
        txt(c, "Jedzenie trzymaj w 9. slocie paska.", cx, cy + 62, MUT);
        toggle(c, cx, cy + 84, cw, "Wyrzucaj smieci po sprzedazy", cfg.cleanJunk, () -> { cfg.cleanJunk = !cfg.cleanJunk; Config.save(); }, mx, my);
        txt(c, "Tylko bruk, ziemia, kamien itp. Nigdy sprzet.", cx, cy + 102, MUT);
    }

    private void pageStats(DrawContext c, int cx, int cy, int cw) {
        pageTitle(c, "Statystyki", "Biezaca sesja.", cx, cy);
        long up = Bot.running() ? (System.currentTimeMillis() - Bot.startedAt) / 1000 : 0;
        stat(c, cx, cy + 4, cw / 2 - 3, "Wykopane", String.valueOf(Bot.mined));
        stat(c, cx + cw / 2 + 3, cy + 4, cw / 2 - 3, "Sprzedaze", String.valueOf(Bot.sells));
        stat(c, cx, cy + 48, cw / 2 - 3, "Zarobek", Bot.earned > 0 ? String.format("%.2f $", Bot.earned) : "-");
        stat(c, cx + cw / 2 + 3, cy + 48, cw / 2 - 3, "Czas pracy", up / 3600 + "h " + (up / 60) % 60 + "m");
        stat(c, cx, cy + 92, cw, "Wykopane na godzine", up > 60 ? String.valueOf(Bot.mined * 3600L / up) : "-");
    }

    private void pageHud(DrawContext c, Config cfg, int mx, int my) {
        int w = 260, h = 70, x = (this.width - w) / 2, y = this.height - h - 6;
        rr(c, x, y, w, h, BG);
        txt(c, "Edytor HUD", x + 8, y + 6, TXT); txt(c, "Przeciagnij panel HUD myszka w dowolne miejsce.", x + 8, y + 17, MUT);
        toggle(c, x + 8, y + 32, 120, "HUD", cfg.hud, () -> { cfg.hud = !cfg.hud; Config.save(); }, mx, my);
        txt(c, "Krycie:", x + 140, y + 34, MUT);
        chips(c, x + 8, y + 50, new int[]{20, 40, 60, 80, 100}, cfg.hudAlpha, "%", v -> { cfg.hudAlpha = v; Config.save(); });
        btn(c, x + w - 64, y + 48, 56, 16, "WROC", 0xFF3A3A4E, mx, my, () -> page = 1);
        // podglad HUD (ten sam uklad co prawdziwy)
        String[] l = {"PuszKoparka - Kopie", "Wykopane: 132", "Sprzedaze: 3", "Nastepna sprzedaz: 1:24", "Czas pracy: 0h 7m"};
        int pw = 0; for (String s : l) pw = Math.max(pw, this.textRenderer.getWidth(s));
        c.fill(cfg.hudX - 4, cfg.hudY - 4, cfg.hudX + pw + 4, cfg.hudY + l.length * 11 + 2, (cfg.hudAlpha * 255 / 100) << 24 | 0x0D0D12);
        int yy = cfg.hudY; for (String s : l) { txt(c, s, cfg.hudX, yy, TXT); yy += 11; }
        c.fill(cfg.hudX - 4, cfg.hudY - 4, cfg.hudX + pw + 4, cfg.hudY - 3, ACC);
        hudW = pw; hudH = l.length * 11 + 6;
    }
    private int hudW, hudH;

    private void pageSettings(DrawContext c, int cx, int cy, int cw, int mx, int my) {
        pageTitle(c, "Ustawienia", "Licencja i informacje.", cx, cy);
        txt(c, "Kod licencji (16 znakow):", cx, cy + 6, MUT);
        btn(c, cx + 178, cy + 40, 84, 18, "AKTYWUJ", 0xFFE07612, mx, my, () -> License.activate(codeField.getText()));
        txt(c, License.message(), cx, cy + 66, License.isValid() ? GREEN : RED);
        rr(c, cx, cy + 86, cw, 42, CARD);
        txt(c, "Przyciski: prawy Shift - menu, F7 - sprzedaj, F8 - stop.", cx + 8, cy + 94, MUT);
        txt(c, "Uwaga: boty moga byc zabronione regulaminem serwera.", cx + 8, cy + 108, MUT);
    }

    // ---------- mysz i klawisze ----------
    @Override public boolean mouseClicked(double mxd, double myd, int button) {
        int mx = (int) mxd, my = (int) myd;
        if (page == 5 && button == 0 && Config.get().hud && mx >= Config.get().hudX - 4 && mx <= Config.get().hudX + hudW + 4 && my >= Config.get().hudY - 4 && my <= Config.get().hudY + hudH) {
            boolean onBar = false; for (Hit h : hits) if (mx >= h.x && mx < h.x + h.w && my >= h.y && my < h.y + h.h) onBar = true;
            if (!onBar) { draggingHud = true; dragDx = mx - Config.get().hudX; dragDy = my - Config.get().hudY; return true; }
        }
        if (button == 0) for (int i = hits.size() - 1; i >= 0; i--) { Hit h = hits.get(i); if (mx >= h.x && mx < h.x + h.w && my >= h.y && my < h.y + h.h) { h.r.run(); return true; } }
        return super.mouseClicked(mxd, myd, button);
    }
    @Override public boolean mouseDragged(double mxd, double myd, int button, double dx, double dy) {
        if (draggingHud) { Config c = Config.get(); c.hudX = Math.max(4, Math.min(this.width - 40, (int) mxd - dragDx)); c.hudY = Math.max(4, Math.min(this.height - 20, (int) myd - dragDy)); return true; }
        return super.mouseDragged(mxd, myd, button, dx, dy);
    }
    @Override public boolean mouseReleased(double mxd, double myd, int button) {
        if (draggingHud) { draggingHud = false; Config.save(); return true; }
        return super.mouseReleased(mxd, myd, button);
    }
    @Override public boolean keyPressed(int key, int scan, int mods) {
        if (key == org.lwjgl.glfw.GLFW.GLFW_KEY_RIGHT_SHIFT && !(page == 6 && codeField.isFocused())) { close(); return true; }
        return super.keyPressed(key, scan, mods);
    }
    @Override public boolean shouldPause() { return false; }
}
