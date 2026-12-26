/**
 * @name WinterSnowdrift
 * @description Новогодний снег, гирлянды, морозная обводка интерфейса и интерактивный сугроб со снеговиком.
 * @version 2.3.5
 * @author kolya
 */

const ZONE_H = 148;
const ROLLER_BASE_R = 9;
const ROLLER_MAX_R = 26;
const MAX_RESTING_BALLS = 5;
const BALL_MIN_GAP = 4;
const MAX_SNOWMAN_BALLS = 9;

const GARLAND_CANVAS_H = 320;
const GARLAND_SEGS_PER_SWAG = 5;
const GARLAND_REPAIR_DURATION = 0.75;

const DENSITY_COUNTS = [45, 110, 210];
const SPEED_MULTIPLIERS = [0.6, 1.0, 1.55];
const WIND_STRENGTHS = [0, 18, 48];
const SIZE_MULTIPLIERS = [0.55, 0.8, 1.0, 1.35, 1.75];
const OPACITY_MULTIPLIERS = [0.35, 0.55, 0.8, 1.0, 1.25];

const COLOR_PRESETS = {
    auto: null,
    white: [255, 255, 255],
    ice: [188, 226, 255],
    warm: [255, 241, 204]
};

const TOP_GARLAND_PALETTES = {
    assorted: [[255, 208, 88], [255, 86, 98], [82, 232, 152], [110, 204, 255], [247, 140, 255]],
    gold: [[255, 214, 102], [255, 236, 168], [255, 184, 78], [255, 227, 153]],
    neon: [[128, 214, 255], [235, 248, 255], [98, 238, 224], [168, 228, 255]],
    ice: [[207, 234, 255], [255, 255, 255], [159, 216, 255], [228, 245, 255]],
    red_green: [[255, 59, 78], [56, 232, 122], [255, 208, 88], [255, 85, 102]]
};

const DEFAULT_SETTINGS = {
    snowEnabled: true,
    driftEnabled: true,
    driftPosition: "auto",
    festivePanels: true,
    festiveButtons: true,
    festiveAvatars: true,
    festiveStyle: "snow_garland",
    garlandPalette: "assorted",
    activeGlow: true,
    snowDensity: 1,
    snowSpeed: 1,
    snowWind: 1,
    snowStyle: "mixed",
    snowSize: 2,
    snowOpacity: 3,
    snowColor: "auto",
    driftHeight: 1.0,
    regrowSpeed: 1.0,
    cursorRadius: 24,

    topGarlandEnabled: true,
    topGarlandInteractive: true,
    topGarlandPalette: "assorted",
    topGarlandSwags: 5,
    topGarlandSag: 1.0,
    topGarlandBreakForce: 1.4
};

const OVERLAY_SELECTOR = '[class*="popout_"], [class*="menu_"], [class*="modal_"], [role="dialog"], [class*="standardSidebarView_"]';

module.exports = class WinterSnowdrift {
    constructor(meta) {
        this.meta = meta || { name: "WinterSnowdrift" };
        this.settings = { ...DEFAULT_SETTINGS };
        this.running = false;
        this._raf = null;
        this._boundFrame = null;
        this._listeners = [];
        this._decorObserver = null;
        this._decorTimer = null;
        this._applyingDecor = false;
        this.snowCanvas = null;
        this.snowCtx = null;
        this.driftRoot = null;
        this.driftCanvas = null;
        this.driftCtx = null;
        this.sprites = {};
        this.flakes = [];
        this.spray = [];
        this.erosion = null;
        this.heights = null;
        this.sparkles = [];
        this.anchorEl = null;
        this.visible = false;
        this.width = 0;
        this.driftLeft = 0;
        this.driftTop = 0;
        this.snowWidth = 0;
        this.snowHeight = 0;
        this.time = 0;
        this.accumulation = 0.72;
        this.snowmanStage = 0;
        this.snowmanBaseX = null;
        this.snowmanScale = 1;
        this.snowBalls = [];
        this.popT = 1;
        this.melting = false;
        this.meltT = 0;
        this.meltEmit = 0;
        this.puddleT = 0;
        this.hovering = false;
        this.wasHovering = false;
        this.dragging = false;
        this.rolling = false;
        this.pressStart = null;
        this.pressMoved = false;
        this.roller = null;
        this.lastHoverLocal = { x: 0, y: 0 };
        this._suppressClickUntil = 0;
        this._suppressContextUntil = 0;
        this._lastAnchorScan = 0;
        this._lastTime = 0;

        this.garlandCanvas = null;
        this.garlandCtx = null;
        this.garlandWidth = 0;
        this.garlandNodes = [];
        this.garlandBulbs = [];
        this.garlandRest = [];
        this.garlandSegLen = 0;
        this.garlandBroken = false;
        this.garlandBreakLink = -1;
        this.garlandBreakPoint = { x: 0, y: 0 };
        this.garlandRespawnT = 0;
        this.garlandLightWaveT = 0;
        this.garlandBoost = 0;
        this.garlandFizzleT = 0;
        this.garlandGrabbing = false;
        this.garlandGrabbed = -1;
        this.garlandGrabOffset = { x: 0, y: 0 };
        this.garlandTarget = null;
        this.garlandSparks = [];
        this.garlandRepairing = false;
        this.garlandRepairT = 0;
        this.garlandRepairFrom = null;
        this.garlandPower = 1;
    }

    _loadSettings() {
        try {
            if (typeof BdApi !== "undefined" && BdApi.Data) {
                const saved = BdApi.Data.load(this.meta.name, "settings");
                this.settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
            }
        } catch {
            this.settings = { ...DEFAULT_SETTINGS };
        }
    }

    _saveSettings() {
        try {
            if (typeof BdApi !== "undefined" && BdApi.Data) {
                BdApi.Data.save(this.meta.name, "settings", this.settings);
            }
        } catch {}
    }

    getSettingsPanel() {
        const config = [
            {
                type: "category", id: "general", name: "Основные настройки", collapsible: true, shown: true,
                settings: [
                    { type: "switch", id: "snowEnabled", name: "Включить снег", note: "Отображает падающий снег поверх интерфейса", value: this.settings.snowEnabled },
                    { type: "switch", id: "driftEnabled", name: "Скопление снега (сугроб)", note: "Интерактивный сугроб на панели профиля с лепкой снеговика", value: this.settings.driftEnabled },
                    {
                        type: "dropdown", id: "driftPosition", name: "Расположение сугроба", value: this.settings.driftPosition,
                        options: [
                            { label: "Авто (по панели профиля)", value: "auto" },
                            { label: "Внизу экрана (над списком каналов)", value: "bottom" }
                        ]
                    }
                ]
            },
            {
                type: "category", id: "top_garland", name: "Верхняя интерактивная гирлянда", collapsible: true, shown: true,
                settings: [
                    { type: "switch", id: "topGarlandEnabled", name: "Включить верхнюю гирлянду", note: "Гирлянда вдоль верхнего края экрана: её можно тянуть, порвать, а затем она плавно восстановится", value: this.settings.topGarlandEnabled },
                    { type: "switch", id: "topGarlandInteractive", name: "Интерактивность (тянуть и рвать)", note: "Позволяет хватать гирлянду курсором; при сильном натяжении она рвётся", value: this.settings.topGarlandInteractive },
                    {
                        type: "dropdown", id: "topGarlandPalette", name: "Цвета огоньков", value: this.settings.topGarlandPalette,
                        options: [
                            { label: "Новогоднее ассорти", value: "assorted" },
                            { label: "Красно-зелёная классика", value: "red_green" },
                            { label: "Тёплое золото", value: "gold" },
                            { label: "Ледяной неон", value: "neon" },
                            { label: "Ледяной белый", value: "ice" }
                        ]
                    },
                    {
                        type: "dropdown", id: "topGarlandSwags", name: "Количество провисов (секций)", value: this.settings.topGarlandSwags,
                        options: [
                            { label: "3 секции (крупные)", value: 3 },
                            { label: "4 секции", value: 4 },
                            { label: "5 секций (как на скриншоте)", value: 5 },
                            { label: "6 секций", value: 6 },
                            { label: "7 секций", value: 7 }
                        ]
                    },
                    { type: "slider", id: "topGarlandSag", name: "Провисание гирлянды", value: this.settings.topGarlandSag, min: 0.3, max: 2.2, step: 0.1, units: "x" },
                    { type: "slider", id: "topGarlandBreakForce", name: "Порог разрыва при натяжении", value: this.settings.topGarlandBreakForce, min: 1.0, max: 3.0, step: 0.1, units: "x", note: "Чем меньше значение, тем легче порвать гирлянду" }
                ]
            },
            {
                type: "category", id: "festive_ui", name: "Новогоднее оформление интерфейса", collapsible: true, shown: true,
                settings: [
                    { type: "switch", id: "festivePanels", name: "Панель профиля и поле ввода", note: "Снежная шапка, гирлянда и морозное свечение на панели и вводе чата", value: this.settings.festivePanels },
                    { type: "switch", id: "festiveButtons", name: "Кнопки, вкладки и карточки", note: "Морозный контур и огоньки на кнопках и блоках профиля", value: this.settings.festiveButtons },
                    { type: "switch", id: "festiveAvatars", name: "Новогодняя рамка аватаров", note: "Морозное кольцо вокруг аватаров в профиле и панели", value: this.settings.festiveAvatars },
                    {
                        type: "dropdown", id: "festiveStyle", name: "Новогодний стиль элементов", value: this.settings.festiveStyle,
                        options: [
                            { label: "Снежная шапка + гирлянда", value: "snow_garland" },
                            { label: "Морозная (лёд и сосульки)", value: "frost_icicles" },
                            { label: "Тёплая гирлянда", value: "warm_garland" },
                            { label: "Северное сияние и искры", value: "aurora" }
                        ]
                    },
                    {
                        type: "dropdown", id: "garlandPalette", name: "Цвета гирлянды в панелях", value: this.settings.garlandPalette,
                        options: [
                            { label: "Новогоднее ассорти", value: "assorted" },
                            { label: "Тёплое золото", value: "gold" },
                            { label: "Ледяной неон", value: "neon" }
                        ]
                    },
                    { type: "switch", id: "activeGlow", name: "Сияние и морозные искры", note: "Подсвечивает активные элементы при наведении", value: this.settings.activeGlow }
                ]
            },
            {
                type: "category", id: "snow_physics", name: "Атмосфера и физика снега", collapsible: true, shown: true,
                settings: [
                    { type: "dropdown", id: "snowDensity", name: "Плотность снегопада", value: this.settings.snowDensity, options: [{ label: "Лёгкий", value: 0 }, { label: "Средний", value: 1 }, { label: "Сильный", value: 2 }] },
                    { type: "dropdown", id: "snowSpeed", name: "Скорость падения", value: this.settings.snowSpeed, options: [{ label: "Медленно", value: 0 }, { label: "Обычно", value: 1 }, { label: "Быстро", value: 2 }] },
                    { type: "dropdown", id: "snowWind", name: "Ветер", value: this.settings.snowWind, options: [{ label: "Штиль", value: 0 }, { label: "Лёгкий бриз", value: 1 }, { label: "Метель", value: 2 }] }
                ]
            },
            {
                type: "category", id: "snow_look", name: "Внешний вид снега", collapsible: true, shown: false,
                settings: [
                    { type: "dropdown", id: "snowStyle", name: "Стиль снежинок", value: this.settings.snowStyle, options: [{ label: "Боке (мягкое свечение)", value: "bokeh" }, { label: "Снежинки (кристаллы)", value: "crystals" }, { label: "Смешанный", value: "mixed" }] },
                    { type: "dropdown", id: "snowSize", name: "Размер частиц и снежинок", value: this.settings.snowSize, options: [{ label: "Очень мелкий (55%)", value: 0 }, { label: "Мелкий (80%)", value: 1 }, { label: "Обычный (100%)", value: 2 }, { label: "Крупный (135%)", value: 3 }, { label: "Очень крупный (175%)", value: 4 }] },
                    { type: "dropdown", id: "snowOpacity", name: "Прозрачность снега", value: this.settings.snowOpacity, options: [{ label: "Едва заметный (35%)", value: 0 }, { label: "Полупрозрачный (55%)", value: 1 }, { label: "Мягкий (80%)", value: 2 }, { label: "Обычный (100%)", value: 3 }, { label: "Яркий (125%)", value: 4 }] },
                    { type: "dropdown", id: "snowColor", name: "Цвет снега", value: this.settings.snowColor, options: [{ label: "Авто (по теме Discord)", value: "auto" }, { label: "Белый", value: "white" }, { label: "Ледяной голубой", value: "ice" }, { label: "Тёплый новогодний", value: "warm" }] }
                ]
            },
            {
                type: "category", id: "drift_settings", name: "Параметры сугроба", collapsible: true, shown: false,
                settings: [
                    { type: "slider", id: "driftHeight", name: "Высота сугроба", value: this.settings.driftHeight, min: 0.2, max: 1.8, step: 0.1, units: "x" },
                    { type: "slider", id: "regrowSpeed", name: "Скорость засыпания ямок", value: this.settings.regrowSpeed, min: 0, max: 3.0, step: 0.2, units: "x" },
                    { type: "slider", id: "cursorRadius", name: "Радиус взаимодействия курсора", value: this.settings.cursorRadius, min: 12, max: 48, step: 2, units: "px" }
                ]
            }
        ];

        if (typeof BdApi !== "undefined" && BdApi.UI && BdApi.UI.buildSettingsPanel) {
            return BdApi.UI.buildSettingsPanel({
                settings: config,
                onChange: (_category, id, value) => {
                    this.settings[id] = value;
                    this._saveSettings();
                    this._applySettingsChange(id);
                }
            });
        }
        const fallback = document.createElement("div");
        fallback.style.padding = "16px";
        fallback.textContent = "Обновите BetterDiscord для отображения нативной панели настроек.";
        return fallback;
    }

    _applySettingsChange(id) {
        if (id === "snowDensity" || id === "snowEnabled") this._syncSnowCount();
        if (id === "snowColor") this._rebuildSprites();
        if (id === "driftEnabled" || id === "driftHeight" || id === "driftPosition") this._refreshAnchor();

        if (id === "topGarlandEnabled") {
            if (this.garlandCanvas) {
                this.garlandCanvas.style.display = this.settings.topGarlandEnabled ? "block" : "none";
            }
            if (this.settings.topGarlandEnabled) {
                this._resizeGarlandCanvas();
            } else {
                this._garlandCancelGrab();
                this.garlandNodes = [];
                this.garlandBulbs = [];
                this.garlandRest = [];
            }
        }
        if (id === "topGarlandSwags" || id === "topGarlandSag") {
            this._buildGarlandRope();
        }
        if (id === "topGarlandInteractive" && !this.settings.topGarlandInteractive) {
            this._garlandCancelGrab();
        }

        if (["festivePanels", "festiveButtons", "festiveAvatars", "festiveStyle", "garlandPalette", "activeGlow"].includes(id)) {
            this._updateFestiveAttributes();
            this._scanAndDecorateUI();
        }
    }

    start() {
        if (this.running) this.stop();
        this._loadSettings();
        this.running = true;
        this._initState();
        this._injectStyle();
        this._createSnowLayer();
        this._createDriftLayer();
        this._createGarlandLayer();
        this._bindEvents();
        this._startDecorObserver();
        this._resizeSnowCanvas();
        try { this._resizeGarlandCanvas(); } catch (err) { console.error("[WinterSnowdrift] garland init error:", err); }
        this._refreshAnchor();
        this._updateFestiveAttributes();
        this._scanAndDecorateUI();
        this._lastTime = performance.now();
        this._boundFrame = (now) => this._tick(now);
        this._raf = requestAnimationFrame(this._boundFrame);
    }

    stop() {
        this.running = false;
        if (this._raf !== null) cancelAnimationFrame(this._raf);
        this._raf = null;
        this._boundFrame = null;
        this._unbindEvents();
        this._stopDecorObserver();
        document.querySelectorAll("#wsdw-style, #wsdw-snowfall, #wsdw-drift-root, #wsdw-top-garland, .wsdw-garland-bar").forEach((n) => n.remove());
        document.querySelectorAll(".wsdw-festive-panel, .wsdw-festive-pill, .wsdw-festive-avatar").forEach((el) => {
            el.classList.remove("wsdw-festive-panel", "wsdw-festive-pill", "wsdw-festive-avatar");
        });
        document.body?.classList.remove("wsdw-garland-hover", "wsdw-garland-grabbing");
        delete document.body.dataset.wsdwStyle;
        delete document.body.dataset.wsdwPalette;
        delete document.body.dataset.wsdwGlow;
        this._initState();
        this.snowCanvas = null;
        this.snowCtx = null;
        this.driftRoot = null;
        this.driftCanvas = null;
        this.driftCtx = null;
        this.garlandCanvas = null;
        this.garlandCtx = null;
        this.sprites = {};
    }

    _initState() {
        this.flakes = [];
        this.spray = [];
        this.erosion = new Float32Array(64);
        this.heights = new Float32Array(64);
        this.anchorEl = null;
        this.visible = false;
        this.width = 0;
        this.driftLeft = 0;
        this.driftTop = 0;
        this.time = 0;
        this.accumulation = 0.72;
        this.snowmanStage = 0;
        this.snowmanBaseX = null;
        this.snowmanScale = 1;
        this.snowBalls = [];
        this.popT = 1;
        this.melting = false;
        this.meltT = 0;
        this.meltEmit = 0;
        this.puddleT = 0;
        this.hovering = false;
        this.wasHovering = false;
        this.dragging = false;
        this.rolling = false;
        this.pressStart = null;
        this.pressMoved = false;
        this.roller = null;
        this.lastHoverLocal = { x: 0, y: 0 };
        this._suppressClickUntil = 0;
        this._lastAnchorScan = 0;

        this.garlandWidth = 0;
        this.garlandNodes = [];
        this.garlandBulbs = [];
        this.garlandRest = [];
        this.garlandSegLen = 0;
        this.garlandBroken = false;
        this.garlandBreakLink = -1;
        this.garlandBreakPoint = { x: 0, y: 0 };
        this.garlandRespawnT = 0;
        this.garlandLightWaveT = 0;
        this.garlandBoost = 0;
        this.garlandFizzleT = 0;
        this.garlandGrabbing = false;
        this.garlandGrabbed = -1;
        this.garlandGrabOffset = { x: 0, y: 0 };
        this.garlandTarget = null;
        this.garlandSparks = [];
        this.garlandRepairing = false;
        this.garlandRepairT = 0;
        this.garlandRepairFrom = null;
        this.garlandPower = 1;

        this.sparkles = Array.from({ length: 18 }, (_, i) => ({
            t: Math.min(0.96, Math.max(0.04, (i + 0.5) / 18 + (this._fract(i * 0.6180339 + 0.17) - 0.5) * 0.025)),
            u: 0.18 + 0.52 * this._fract(i * 0.754877 + 0.31),
            size: 0.65 + 0.95 * this._fract(i * 0.56984 + 0.53),
            phase: i * 2.17,
            speed: 1.1 + 1.5 * this._fract(i * 0.41421 + 0.71),
            alpha: 0.28 + 0.38 * this._fract(i * 0.73205 + 0.11)
        }));
    }

    _updateFestiveAttributes() {
        document.body.dataset.wsdwStyle = this.settings.festiveStyle;
        document.body.dataset.wsdwPalette = this.settings.garlandPalette;
        document.body.dataset.wsdwGlow = this.settings.activeGlow ? "1" : "0";
    }

    _startDecorObserver() {
        this._stopDecorObserver();
        this._decorObserver = new MutationObserver(() => {
            if (this._applyingDecor || this._decorTimer) return;
            this._decorTimer = setTimeout(() => {
                this._decorTimer = null;
                this._scanAndDecorateUI();
            }, 350);
        });
        this._decorObserver.observe(document.body, { childList: true, subtree: true });
    }

    _stopDecorObserver() {
        if (this._decorObserver) this._decorObserver.disconnect();
        this._decorObserver = null;
        if (this._decorTimer) clearTimeout(this._decorTimer);
        this._decorTimer = null;
    }

    _isInOverlay(el) {
        return Boolean(el && el.closest && el.closest(OVERLAY_SELECTOR));
    }

    _ensureGarlandBar(el, bulbCount = 9) {
        let bar = el.querySelector(":scope > .wsdw-garland-bar");
        const shouldShow = ["snow_garland", "warm_garland"].includes(this.settings.festiveStyle);
        if (!shouldShow) {
            if (bar) bar.remove();
            return;
        }
        if (bar) return;
        bar = document.createElement("div");
        bar.className = "wsdw-garland-bar";
        bar.setAttribute("aria-hidden", "true");
        for (let i = 0; i < bulbCount; i++) {
            const bulb = document.createElement("span");
            bulb.className = "wsdw-bulb";
            bulb.style.setProperty("--i", String(i));
            bar.appendChild(bulb);
        }
        el.appendChild(bar);
    }

    _scanAndDecorateUI() {
        if (!this.running || this._applyingDecor) return;
        this._applyingDecor = true;
        try {
            document.querySelectorAll('[class*="channelTextArea_"] [class*="scrollableContainer_"]').forEach((el) => {
                if (this._isInOverlay(el)) return;
                el.classList.toggle("wsdw-festive-input", Boolean(this.settings.festivePanels));
                el.classList.remove("wsdw-festive-panel");
                el.querySelector(":scope > .wsdw-garland-bar")?.remove();
            });

            document.querySelectorAll('[class*="panels_"]').forEach((el) => {
                if (this._isInOverlay(el)) return;
                const rect = el.getBoundingClientRect();
                if (rect.width < 160 || rect.height < 40) return;

                if (this.settings.festivePanels) {
                    el.classList.add("wsdw-festive-panel");
                    this._ensureGarlandBar(el, 8);
                } else {
                    el.classList.remove("wsdw-festive-panel");
                    el.querySelector(":scope > .wsdw-garland-bar")?.remove();
                }
            });

            const pillSelectors = '[class*="toolbar_"] [class*="iconWrapper_"], [class*="searchBar_"]';
            document.querySelectorAll(pillSelectors).forEach((el) => {
                if (this._isInOverlay(el)) return;
                el.classList.toggle("wsdw-festive-pill", Boolean(this.settings.festiveButtons));
            });

            const avatarSelectors = '[class*="panels_"] [class*="avatarWrapper_"]';
            document.querySelectorAll(avatarSelectors).forEach((el) => {
                if (this._isInOverlay(el)) return;
                el.classList.toggle("wsdw-festive-avatar", Boolean(this.settings.festiveAvatars));
            });
        } finally {
            this._applyingDecor = false;
        }
    }

    _injectStyle() {
        document.getElementById("wsdw-style")?.remove();
        const style = document.createElement("style");
        style.id = "wsdw-style";
        style.textContent = [
            "#wsdw-snowfall { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; pointer-events: none !important; z-index: 2147483000 !important; background: transparent !important; }",
            "#wsdw-drift-root { position: fixed !important; pointer-events: none !important; overflow: visible !important; z-index: 300 !important; transition: opacity 160ms ease !important; }",
            "#wsdw-drift-root.wsdw-hidden { visibility: hidden !important; opacity: 0 !important; }",
            "#wsdw-drift-canvas { display: block !important; width: 100% !important; height: 100% !important; pointer-events: none !important; }",
            "#wsdw-top-garland { position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 320px !important; pointer-events: none !important; z-index: 2147482950 !important; background: transparent !important; display: block !important; }",
            "body.wsdw-garland-hover, body.wsdw-garland-hover * { cursor: grab !important; }",
            "body.wsdw-garland-grabbing, body.wsdw-garland-grabbing * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }",
            "body.wsdw-snow-grabbing, body.wsdw-snow-grabbing * { user-select: none !important; -webkit-user-select: none !important; cursor: grabbing !important; }",
            'body[data-wsdw-palette="assorted"] { --wsdw-c0: #ffd058; --wsdw-c1: #ff5662; --wsdw-c2: #52e898; --wsdw-c3: #6eccff; }',
            'body[data-wsdw-palette="gold"] { --wsdw-c0: #ffd666; --wsdw-c1: #ffeca8; --wsdw-c2: #ffb84e; --wsdw-c3: #ffe399; }',
            'body[data-wsdw-palette="neon"] { --wsdw-c0: #80d6ff; --wsdw-c1: #ebf8ff; --wsdw-c2: #62eee0; --wsdw-c3: #a8e4ff; }',
            'body[data-wsdw-style="snow_garland"] .wsdw-festive-panel, body[data-wsdw-style="frost_icicles"] .wsdw-festive-panel, body[data-wsdw-style="aurora"] .wsdw-festive-panel { box-shadow: inset 0 1.5px 0 rgba(235, 248, 255, 0.72), 0 0 12px rgba(130, 210, 255, 0.14); }',
            'body[data-wsdw-style="frost_icicles"] .wsdw-festive-panel::after { content: ""; position: absolute; left: 14px; right: 14px; bottom: -5px; height: 5px; pointer-events: none; background-image: radial-gradient(circle at 50% 0, rgba(225, 245, 255, 0.85) 0, rgba(165, 215, 255, 0.4) 55%, transparent 72%); background-size: 16px 5px; background-repeat: repeat-x; }',
            'body[data-wsdw-style="aurora"] .wsdw-festive-panel { box-shadow: inset 0 1.5px 0 rgba(160, 245, 230, 0.8), 0 0 16px rgba(98, 238, 224, 0.22); }',
            ".wsdw-garland-bar { position: absolute; top: -2px; left: 12px; right: 12px; height: 10px; display: flex; justify-content: space-between; align-items: flex-start; pointer-events: none; z-index: 25; }",
            '.wsdw-garland-bar::before { content: ""; position: absolute; top: 1px; left: 0; right: 0; height: 2px; border-bottom: 1px dashed rgba(90, 125, 155, 0.45); }',
            ".wsdw-bulb { width: 5px; height: 5px; border-radius: 50%; margin-top: 2px; animation: wsdw-twinkle 2.4s infinite ease-in-out; animation-delay: calc(var(--i) * -0.35s); }",
            ".wsdw-bulb:nth-child(4n+1) { background: var(--wsdw-c0); box-shadow: 0 0 7px 2px var(--wsdw-c0); }",
            ".wsdw-bulb:nth-child(4n+2) { background: var(--wsdw-c1); box-shadow: 0 0 7px 2px var(--wsdw-c1); }",
            ".wsdw-bulb:nth-child(4n+3) { background: var(--wsdw-c2); box-shadow: 0 0 7px 2px var(--wsdw-c2); }",
            ".wsdw-bulb:nth-child(4n+4) { background: var(--wsdw-c3); box-shadow: 0 0 7px 2px var(--wsdw-c3); }",
            "@keyframes wsdw-twinkle { 0%, 100% { opacity: 0.42; transform: scale(0.88); } 50% { opacity: 1; transform: scale(1.12); } }",
            ".wsdw-festive-pill { box-shadow: inset 0 1px 0 rgba(235, 248, 255, 0.55), 0 0 0 1px rgba(175, 224, 255, 0.22); transition: box-shadow 0.2s ease; }",
            'body[data-wsdw-glow="1"] .wsdw-festive-pill:hover, body[data-wsdw-glow="1"] [class*="interactiveSelected_"] { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 0 10px rgba(145, 215, 255, 0.35); }',
            ".wsdw-festive-avatar { border-radius: 50%; box-shadow: 0 0 0 1.5px rgba(220, 244, 255, 0.82), 0 0 10px rgba(145, 215, 255, 0.42); }",
            'body[data-wsdw-style="snow_garland"] .wsdw-festive-panel, body[data-wsdw-style="frost_icicles"] .wsdw-festive-panel, body[data-wsdw-style="aurora"] .wsdw-festive-panel, body[data-wsdw-style="snow_garland"] .wsdw-festive-input, body[data-wsdw-style="frost_icicles"] .wsdw-festive-input, body[data-wsdw-style="aurora"] .wsdw-festive-input { box-shadow: inset 0 1px 0 rgba(235, 248, 255, 0.55); }',
            'body[data-wsdw-style="aurora"] .wsdw-festive-panel, body[data-wsdw-style="aurora"] .wsdw-festive-input { box-shadow: inset 0 1px 0 rgba(160, 245, 230, 0.65); }'
        ].join("\n");
        document.head.appendChild(style);
    }

    _getSnowColorRGB() {
        const preset = COLOR_PRESETS[this.settings.snowColor];
        if (preset) return preset;
        const isLight = document.documentElement.classList.contains("theme-light");
        return isLight ? [118, 165, 214] : [240, 247, 255];
    }

    _rebuildSprites() {
        const [r, g, b] = this._getSnowColorRGB();
        const makeRadial = (size, stops) => {
            const c = document.createElement("canvas");
            c.width = size;
            c.height = size;
            const ctx = c.getContext("2d");
            const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            for (const [stop, alpha] of stops) {
                grad.addColorStop(stop, `rgba(${r},${g},${b},${alpha})`);
            }
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, size, size);
            return c;
        };
        const makeCrystal = (size, variant) => {
            const c = document.createElement("canvas");
            c.width = size;
            c.height = size;
            const ctx = c.getContext("2d");
            const half = size / 2;
            const armLen = size * 0.4;
            const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
            glow.addColorStop(0, `rgba(${r},${g},${b},0.22)`);
            glow.addColorStop(0.5, `rgba(${r},${g},${b},0.07)`);
            glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, size, size);
            ctx.strokeStyle = `rgba(${r},${g},${b},0.94)`;
            ctx.lineCap = "round";
            ctx.lineWidth = Math.max(1.2, size * 0.028);
            const branches = variant === 0
                ? [[0.4, 0.24, 0.92], [0.68, 0.20, 0.88]]
                : variant === 1
                    ? [[0.32, 0.18, 0.98], [0.55, 0.26, 0.9], [0.76, 0.16, 0.85]]
                    : [[0.46, 0.24, 1.0], [0.76, 0.18, 0.86]];
            for (let i = 0; i < 6; i++) {
                const ang = (i * Math.PI) / 3;
                const ca = Math.cos(ang);
                const sa = Math.sin(ang);
                ctx.beginPath();
                ctx.moveTo(half, half);
                ctx.lineTo(half + ca * armLen, half + sa * armLen);
                ctx.stroke();
                for (const [posR, lenR, bAng] of branches) {
                    const bx = half + ca * (armLen * posR);
                    const by = half + sa * (armLen * posR);
                    const blen = armLen * lenR;
                    for (const sign of [-1, 1]) {
                        const a = ang + sign * bAng;
                        ctx.beginPath();
                        ctx.moveTo(bx, by);
                        ctx.lineTo(bx + Math.cos(a) * blen, by + Math.sin(a) * blen);
                        ctx.stroke();
                    }
                }
            }
            const ringR = armLen * 0.28;
            ctx.beginPath();
            for (let i = 0; i <= 6; i++) {
                const a = (i * Math.PI) / 3;
                const px = half + Math.cos(a) * ringR;
                const py = half + Math.sin(a) * ringR;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.stroke();
            return c;
        };
        this.sprites = {
            bokeh: makeRadial(64, [[0, 1], [0.22, 0.92], [0.42, 0.52], [0.68, 0.15], [1, 0]]),
            grain: makeRadial(48, [[0, 1], [0.28, 0.95], [0.55, 0.35], [1, 0]]),
            crystals: [makeCrystal(72, 0), makeCrystal(72, 1), makeCrystal(72, 2)]
        };
    }

    _createSnowLayer() {
        const canvas = document.createElement("canvas");
        canvas.id = "wsdw-snowfall";
        canvas.setAttribute("aria-hidden", "true");
        document.body.appendChild(canvas);
        this.snowCanvas = canvas;
        this.snowCtx = canvas.getContext("2d");
        this._rebuildSprites();
    }

    _createDriftLayer() {
        const root = document.createElement("div");
        root.id = "wsdw-drift-root";
        root.className = "wsdw-hidden";
        root.setAttribute("aria-hidden", "true");
        const canvas = document.createElement("canvas");
        canvas.id = "wsdw-drift-canvas";
        root.appendChild(canvas);
        document.body.appendChild(root);
        this.driftRoot = root;
        this.driftCanvas = canvas;
        this.driftCtx = canvas.getContext("2d");
    }

    _createGarlandLayer() {
        document.getElementById("wsdw-top-garland")?.remove();
        const canvas = document.createElement("canvas");
        canvas.id = "wsdw-top-garland";
        canvas.setAttribute("aria-hidden", "true");
        document.body.appendChild(canvas);
        this.garlandCanvas = canvas;
        this.garlandCtx = canvas.getContext("2d");
    }

    _bindEvents() {
        this._listeners = [];
        const add = (target, type, fn, options) => {
            target.addEventListener(type, fn, options);
            this._listeners.push({ target, type, fn, options });
        };
        add(window, "pointermove", (e) => this._handlePointerMove(e), { capture: true, passive: true });
        add(window, "pointerdown", (e) => this._handlePointerDown(e), { capture: true, passive: false });
        add(window, "pointerup", (e) => this._handlePointerUp(e), { capture: true, passive: false });
        add(window, "pointercancel", (e) => this._handlePointerUp(e), { capture: true, passive: false });
        add(window, "click", (e) => this._handleClick(e), { capture: true, passive: false });
        add(window, "contextmenu", (e) => this._handleContextMenu(e), { capture: true, passive: false });
        add(window, "blur", () => this._cancelPointerInteraction(), false);
        add(window, "resize", () => this._handleResize(), false);
        add(document, "visibilitychange", () => { this._lastTime = performance.now(); }, false);
    }

    _unbindEvents() {
        for (const { target, type, fn, options } of this._listeners) target.removeEventListener(type, fn, options);
        this._listeners = [];
        document.body?.classList.remove("wsdw-snow-grabbing", "wsdw-garland-hover", "wsdw-garland-grabbing");
    }

    _isDriftActive() {
        return this.running && this.settings.driftEnabled && this.settings.driftHeight > 0;
    }

    _isTopGarlandActive() {
        return Boolean(
            this.running &&
            this.settings.topGarlandEnabled &&
            this.garlandCanvas &&
            Array.isArray(this.garlandNodes) &&
            this.garlandNodes.length >= 2
        );
    }

    _fitsPanelRect(r) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        if (!r || r.width < 160 || r.height < 40) return false;
        if (r.width > Math.min(560, vw * 0.55)) return false;
        if (r.height > 420) return false;
        if (r.left < -2 || r.left > Math.min(140, vw * 0.18)) return false;
        if (r.bottom < 40 || r.bottom > vh + 2) return false;
        if (r.right > vw * 0.65) return false;
        return true;
    }

    _findAnchor() {
        let best = null;
        let bestScore = -Infinity;
        for (const el of document.querySelectorAll('[class*="panels_"], [class*="panels-"]')) {
            if (this._isInOverlay(el)) continue;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.05) continue;
            const rect = el.getBoundingClientRect();
            if (!this._fitsPanelRect(rect)) continue;
            const cls = el.getAttribute("class") || "";
            let score = 0;
            if (/(^|\s)panels[_-]/i.test(cls)) score += 100;
            if (el.tagName === "SECTION") score += 8;
            score += Math.min(12, el.querySelectorAll('button, [role="button"]').length);
            score += Math.min(10, rect.height / 20);
            if (score > bestScore) {
                bestScore = score;
                best = { el, rect };
            }
        }
        return best;
    }

    _refreshAnchor() {
        this._lastAnchorScan = performance.now();
        if (!this._isDriftActive()) {
            this._setDriftVisible(false);
            return;
        }
        const found = this._findAnchor();
        if (!found) {
            this.anchorEl = null;
            this.width = 0;
            this._setDriftVisible(false);
            return;
        }
        const { el, rect } = found;
        this.anchorEl = el;
        this.driftLeft = Math.round(rect.left);
        this.width = Math.max(1, Math.round(rect.width));
        const vh = window.innerHeight;
        if (this.settings.driftPosition === "bottom") {
            this.driftTop = vh;
        } else if (rect.top < vh * 0.45) {
            this.driftTop = Math.round(rect.bottom);
        } else {
            this.driftTop = Math.round(rect.top);
        }
        if (this.driftRoot) {
            this.driftRoot.style.left = `${this.driftLeft}px`;
            this.driftRoot.style.top = `${this.driftTop - ZONE_H}px`;
            this.driftRoot.style.width = `${this.width}px`;
            this.driftRoot.style.height = `${ZONE_H}px`;
        }
        this._resizeDriftCanvas();
        const probeX = Math.min(window.innerWidth - 1, Math.max(1, rect.left + rect.width / 2));
        const probeY = Math.min(window.innerHeight - 1, Math.max(1, rect.top + Math.min(28, rect.height * 0.25)));
        const topElement = document.elementFromPoint(probeX, probeY);
        const covered = !(topElement && (topElement === el || el.contains(topElement)));
        this._setDriftVisible(!covered);
    }

    _updateAnchor(now) {
        if (!this._isDriftActive()) {
            if (this.visible) this._setDriftVisible(false);
            return;
        }
        if (!this.anchorEl || !this.anchorEl.isConnected || now - this._lastAnchorScan > 260) {
            this._refreshAnchor();
        }
    }

    _setDriftVisible(flag) {
        flag = Boolean(flag);
        if (this.visible === flag) {
            if (this.driftRoot) this.driftRoot.classList.toggle("wsdw-hidden", !flag);
            return;
        }
        this.visible = flag;
        if (this.driftRoot) this.driftRoot.classList.toggle("wsdw-hidden", !flag);
        if (!flag) this._cancelPointerInteraction();
    }

    _resizeDriftCanvas() {
        if (!this.driftCanvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = Math.max(1, this.width);
        const bw = Math.max(1, Math.round(cssWidth * dpr));
        const bh = Math.max(1, Math.round(ZONE_H * dpr));
        if (this.driftCanvas.width !== bw || this.driftCanvas.height !== bh) {
            this.driftCanvas.width = bw;
            this.driftCanvas.height = bh;
        }
        if (this.driftCtx) this.driftCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _isChannelTarget(target) {
        if (!target || !target.closest) return false;
        const el = target.closest('a[href^="/channels/"], [data-list-item-id^="channels___"]');
        return Boolean(el && !this._isInOverlay(el));
    }

    _strictHit(lx, ly) {
        if (lx < 0 || lx > this.width || ly < 0 || ly > ZONE_H + 4) return false;
        const x = this._clamp(lx, 0, this.width);
        const h = this._heightAt(x);
        if (ly >= ZONE_H - h - 1.5 && ly <= ZONE_H + 4) return true;
        if (this.snowmanStage > 0) {
            const g = this._snowmanGeometry();
            const count = g.balls.length;
            for (let i = 0; i < count; i++) {
                const b = g.balls[i];
                const dx = lx - b.x;
                const dy = ly - b.y;
                const rr = b.r + 1.5;
                if (dx * dx + dy * dy <= rr * rr) return true;
            }
        }
        for (const b of this.snowBalls) {
            const by = this._restingY(b.x, b.r);
            const dx = lx - b.x;
            const dy = ly - by;
            const rr = b.r + 1.5;
            if (dx * dx + dy * dy <= rr * rr) return true;
        }
        return false;
    }

    // ================== Верхняя интерактивная гирлянда ==================

    _getGarlandPalette() {
        const name = this.settings.topGarlandPalette || "assorted";
        return TOP_GARLAND_PALETTES[name] || TOP_GARLAND_PALETTES.assorted;
    }

    _resizeGarlandCanvas() {
        if (!this.garlandCanvas || !this.garlandCtx) return;
        const w = Math.max(1, window.innerWidth);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.garlandCanvas.width = Math.round(w * dpr);
        this.garlandCanvas.height = Math.round(GARLAND_CANVAS_H * dpr);
        this.garlandCanvas.style.width = `${w}px`;
        this.garlandCanvas.style.height = `${GARLAND_CANVAS_H}px`;
        this.garlandCanvas.style.display = this.settings.topGarlandEnabled ? "block" : "none";
        this.garlandCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.garlandWidth = w;
        if (this.settings.topGarlandEnabled) {
            this._buildGarlandRope();
        } else {
            this.garlandNodes = [];
            this.garlandBulbs = [];
            this.garlandRest = [];
        }
    }

    _buildGarlandRope() {
        const w = Math.max(320, window.innerWidth);
        const swags = Math.max(2, Math.min(12, Number(this.settings.topGarlandSwags) || 5));
        const segsPerSwag = GARLAND_SEGS_PER_SWAG;
        const totalSegs = swags * segsPerSwag;
        const pad = Math.max(10, Math.min(22, w * 0.012));
        const span = w - pad * 2;
        const segLenH = span / totalSegs;
        const sagMul = Math.max(0.2, Number(this.settings.topGarlandSag) || 1.0);
        const baseSag = this._clamp(segLenH * 0.62, 16, 38) * sagMul;

        const nodes = [];
        for (let i = 0; i <= totalSegs; i++) {
            const pin = (i % segsPerSwag === 0);
            const local = (i % segsPerSwag) / segsPerSwag;
            const x = pad + i * segLenH;
            const y = pin ? 4 : 4 + Math.sin(Math.PI * local) * baseSag;
            nodes.push({ x, y, px: x, py: y, anchor: pin, pinX: x, pinY: 4, restX: x, restY: y });
        }

        const restLengths = [];
        for (let i = 0; i < nodes.length - 1; i++) {
            restLengths.push(Math.hypot(nodes[i + 1].x - nodes[i].x, nodes[i + 1].y - nodes[i].y));
        }

        const palette = this._getGarlandPalette();
        const bulbs = [];
        for (let i = 0; i < totalSegs; i++) {
            bulbs.push({
                segIndex: i,
                t: 0.5,
                colorIndex: i % Math.max(1, palette.length),
                phase: i * 1.37 + (i % 3) * 0.9,
                twinkleSpeed: 1.8 + (i % 4) * 0.55,
                size: 2.6 + (i % 3) * 0.45
            });
        }

        this.garlandNodes = nodes;
        this.garlandBulbs = bulbs;
        this.garlandRest = restLengths;
        this.garlandSegLen = restLengths.length
            ? restLengths.reduce((s, v) => s + v, 0) / restLengths.length
            : segLenH;
        this.garlandBroken = false;
        this.garlandBreakLink = -1;
        this.garlandRespawnT = 0;
        this.garlandLightWaveT = 0;
        this.garlandBoost = 0;
        this.garlandFizzleT = 0;
        this.garlandRepairing = false;
        this.garlandRepairT = 0;
        this.garlandRepairFrom = null;
        this.garlandPower = 1;
        this._garlandCancelGrab();
    }

    _garlandHitTest(x, y) {
        if (!this._isTopGarlandActive() || !this.settings.topGarlandInteractive || this.garlandBroken || this.garlandRepairing) return null;
        if (x < -30 || x > this.garlandWidth + 30 || y < -24 || y > GARLAND_CANVAS_H) return null;
        const nodes = this.garlandNodes;
        let best = null;
        const radius = 30;
        for (let i = 0; i < nodes.length - 1; i++) {
            const a = nodes[i];
            const b = nodes[i + 1];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len2 = dx * dx + dy * dy || 1;
            let t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
            t = this._clamp(t, 0, 1);
            const px = a.x + dx * t;
            const py = a.y + dy * t;
            const distRope = Math.hypot(x - px, y - py);

            const bulbX = a.x + dx * 0.5;
            const bulbY = a.y + dy * 0.5 + 4.2;
            const distBulb = Math.hypot(x - bulbX, y - bulbY);

            const dist = Math.min(distRope, distBulb);
            if (dist > radius) continue;

            let candidate = t < 0.5 ? i : i + 1;
            if (nodes[candidate] && nodes[candidate].anchor) {
                const other = candidate === i ? i + 1 : i;
                if (nodes[other] && !nodes[other].anchor) candidate = other;
                else continue;
            }
            const bulbBonus = Math.abs(t - 0.5) < 0.18 ? 3 : 0;
            const score = dist - bulbBonus;
            if (!best || score < best.score) best = { nodeIndex: candidate, segIndex: i, score, dist };
        }
        return best;
    }

    _garlandCancelGrab() {
        this.garlandGrabbing = false;
        this.garlandGrabbed = -1;
        this.garlandTarget = null;
        this.garlandGrabOffset = { x: 0, y: 0 };
        document.body?.classList.remove("wsdw-garland-grabbing", "wsdw-garland-hover");
    }

    _handleGarlandPointerMove(e) {
        if (this.garlandGrabbing) {
            if (this.garlandTarget) {
                this.garlandTarget.x = e.clientX + this.garlandGrabOffset.x;
                this.garlandTarget.y = this._clamp(e.clientY + this.garlandGrabOffset.y, 1, GARLAND_CANVAS_H - 2);
            }
            return true;
        }
        if (this._isTopGarlandActive() && this.settings.topGarlandInteractive && e.clientY <= GARLAND_CANVAS_H) {
            const hit = this._garlandHitTest(e.clientX, e.clientY);
            if (hit) {
                document.body?.classList.add("wsdw-garland-hover");
            } else {
                document.body?.classList.remove("wsdw-garland-hover");
            }
        } else {
            document.body?.classList.remove("wsdw-garland-hover");
        }
        return false;
    }

    _handleGarlandPointerDown(e) {
        if (!this._isTopGarlandActive() || !this.settings.topGarlandInteractive) return false;
        if (this.garlandBroken || this.garlandRepairing) return false;
        if (e.pointerType === "mouse" && e.button !== 0) return false;
        if (e.clientY > GARLAND_CANVAS_H) return false;
        const hit = this._garlandHitTest(e.clientX, e.clientY);
        if (!hit) return false;
        const node = this.garlandNodes[hit.nodeIndex];
        if (!node || node.anchor) return false;

        e.preventDefault();
        e.stopPropagation();

        this.garlandGrabbing = true;
        this.garlandGrabbed = hit.nodeIndex;
        this.garlandGrabOffset = { x: node.x - e.clientX, y: node.y - e.clientY };
        this.garlandTarget = {
            x: e.clientX + this.garlandGrabOffset.x,
            y: this._clamp(e.clientY + this.garlandGrabOffset.y, 1, GARLAND_CANVAS_H - 2)
        };
        this._suppressClickUntil = performance.now() + 500;
        document.body?.classList.remove("wsdw-garland-hover");
        document.body?.classList.add("wsdw-garland-grabbing");
        return true;
    }

    _handleGarlandPointerUp(e) {
        if (!this.garlandGrabbing) return false;
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        this._garlandCancelGrab();
        this._suppressClickUntil = performance.now() + 350;
        return true;
    }

    _emitGarlandSparks(x, y, count, colorful = false) {
        const palette = this._getGarlandPalette();
        for (let i = 0; i < count; i++) {
            if (this.garlandSparks.length >= 240) break;
            const ang = Math.random() * Math.PI * 2;
            const sp = 35 + Math.random() * 155;
            const life = 0.3 + Math.random() * 0.55;
            let color;
            if (colorful && Math.random() < 0.55) {
                const c = palette[Math.floor(Math.random() * palette.length)];
                color = `rgb(${c[0]},${c[1]},${c[2]})`;
            } else {
                color = Math.random() < 0.5 ? "#fff6c8" : "#bfe4ff";
            }
            this.garlandSparks.push({
                x: x + (Math.random() - 0.5) * 7,
                y: y + (Math.random() - 0.5) * 7,
                vx: Math.cos(ang) * sp,
                vy: Math.sin(ang) * sp - 25,
                g: 320,
                drag: 0.9,
                size: 0.9 + Math.random() * 1.9,
                life,
                maxLife: life,
                color
            });
        }
    }

    _updateGarlandSparks(dt) {
        for (let i = this.garlandSparks.length - 1; i >= 0; i--) {
            const p = this.garlandSparks[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.garlandSparks.splice(i, 1);
                continue;
            }
            p.vy += p.g * dt;
            p.vx *= Math.exp(-p.drag * dt);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    _garlandIntegrate(h) {
        const nodes = this.garlandNodes;
        const g = 1200;
        const damp = 0.965;
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            if (n.anchor) {
                n.x = n.pinX;
                n.y = n.pinY;
                n.px = n.x;
                n.py = n.y;
                continue;
            }
            if (this.garlandGrabbing && i === this.garlandGrabbed && this.garlandTarget) {
                n.x = this.garlandTarget.x;
                n.y = this.garlandTarget.y;
                n.px = n.x;
                n.py = n.y;
                continue;
            }
            let vx = (n.x - n.px) * damp;
            let vy = (n.y - n.py) * damp;
            if (Math.abs(vx) < 0.02) vx = 0;
            if (Math.abs(vy) < 0.02) vy = 0;
            n.px = n.x;
            n.py = n.y;
            n.x += vx;
            n.y += vy + g * h * h;
            if (n.y > GARLAND_CANVAS_H - 4) {
                n.y = GARLAND_CANVAS_H - 4;
                n.py = n.y;
            }
            if (n.y < 1) {
                n.y = 1;
                n.py = n.y;
            }
        }
    }

    _garlandSolve(h) {
        const nodes = this.garlandNodes;
        const fallback = this.garlandSegLen || 1;
        const iterations = 8;
        const maxStep = 14;
        const brokenLink = this.garlandBroken ? this.garlandBreakLink : -1;
        for (let iter = 0; iter < iterations; iter++) {
            for (let i = 0; i < nodes.length - 1; i++) {
                if (i === brokenLink) continue;
                const a = nodes[i];
                const b = nodes[i + 1];
                const aPinned = a.anchor || (this.garlandGrabbing && i === this.garlandGrabbed);
                const bPinned = b.anchor || (this.garlandGrabbing && (i + 1) === this.garlandGrabbed);
                const wa = aPinned ? 0 : 1;
                const wb = bPinned ? 0 : 1;
                const wsum = wa + wb;
                if (wsum === 0) continue;

                const rest = (this.garlandRest && this.garlandRest[i]) || fallback;
                let dx = b.x - a.x;
                let dy = b.y - a.y;
                let d = Math.hypot(dx, dy);
                if (d < 0.0001) {
                    d = 0.0001;
                    dx = 0.0001;
                    dy = 0;
                }
                const diff = (d - rest) / d;
                let corrA = diff * (wa / wsum);
                let corrB = diff * (wb / wsum);
                const stepA = Math.abs(corrA * d);
                const stepB = Math.abs(corrB * d);
                if (stepA > maxStep) corrA *= maxStep / stepA;
                if (stepB > maxStep) corrB *= maxStep / stepB;
                if (wa) {
                    a.x += dx * corrA;
                    a.y += dy * corrA;
                }
                if (wb) {
                    b.x -= dx * corrB;
                    b.y -= dy * corrB;
                }
            }
        }
    }

    _checkGarlandBreak() {
        if (this.garlandBroken || this.garlandRepairing || !this.garlandNodes.length) return;
        const nodes = this.garlandNodes;
        const fallback = this.garlandSegLen || 1;
        const force = Math.max(0.5, Number(this.settings.topGarlandBreakForce) || 1.4);
        const ratioThreshold = 1.12 + 0.32 * force;
        const grabbedIndex = this.garlandGrabbed;
        if (grabbedIndex < 0) return;
        const grabbed = nodes[grabbedIndex];
        if (!grabbed) return;

        let maxRatio = 0;
        let maxLink = -1;
        for (let i = 0; i < nodes.length - 1; i++) {
            const a = nodes[i];
            const b = nodes[i + 1];
            const rest = (this.garlandRest && this.garlandRest[i]) || fallback;
            const d = Math.hypot(b.x - a.x, b.y - a.y);
            const ratio = d / rest;
            if (ratio > maxRatio) {
                maxRatio = ratio;
                maxLink = i;
            }
        }

        let displaced = 0;
        if (grabbed.restX != null) {
            displaced = Math.hypot(grabbed.x - grabbed.restX, grabbed.y - grabbed.restY);
        }
        const dispThreshold = 50 + 30 * force;
        const shouldBreak = maxRatio > ratioThreshold || displaced > dispThreshold;
        if (!shouldBreak || maxLink < 0) return;

        let linkIndex = maxLink;
        let bestAdjRatio = -1;
        for (const i of [grabbedIndex - 1, grabbedIndex]) {
            if (i < 0 || i > nodes.length - 2) continue;
            const a = nodes[i];
            const b = nodes[i + 1];
            const rest = (this.garlandRest && this.garlandRest[i]) || fallback;
            const ratio = Math.hypot(b.x - a.x, b.y - a.y) / rest;
            if (ratio > bestAdjRatio) {
                bestAdjRatio = ratio;
                linkIndex = i;
            }
        }
        const a = nodes[linkIndex];
        const b = nodes[linkIndex + 1];
        this._breakGarland(linkIndex, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }

    _breakGarland(linkIndex, x, y) {
        if (this.garlandBroken) return;
        this.garlandBroken = true;
        this.garlandRepairing = false;
        this.garlandRepairT = 0;
        this.garlandRepairFrom = null;
        this.garlandPower = 0;
        this.garlandBreakLink = this._clamp(linkIndex, 0, this.garlandNodes.length - 2);
        this.garlandBreakPoint = { x, y };
        this.garlandRespawnT = 2.0;
        this.garlandLightWaveT = 0;
        this.garlandFizzleT = 0.25;
        this._garlandCancelGrab();
        this._emitGarlandSparks(x, y, 26, true);
        this._suppressClickUntil = performance.now() + 450;
    }

    _updateGarland(dt) {
        if (!this._isTopGarlandActive()) return;
        const nodes = this.garlandNodes;
        if (!nodes || nodes.length < 2) return;

        if (this.garlandBroken) {
            this.garlandRespawnT -= dt;
            this.garlandFizzleT -= dt;
            if (this.garlandFizzleT <= 0) {
                this.garlandFizzleT = 0.35;
                const bLink = this._clamp(this.garlandBreakLink, 0, nodes.length - 2);
                const a = nodes[bLink];
                const b = nodes[bLink + 1];
                this._emitGarlandSparks(a.x, a.y, 2);
                this._emitGarlandSparks(b.x, b.y, 2);
            }
            if (this.garlandRespawnT <= 0) {
                this.garlandBroken = false;
                this.garlandRepairing = true;
                this.garlandRepairT = 0;
                this.garlandRepairFrom = nodes.map((n) => ({ x: n.x, y: n.y }));
                this.garlandPower = 0;
            }
        }

        if (this.garlandRepairing) {
            this.garlandRepairT += dt / GARLAND_REPAIR_DURATION;
            const tRaw = this._clamp(this.garlandRepairT, 0, 1);
            const t = this._smoothstep(0, 1, tRaw);
            const from = this.garlandRepairFrom;
            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                const rx = n.anchor ? n.pinX : (n.restX != null ? n.restX : n.x);
                const ry = n.anchor ? n.pinY : (n.restY != null ? n.restY : n.y);
                const fx = from && from[i] ? from[i].x : n.x;
                const fy = from && from[i] ? from[i].y : n.y;
                n.x = fx + (rx - fx) * t;
                n.y = fy + (ry - fy) * t;
                n.px = n.x;
                n.py = n.y;
            }
            this.garlandPower = t;

            if (this.garlandRepairT >= 1) {
                for (let i = 0; i < nodes.length; i++) {
                    const n = nodes[i];
                    if (n.anchor) {
                        n.x = n.pinX;
                        n.y = n.pinY;
                    } else if (n.restX != null) {
                        n.x = n.restX;
                        n.y = n.restY;
                    }
                    n.px = n.x;
                    n.py = n.y;
                }
                this.garlandRepairing = false;
                this.garlandRepairFrom = null;
                this.garlandRepairT = 0;
                this.garlandBreakLink = -1;
                this.garlandPower = 1;
                this.garlandLightWaveT = 0.0001;
                this.garlandBoost = 0.9;
                const bp = this.garlandBreakPoint || { x: nodes[0].x, y: 20 };
                this._emitGarlandSparks(bp.x, bp.y, 14);
            }
        } else if (this.garlandBroken) {
            const sub = 2;
            const h = Math.min(dt, 0.04) / sub;
            for (let s = 0; s < sub; s++) {
                this._garlandIntegrate(h);
                this._garlandSolve(h);
            }
            this.garlandPower = 0;
        } else {
            const sub = 2;
            const h = Math.min(dt, 0.04) / sub;
            for (let s = 0; s < sub; s++) {
                this._garlandIntegrate(h);
                this._garlandSolve(h);
            }
            this.garlandPower = 1;
        }

        if (this.garlandLightWaveT > 0) {
            this.garlandLightWaveT += dt;
            if (this.garlandLightWaveT > 0.95) this.garlandLightWaveT = 0;
        }
        if (this.garlandBoost > 0) {
            this.garlandBoost = Math.max(0, this.garlandBoost - dt * 0.45);
        }

        if (this.garlandGrabbing && this.settings.topGarlandInteractive && !this.garlandBroken && !this.garlandRepairing) {
            this._checkGarlandBreak();
        }
        this._updateGarlandSparks(dt);
    }

    _strokeRopeSection(ctx, nodes, fromIdx, toIdx, broken) {
        if (toIdx - fromIdx < 1) return;
        ctx.beginPath();
        ctx.moveTo(nodes[fromIdx].x, nodes[fromIdx].y);
        for (let i = fromIdx + 1; i < toIdx; i++) {
            const xm = (nodes[i].x + nodes[i + 1].x) / 2;
            const ym = (nodes[i].y + nodes[i + 1].y) / 2;
            ctx.quadraticCurveTo(nodes[i].x, nodes[i].y, xm, ym);
        }
        ctx.lineTo(nodes[toIdx].x, nodes[toIdx].y);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.lineWidth = 3.4;
        ctx.strokeStyle = broken ? "rgba(42, 58, 82, 0.78)" : "rgba(34, 48, 70, 0.86)";
        ctx.stroke();

        ctx.lineWidth = 1.2;
        ctx.strokeStyle = broken ? "rgba(130, 160, 195, 0.38)" : "rgba(214, 238, 255, 0.58)";
        ctx.stroke();
    }

    _drawGarland() {
        const ctx = this.garlandCtx;
        if (!ctx || !this._isTopGarlandActive()) return;
        const w = this.garlandWidth;
        ctx.clearRect(0, 0, w, GARLAND_CANVAS_H);

        const nodes = this.garlandNodes;
        const totalSegs = nodes.length - 1;
        const palette = this._getGarlandPalette();
        const broken = this.garlandBroken;
        const repairing = this.garlandRepairing;
        const power = this._clamp(this.garlandPower != null ? this.garlandPower : 1, 0, 1);

        if (broken) {
            const b = this._clamp(this.garlandBreakLink, 0, nodes.length - 2);
            this._strokeRopeSection(ctx, nodes, 0, b + 1, true);
            this._strokeRopeSection(ctx, nodes, b + 1, nodes.length - 1, true);
        } else if (repairing) {
            const b = this._clamp(this.garlandBreakLink, 0, nodes.length - 2);
            this._strokeRopeSection(ctx, nodes, 0, b + 1, true);
            this._strokeRopeSection(ctx, nodes, b + 1, nodes.length - 1, true);
            const linkAlpha = this._smoothstep(0.15, 1, this._clamp(this.garlandRepairT, 0, 1));
            if (linkAlpha > 0.01) {
                ctx.save();
                ctx.globalAlpha = linkAlpha;
                this._strokeRopeSection(ctx, nodes, b, b + 1, false);
                ctx.restore();
            }
        } else {
            this._strokeRopeSection(ctx, nodes, 0, nodes.length - 1, false);
        }

        for (const bulb of this.garlandBulbs) {
            if (broken && bulb.segIndex === this.garlandBreakLink) continue;
            const a = nodes[bulb.segIndex];
            const b = nodes[bulb.segIndex + 1];
            if (!a || !b) continue;
            const wx = a.x + (b.x - a.x) * bulb.t;
            const wy = a.y + (b.y - a.y) * bulb.t;
            const bx = wx;
            const by = wy + 4.2;

            ctx.fillStyle = "rgba(30, 42, 60, 0.85)";
            ctx.beginPath();
            ctx.arc(wx, wy + 1.8, 2.1, 0, Math.PI * 2);
            ctx.fill();

            const col = palette[bulb.colorIndex % palette.length] || [255, 255, 255];
            const r = col[0], g = col[1], bl = col[2];

            if (power < 0.999) {
                ctx.save();
                ctx.globalAlpha = 1 - power;
                ctx.fillStyle = "rgba(78, 102, 130, 0.55)";
                ctx.beginPath();
                ctx.arc(bx, by, bulb.size * 0.88, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = "rgba(155, 190, 225, 0.35)";
                ctx.lineWidth = 0.8;
                ctx.stroke();
                ctx.restore();
            }

            if (power <= 0.01) continue;

            let flash = 0;
            if (this.garlandLightWaveT > 0 && !broken && !repairing) {
                const p = this.garlandLightWaveT / 0.78;
                const u = bulb.segIndex / Math.max(1, totalSegs - 1);
                flash = Math.max(0, 1 - Math.abs(u - p) * 3.0);
            }

            const tw = 0.72 + 0.28 * Math.sin(this.time * bulb.twinkleSpeed + bulb.phase);
            const boost = 1 + (this.garlandBoost || 0) * 0.85 + flash * 1.5;
            const litAlpha = Math.min(1, (0.58 + 0.42 * tw) * boost) * power;
            const glowR = (11 + tw * 5) * (0.7 + 0.3 * power + flash * 0.7 + (this.garlandBoost || 0) * 0.35);

            const grad = ctx.createRadialGradient(bx, by, 0, bx, by, glowR);
            grad.addColorStop(0, `rgba(${r},${g},${bl},${0.85 * litAlpha})`);
            grad.addColorStop(0.35, `rgba(${r},${g},${bl},${0.45 * litAlpha})`);
            grad.addColorStop(1, `rgba(${r},${g},${bl},0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(bx, by, glowR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(255,255,255,${Math.min(1, 0.86 * litAlpha + flash * 0.35 * power)})`;
            ctx.beginPath();
            ctx.arc(bx, by, bulb.size * (1 + flash * 0.25 * power), 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(${r},${g},${bl},${0.92 * litAlpha})`;
            ctx.beginPath();
            ctx.arc(bx, by, bulb.size * 0.74, 0, Math.PI * 2);
            ctx.fill();
        }

        if (broken || repairing) {
            const b = this._clamp(this.garlandBreakLink, 0, nodes.length - 2);
            const ends = [nodes[b], nodes[b + 1]];
            const fade = broken ? 1 : Math.max(0, 1 - this._clamp(this.garlandRepairT, 0, 1) * 1.6);
            if (fade > 0.01) {
                for (const end of ends) {
                    if (!end) continue;
                    const flicker = 0.5 + 0.5 * Math.sin(this.time * 30 + end.x);
                    const grad = ctx.createRadialGradient(end.x, end.y, 0, end.x, end.y, 12);
                    grad.addColorStop(0, `rgba(255, 245, 200, ${(0.75 + 0.25 * flicker) * fade})`);
                    grad.addColorStop(0.4, `rgba(255, 170, 90, ${0.4 * flicker * fade})`);
                    grad.addColorStop(1, "rgba(255, 150, 60, 0)");
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(end.x, end.y, 12, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        for (const p of this.garlandSparks) {
            const k = this._clamp(p.life / p.maxLife, 0, 1);
            ctx.globalAlpha = Math.min(1, k * 1.6);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // ================== Обработчики указателя ==================

    _handlePointerMove(e) {
        if (this._handleGarlandPointerMove(e)) return;

        if (!this._isDriftActive() || !this.visible || this.width <= 0 || this._isInOverlay(e.target)) return;
        const lx = e.clientX - this.driftLeft;
        const ly = e.clientY - (this.driftTop - ZONE_H);
        if (this.dragging) {
            this._updateRolling(lx, ly);
            return;
        }
        if (this._isChannelTarget(e.target) && !this._strictHit(lx, ly)) {
            this.hovering = false;
            this.wasHovering = false;
            return;
        }
        if (!this._hitTest(lx, ly, false)) {
            this.hovering = false;
            this.wasHovering = false;
            return;
        }
        if (this.wasHovering) {
            const px = this.lastHoverLocal.x;
            const py = this.lastHoverLocal.y;
            const dx = lx - px;
            const dy = ly - py;
            const dist = Math.hypot(dx, dy);
            const total = 0.04 + Math.min(dist / 36, 1) * 0.14;
            const steps = Math.min(14, Math.max(1, Math.ceil(dist / 8)));
            for (let s = 1; s <= steps; s++) {
                const k = s / steps;
                this._erodeAt(px + dx * k, py + dy * k, total / steps, "hover");
            }
        } else {
            this._erodeAt(lx, ly, 0.035, "hover");
        }
        this.lastHoverLocal = { x: lx, y: ly };
        this.hovering = true;
        this.wasHovering = true;
    }

    _createRoller(lx, ly) {
        return { x: lx, y: ly, prev: { x: lx, y: ly }, r: ROLLER_BASE_R, dist: 0, rot: 0, visible: true, fade: 1 };
    }

    _updateRolling(lx, ly) {
        if (!this.dragging || !this.pressStart) return;
        if (!this.pressMoved) {
            if (Math.hypot(lx - this.pressStart.x, ly - this.pressStart.y) < 6) return;
            this.pressMoved = true;
        }
        const cursorPad = Math.max(12, this.settings.cursorRadius * 0.6);
        const inZone = lx >= -cursorPad && lx <= this.width + cursorPad && ly >= -16 && ly <= ZONE_H + 8;
        if (!inZone) {
            this.rolling = false;
            if (this.roller) {
                this.roller.visible = false;
                this.roller.prev = null;
            }
            return;
        }
        const clampedX = this._clamp(lx, 0, this.width);
        const clampedY = this._clamp(ly, 0, ZONE_H);
        if (!this.roller) this.roller = this._createRoller(clampedX, clampedY);
        const rl = this.roller;
        const baseBrush = this.settings.cursorRadius;
        if (!rl.visible || !rl.prev) {
            rl.visible = true;
            rl.prev = { x: clampedX, y: clampedY };
            rl.x = clampedX;
            rl.y = clampedY;
            this.rolling = true;
            const sigma0 = this._clamp(Math.max(rl.r * 1.1, baseBrush * 0.85), 12, 36);
            const picked = this._erodeAt(clampedX, clampedY, 1.7 / sigma0, "roll", sigma0);
            rl.r = Math.min(ROLLER_MAX_R, rl.r + picked * 0.16);
            this._emitRollerSpray(clampedX, clampedY, 4);
            return;
        }
        const from = rl.prev;
        const dx = clampedX - from.x;
        const dy = clampedY - from.y;
        const dist = Math.hypot(dx, dy);
        this.rolling = true;
        if (dist < 0.5) {
            rl.x = clampedX;
            rl.y = clampedY;
            return;
        }
        const steps = Math.min(120, Math.max(1, Math.ceil(dist / 4)));
        const stepDist = dist / steps;
        for (let s = 1; s <= steps; s++) {
            const k = s / steps;
            const px = from.x + dx * k;
            const py = from.y + dy * k;
            const sigma = this._clamp(Math.max(rl.r * 1.1, baseBrush * 0.85), 12, 36);
            const picked = this._erodeAt(px, py, 1.7 / sigma, "roll", sigma);
            rl.r = Math.min(ROLLER_MAX_R, rl.r + stepDist * 0.028 + picked * 0.16);
            if (s % 3 === 0) this._emitRollerSpray(px, py, 1);
        }
        rl.dist += dist;
        rl.rot += (dx + dy * 0.25) / Math.max(5, rl.r);
        rl.x = clampedX;
        rl.y = clampedY;
        rl.prev = { x: clampedX, y: clampedY };
    }

    _emitRollerSpray(lx, ly, count) {
        if (!this.erosion || this.width <= 0) return;
        const x = this._clamp(lx, 0, this.width);
        const surf = ZONE_H - this._heightAt(x);
        const ox = this.driftLeft + x;
        const oy = this.driftTop - ZONE_H + this._clamp(surf + 4, 4, ZONE_H - 2);
        for (let i = 0; i < count; i++) this._emitWipeParticle(ox, oy);
    }

    _handlePointerDown(e) {
        if (this._handleGarlandPointerDown(e)) return;

        if (!this._isDriftActive() || !this.visible || this.width <= 0 || this._isInOverlay(e.target)) return;
        const lx = e.clientX - this.driftLeft;
        const ly = e.clientY - (this.driftTop - ZONE_H);
        if (e.pointerType === "mouse" && e.button === 2) {
            const restIndex = this._hitRestingBall(lx, ly);
            if (restIndex >= 0) {
                e.preventDefault();
                e.stopPropagation();
                this._removeRestingBall(restIndex);
                this._suppressContextUntil = performance.now() + 700;
                this._suppressClickUntil = performance.now() + 450;
                this.hovering = false;
                this.wasHovering = false;
                return;
            }
            const index = this._hitSnowmanBall(lx, ly);
            if (index < 0) return;
            e.preventDefault();
            e.stopPropagation();
            this._removeSnowmanBall(index);
            this._suppressContextUntil = performance.now() + 700;
            this._suppressClickUntil = performance.now() + 450;
            this.hovering = false;
            this.wasHovering = false;
            return;
        }
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (this._isChannelTarget(e.target) && !this._strictHit(lx, ly)) return;
        if (!this._hitTest(lx, ly, false)) return;
        e.preventDefault();
        e.stopPropagation();
        document.body?.classList.add("wsdw-snow-grabbing");
        this._suppressClickUntil = performance.now() + 800;
        this.dragging = true;
        this.rolling = false;
        this.pressMoved = false;
        this.pressStart = { x: lx, y: ly };
        this.hovering = false;
        this.wasHovering = false;
        this.lastHoverLocal = { x: lx, y: ly };
        this.roller = this._createRoller(lx, ly);
    }

    _handlePointerUp(e) {
        if (this._handleGarlandPointerUp(e)) return;

        if (!this.dragging) return;
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        document.body?.classList.remove("wsdw-snow-grabbing");
        const cancelled = Boolean(e && e.type === "pointercancel");
        const rl = this.roller;
        const moved = this.pressMoved && (!rl || rl.dist > 6);
        const start = this.pressStart;
        const isClick = !cancelled && !moved && Boolean(start) && this._hitTest(start.x, start.y, false);
        this.dragging = false;
        this.rolling = false;
        this.pressStart = null;
        this.pressMoved = false;
        this.hovering = false;
        this.wasHovering = false;
        if (start) this.lastHoverLocal = { x: start.x, y: start.y };
        if (isClick) {
            this.roller = null;
            if (start && !this.melting && this._pointOnSnowman(start.x, start.y)) {
                this._meltSnowman();
            } else {
                const restIndex = start ? this._hitRestingBall(start.x, start.y) : -1;
                if (restIndex >= 0) {
                    this._removeRestingBall(restIndex);
                } else if (start) {
                    this._erodeAt(start.x, start.y, 0.11, "click");
                }
            }
        } else {
            this.roller = null;
            if (rl && rl.visible && rl.dist > 2) this._releaseBall(rl);
        }
        this._suppressClickUntil = performance.now() + 450;
    }

    _handleClick(e) {
        if (performance.now() <= this._suppressClickUntil && (this.garlandGrabbing || e.clientY <= GARLAND_CANVAS_H + 60)) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }

        if (!this._isDriftActive() || !this.visible || this._isInOverlay(e.target)) return;
        const lx = e.clientX - this.driftLeft;
        const ly = e.clientY - (this.driftTop - ZONE_H);
        if (this._isChannelTarget(e.target) && !this._strictHit(lx, ly)) return;
        if (this.dragging || performance.now() <= this._suppressClickUntil || this._hitTest(lx, ly, true)) {
            e.preventDefault();
            e.stopPropagation();
        }
    }

    _cancelPointerInteraction() {
        document.body?.classList.remove("wsdw-snow-grabbing");
        this.dragging = false;
        this.rolling = false;
        this.pressStart = null;
        this.pressMoved = false;
        this.roller = null;
        this.hovering = false;
        this.wasHovering = false;
        this._garlandCancelGrab();
    }

    _hitSnowmanBall(lx, ly) {
        if (this.snowmanStage <= 0 || this.melting) return -1;
        const g = this._snowmanGeometry();
        const count = g.balls.length;
        for (let i = count - 1; i >= 0; i--) {
            const b = g.balls[i];
            const dx = lx - b.x;
            const dy = ly - b.y;
            const rr = b.r + 2.5;
            if (dx * dx + dy * dy <= rr * rr) return i;
        }
        return -1;
    }

    _hitRestingBall(lx, ly) {
        for (let i = this.snowBalls.length - 1; i >= 0; i--) {
            const b = this.snowBalls[i];
            const by = this._restingY(b.x, b.r);
            const dx = lx - b.x;
            const dy = ly - by;
            const rr = b.r + 2.5;
            if (dx * dx + dy * dy <= rr * rr) return i;
        }
        return -1;
    }

    _removeRestingBall(index) {
        if (index < 0 || index >= this.snowBalls.length) return false;
        const b = this.snowBalls.splice(index, 1)[0];
        const baseX = this.driftLeft;
        const baseY = this.driftTop - ZONE_H;
        const cy = this._restingY(b.x, b.r);
        for (let k = 0; k < 10; k++) {
            const ang = Math.random() * Math.PI * 2;
            const rad = Math.sqrt(Math.random()) * b.r * 0.85;
            this._emitWipeParticle(baseX + b.x + Math.cos(ang) * rad, baseY + cy + Math.sin(ang) * rad);
        }
        return true;
    }

    _removeSnowmanBall(index) {
        if (this.melting || this.snowmanStage <= 0) return false;
        const g = this._snowmanGeometry();
        const count = g.balls.length;
        if (index < 0 || index >= count) return false;
        const removed = g.balls.slice(index, count);
        const baseX = this.driftLeft;
        const baseY = this.driftTop - ZONE_H;
        for (const b of removed) {
            for (let k = 0; k < 7; k++) {
                const ang = Math.random() * Math.PI * 2;
                const rad = Math.sqrt(Math.random()) * b.r * 0.8;
                this._emitWipeParticle(baseX + b.x + Math.cos(ang) * rad, baseY + b.y + Math.sin(ang) * rad);
            }
        }
        this.snowmanStage = index;
        this.popT = 1;
        this.puddleT = 0;
        if (this.snowmanStage <= 0) {
            this.snowmanStage = 0;
            this.snowmanBaseX = null;
        }
        return true;
    }

    _handleContextMenu(e) {
        if (!this._isDriftActive() || !this.visible || this.width <= 0 || this._isInOverlay(e.target)) return;
        const now = performance.now();
        if (now <= this._suppressContextUntil) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        const lx = e.clientX - this.driftLeft;
        const ly = e.clientY - (this.driftTop - ZONE_H);
        const restIndex = this._hitRestingBall(lx, ly);
        if (restIndex >= 0) {
            e.preventDefault();
            e.stopPropagation();
            this._removeRestingBall(restIndex);
            this._suppressContextUntil = now + 700;
            return;
        }
        const index = this._hitSnowmanBall(lx, ly);
        if (index < 0) return;
        e.preventDefault();
        e.stopPropagation();
        this._removeSnowmanBall(index);
        this._suppressContextUntil = now + 700;
    }

    _handleResize() {
        this._resizeSnowCanvas();
        try { this._resizeGarlandCanvas(); } catch (err) { console.error("[WinterSnowdrift] garland resize error:", err); }
        this._refreshAnchor();
    }

    _hitTest(lx, ly, generous) {
        if (!this._isDriftActive() || !this.visible || this.width <= 0) return false;
        const cursorPad = Math.max(8, this.settings.cursorRadius * 0.45);
        const padX = generous ? cursorPad + 8 : cursorPad;
        if (lx < -padX || lx > this.width + padX) return false;
        if (ly < -14 || ly > ZONE_H + 4) return false;
        const x = this._clamp(lx, 0, this.width);
        const h = this._heightAt(x);
        const reach = (generous ? 24 : 12) + this.settings.cursorRadius * 0.35;
        if (ly >= ZONE_H - h - reach && ly <= ZONE_H + 4) return true;
        if (this.snowmanStage > 0) {
            const g = this._snowmanGeometry();
            const count = g.balls.length;
            for (let i = 0; i < count; i++) {
                const b = g.balls[i];
                const dx = lx - b.x;
                const dy = ly - b.y;
                const rr = b.r + 8 + this.settings.cursorRadius * 0.25;
                if (dx * dx + dy * dy <= rr * rr) return true;
            }
        }
        for (const b of this.snowBalls) {
            const by = this._restingY(b.x, b.r);
            const dx = lx - b.x;
            const dy = ly - by;
            const rr = b.r + 7 + this.settings.cursorRadius * 0.25;
            if (dx * dx + dy * dy <= rr * rr) return true;
        }
        return false;
    }

    _heightAt(x) {
        if (!this.heights || this.width <= 0) return 0;
        const n = this.heights.length;
        const f = (this._clamp(x, 0, this.width) / this.width) * (n - 1);
        const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
        const k = f - i;
        return this.heights[i] * (1 - k) + this.heights[i + 1] * k;
    }

    _currentHeightAt(x) {
        if (!this.erosion || this.width <= 0) return 0;
        const n = this.erosion.length;
        const f = (this._clamp(x, 0, this.width) / this.width) * (n - 1);
        const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
        const k = f - i;
        const x0 = (i / (n - 1)) * this.width;
        const x1 = ((i + 1) / (n - 1)) * this.width;
        const h0 = this._targetHeightAt(x0) * (1 - this.erosion[i]);
        const h1 = this._targetHeightAt(x1) * (1 - this.erosion[i + 1]);
        return h0 * (1 - k) + h1 * k;
    }

    _restingY(x, r) {
        return ZONE_H - this._currentHeightAt(x) + 3 - r;
    }

    _updateDrift(dt) {
        const regrowMult = this.settings.regrowSpeed;
        this.accumulation = Math.min(1, this.accumulation + dt * 0.022 * Math.max(0.2, regrowMult));
        const regrow = dt * 0.026 * regrowMult;
        if (this.erosion && regrow > 0) {
            for (let i = 0; i < this.erosion.length; i++) {
                if (this.erosion[i] > 0) this.erosion[i] = Math.max(0, this.erosion[i] - regrow);
            }
        }
        if (this.hovering && !this.dragging && this.visible) {
            const { x, y } = this.lastHoverLocal;
            if (this._hitTest(x, y, false)) {
                this._erodeAt(x, y, 1.05 * dt, "hover");
            } else {
                this.hovering = false;
                this.wasHovering = false;
            }
        }
        if (this.popT < 1) this.popT = Math.min(1, this.popT + dt / 0.34);
        if (this.melting) {
            this.meltT -= dt / 0.6;
            this.meltEmit += dt;
            if (this.meltEmit >= 0.045) {
                this.meltEmit = 0;
                this._emitMeltDrop();
            }
            if (this.meltT <= 0) {
                this.meltT = 0;
                this.melting = false;
                this.snowmanStage = 0;
                this.puddleT = 1;
            }
        }
        if (this.puddleT > 0) {
            this.puddleT = Math.max(0, this.puddleT - dt / 1.6);
            if (this.puddleT === 0 && this.snowmanStage === 0) this.snowmanBaseX = null;
        }
    }

    _erodeAt(lx, ly, amount, mode, radius) {
        if (!this.erosion || amount <= 0 || this.width <= 0) return 0;
        const w = this.width;
        const n = this.erosion.length;
        const x = this._clamp(lx, 0, w);
        const baseRadius = this.settings.cursorRadius;
        const sigma = mode === "roll" ? (radius || baseRadius) : mode === "click" ? baseRadius * 1.15 : baseRadius;
        const reach = sigma * 2.5;
        const step = w / (n - 1);
        const i0 = Math.max(0, Math.floor((x - reach) / step));
        const i1 = Math.min(n - 1, Math.ceil((x + reach) / step));
        let sum = 0;
        for (let i = i0; i <= i1; i++) {
            const sx = i * step;
            const dx = sx - x;
            const weight = Math.exp(-0.5 * Math.pow(dx / sigma, 2));
            if (weight < 0.01) continue;
            const old = this.erosion[i];
            const next = Math.min(0.94, old + amount * weight);
            if (next > old) {
                sum += next - old;
                this.erosion[i] = next;
            }
        }
        if (sum > 0.0005) {
            const factor = mode === "click" ? 28 : mode === "roll" ? 5 : 13;
            let count = Math.floor(sum * factor + Math.random());
            if (mode === "click" && count < 2) count = 2;
            const ox = this.driftLeft + x;
            const oy = this.driftTop - ZONE_H + this._clamp(ly, 0, ZONE_H);
            for (let k = 0; k < count; k++) this._emitWipeParticle(ox, oy);
        }
        return sum;
    }

    _pointOnSnowman(lx, ly) {
        if (this.snowmanStage <= 0) return false;
        const g = this._snowmanGeometry();
        const count = g.balls.length;
        for (let i = 0; i < count; i++) {
            const b = g.balls[i];
            const dx = lx - b.x;
            const dy = ly - b.y;
            const rr = b.r + 8 + this.settings.cursorRadius * 0.2;
            if (dx * dx + dy * dy <= rr * rr) return true;
        }
        return false;
    }

    _releaseBall(rl) {
        const w = this.width;
        if (w <= 0) return;
        const pos = this._rollerCenter(rl);
        const x = this._clamp(pos.x, 8, Math.max(8, w - 8));
        const r = this._clamp(rl.r, ROLLER_BASE_R, ROLLER_MAX_R);
        const y = pos.y;
        const snapBonus = this.settings.cursorRadius * 0.35;
        if (!this.melting) {
            if (this.snowmanStage >= 1 && this.snowmanStage < MAX_SNOWMAN_BALLS) {
                const g = this._snowmanGeometry();
                const count = g.balls.length;
                for (let i = count - 1; i >= 0; i--) {
                    const b = g.balls[i];
                    const dx = x - b.x;
                    const dy = y - b.y;
                    const reach = b.r + r * 0.6 + 20 + snapBonus;
                    if (dx * dx + dy * dy <= reach * reach) {
                        this.snowmanStage += 1;
                        this.popT = 0;
                        this.puddleT = 0;
                        this._emitSculptBurst(this.snowmanBaseX);
                        return;
                    }
                }
            }
            if (this.snowmanStage === 0 && this.snowBalls.length > 0) {
                let best = -1;
                let bestDist = Infinity;
                for (let i = 0; i < this.snowBalls.length; i++) {
                    const b = this.snowBalls[i];
                    const by = this._restingY(b.x, b.r);
                    const dx = x - b.x;
                    const dy = y - by;
                    const dist = Math.hypot(dx, dy);
                    const reach = b.r + r * 0.55 + 18 + snapBonus;
                    if (dist <= reach && dist < bestDist) {
                        bestDist = dist;
                        best = i;
                    }
                }
                if (best >= 0) {
                    const target = this.snowBalls.splice(best, 1)[0];
                    const bx = this._clamp(target.x, 38, Math.max(38, w - 42));
                    const surf = ZONE_H - this._targetHeightAt(bx);
                    const maxBase = Math.max(9, (surf + 1) / 4.74);
                    const baseR = Math.max(9, Math.min(Math.max(target.r, 13), maxBase));
                    this.snowmanBaseX = bx;
                    this.snowmanScale = baseR / 18;
                    this.snowmanStage = 2;
                    this.popT = 0;
                    this.puddleT = 0;
                    this._emitSculptBurst(bx);
                    return;
                }
            }
        }
        if (!this._canPlaceRestingBall(x, r)) return;
        this.snowBalls.push({ x, r, rot: rl.rot });
    }

    _canPlaceRestingBall(x, r) {
        if (this.snowBalls.length >= MAX_RESTING_BALLS) return false;
        for (const b of this.snowBalls) {
            if (Math.abs(x - b.x) < (r + b.r) * 0.95 + BALL_MIN_GAP) return false;
        }
        if (this.snowmanStage >= 1) {
            const g = this._snowmanGeometry();
            const count = g.balls.length;
            for (let i = 0; i < count; i++) {
                const b = g.balls[i];
                if (Math.abs(x - b.x) < (r + b.r) * 0.95 + BALL_MIN_GAP) return false;
            }
        }
        return true;
    }

    _meltSnowman() {
        if (this.melting || this.snowmanStage <= 0) return;
        if (this.snowmanBaseX == null) this.snowmanBaseX = this._snowmanX();
        this._emitSculptBurst(this.snowmanBaseX);
        this.melting = true;
        this.meltT = 1;
        this.meltEmit = 0;
        this._emitMeltDrop();
        this._emitMeltDrop();
    }

    _emitWipeParticle(x, y) {
        if (this.spray.length >= 560) return;
        const life = 0.45 + Math.random() * 0.55;
        this.spray.push({
            x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 6 - 2,
            vx: (Math.random() - 0.5) * 72, vy: -20 - Math.random() * 72,
            g: 210 + Math.random() * 60, drag: 1.1, size: 1.0 + Math.random() * 2.0,
            life, maxLife: life, color: Math.random() < 0.3 ? "200,226,255" : "255,255,255"
        });
    }

    _emitSculptBurst(cx) {
        if (!this.erosion || this.width <= 0) return;
        const sx = cx != null ? cx : (this.snowmanBaseX != null ? this.snowmanBaseX : this._snowmanX());
        const sy = ZONE_H - this._currentHeightAt(sx);
        const ox = this.driftLeft + sx;
        const oy = this.driftTop - ZONE_H + sy - 4;
        for (let i = 0; i < 16; i++) {
            if (this.spray.length >= 560) break;
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
            const speed = 34 + Math.random() * 82;
            const life = 0.45 + Math.random() * 0.5;
            this.spray.push({
                x: ox + (Math.random() - 0.5) * 14, y: oy + (Math.random() - 0.5) * 6,
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 8,
                g: 225, drag: 1.0, size: 1.1 + Math.random() * 1.8,
                life, maxLife: life, color: Math.random() < 0.35 ? "208,230,255" : "255,255,255"
            });
        }
    }

    _emitMeltDrop() {
        if (!this.erosion || this.width <= 0 || this.spray.length >= 560) return;
        const g = this._snowmanGeometry();
        const count = Math.max(1, g.balls.length);
        const ball = g.balls[Math.floor(Math.random() * count)] || g.balls[0];
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * ball.r * 0.85;
        const squash = Math.max(0.2, this.meltT || 0.4);
        const life = 0.5 + Math.random() * 0.45;
        this.spray.push({
            x: this.driftLeft + ball.x + Math.cos(angle) * rad,
            y: this.driftTop - ZONE_H + ball.y + Math.sin(angle) * rad * squash,
            vx: (Math.random() - 0.5) * 42, vy: 8 + Math.random() * 34,
            g: 300, drag: 0.6, size: 1.1 + Math.random() * 1.9,
            life, maxLife: life, color: Math.random() < 0.55 ? "165,212,255" : "215,236,255"
        });
    }

    _updateSpray(dt) {
        const arr = this.spray;
        for (let i = arr.length - 1; i >= 0; i--) {
            const p = arr[i];
            p.life -= dt;
            if (p.life <= 0) {
                arr.splice(i, 1);
                continue;
            }
            p.vy += p.g * dt;
            p.vx *= Math.exp(-p.drag * dt);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    _snowmanX() {
        return Math.max(64, this.width - 40);
    }

    _targetHeightAt(x) {
        if (!this.settings.driftEnabled || this.settings.driftHeight <= 0) return 0;
        const w = this.width || 1;
        const t = this._clamp(x / w, 0, 1);
        const wave = 0.82 + 0.12 * Math.sin(t * 7.4 + 0.35) + 0.06 * Math.sin(t * 15.3 + 1.15);
        const base = 25 * Math.max(0.16, wave);
        const edge = this._smoothstep(0, 0.045, t) * (1 - this._smoothstep(0.955, 1, t));
        const growth = (0.70 + 0.30 * this.accumulation) * this.settings.driftHeight;
        return Math.min(ZONE_H - 12, base * edge * growth);
    }

    _computeHeights() {
        const n = this.heights.length;
        const w = this.width;
        for (let i = 0; i < n; i++) {
            const x = (i / (n - 1)) * w;
            this.heights[i] = Math.max(0, this._targetHeightAt(x) * (1 - this.erosion[i]));
        }
    }

    _traceSurface(ctx, heights, width, baseY) {
        const n = heights.length;
        const px = (i) => (i / (n - 1)) * width;
        const py = (i) => baseY - heights[i];
        ctx.beginPath();
        ctx.moveTo(px(0), py(0));
        for (let i = 1; i < n - 1; i++) {
            const xc = (px(i) + px(i + 1)) / 2;
            const yc = (py(i) + py(i + 1)) / 2;
            ctx.quadraticCurveTo(px(i), py(i), xc, yc);
        }
        ctx.quadraticCurveTo(px(n - 1), py(n - 1), width, py(n - 1));
    }

    _traceBody(ctx, heights, width, baseY) {
        this._traceSurface(ctx, heights, width, baseY);
        ctx.lineTo(width, baseY);
        ctx.lineTo(0, baseY);
        ctx.closePath();
    }

    _snowmanGeometry() {
        const sx = this.snowmanBaseX != null ? this.snowmanBaseX : this._snowmanX();
        const surf = ZONE_H - this._currentHeightAt(sx);
        const count = Math.max(1, Math.min(MAX_SNOWMAN_BALLS, this.snowmanStage || 1));
        const r0 = 18 * (this.snowmanScale || 1);
        const ratios = [1, 0.74, 0.58, 0.46, 0.38, 0.32, 0.27, 0.23, 0.20];
        const balls = [];
        let prevY = surf + 3;
        let prevR = 0;
        for (let i = 0; i < count; i++) {
            const r = r0 * (ratios[i] || Math.max(0.16, 0.46 * Math.pow(0.82, i - 3)));
            const y = i === 0 ? surf + 3 - r : prevY - (prevR + r) * 0.8;
            balls.push({ x: sx, y, r });
            prevY = y;
            prevR = r;
        }
        return { sx, surf, anchorY: surf + 3, balls };
    }

    _drawDrift() {
        const ctx = this.driftCtx;
        if (!ctx || this.width <= 0 || !this.erosion) return;
        const w = this.width;
        const baseY = ZONE_H;
        ctx.clearRect(0, 0, w, ZONE_H);
        if (!this._isDriftActive()) return;
        this._computeHeights();
        const h = this.heights;

        ctx.save();
        ctx.shadowColor = "rgba(2,8,20,0.42)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = "#f4f9ff";
        this._traceBody(ctx, h, w, baseY);
        ctx.fill();
        ctx.restore();

        const grad = ctx.createLinearGradient(0, baseY - 64, 0, baseY);
        grad.addColorStop(0.00, "#ffffff");
        grad.addColorStop(0.42, "#f9fcff");
        grad.addColorStop(0.78, "#e9f3fd");
        grad.addColorStop(1.00, "#d3e4f6");
        ctx.fillStyle = grad;
        this._traceBody(ctx, h, w, baseY);
        ctx.fill();

        const shade = ctx.createLinearGradient(0, baseY - 34, 0, baseY);
        shade.addColorStop(0, "rgba(102,143,196,0)");
        shade.addColorStop(1, "rgba(86,124,180,0.30)");
        ctx.fillStyle = shade;
        this._traceBody(ctx, h, w, baseY);
        ctx.fill();

        ctx.save();
        this._traceSurface(ctx, h, w, baseY);
        ctx.strokeStyle = "rgba(255,255,255,0.96)";
        ctx.lineWidth = 1.6;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();

        ctx.save();
        for (const sp of this.sparkles) {
            const x = sp.t * w;
            const hh = this._heightAt(x);
            if (hh < 10) continue;
            const y = baseY - hh + 3 + sp.u * (hh - 3);
            const tw = 0.5 + 0.5 * Math.sin(this.time * sp.speed + sp.phase);
            const r = sp.size * (0.72 + 0.28 * tw);
            ctx.globalAlpha = sp.alpha * (0.35 + 0.65 * tw);
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        this._drawRestingBalls(ctx);
        this._drawSnowman(ctx);
        this._drawRollerBall(ctx);
    }

    _drawRestingBalls(ctx) {
        if (!this.snowBalls.length) return;
        for (const b of this.snowBalls) {
            const r = b.r;
            const y = this._restingY(b.x, r);
            if (y > ZONE_H + r + 4) continue;
            ctx.save();
            ctx.fillStyle = "rgba(64,102,156,0.24)";
            ctx.beginPath();
            ctx.ellipse(b.x, Math.min(ZONE_H - 0.5, y + r * 0.86), r * 0.88, Math.max(2.2, r * 0.24), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            this._drawSnowBall(ctx, b.x, y, r, 1);
            this._drawBallTexture(ctx, b.x, y, r, b.rot || 0);
        }
    }

    _drawBallTexture(ctx, x, y, r, rot) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = "rgba(128,166,211,0.34)";
        const specks = [[-0.46, -0.10, 0.10], [0.26, -0.44, 0.085], [0.38, 0.28, 0.115], [-0.18, 0.46, 0.08], [0.04, 0.05, 0.065], [-0.04, -0.56, 0.07]];
        for (const [px, py, pr] of specks) {
            ctx.beginPath();
            ctx.ellipse(px * r, py * r, pr * r, pr * r * 0.7, px * 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    _drawSnowBall(ctx, cx, cy, r, scale) {
        if (scale <= 0.001) return;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.08, 0, 0, r * 1.05);
        grad.addColorStop(0.00, "#ffffff");
        grad.addColorStop(0.52, "#fafdff");
        grad.addColorStop(0.84, "#e5f0fb");
        grad.addColorStop(1.00, "#bcd3eb");
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = "rgba(145,177,214,0.55)";
        ctx.stroke();
        ctx.restore();
    }

    _drawTwigArms(ctx, g) {
        const m = g.balls[Math.min(2, g.balls.length - 1)];
        if (!m) return;
        const r = m.r;
        ctx.save();
        ctx.strokeStyle = "#5c3d2a";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(m.x - r * 0.82, m.y + 1.0);
        ctx.quadraticCurveTo(m.x - r - 7, m.y - 2.5, m.x - r - 17, m.y - 8.5);
        ctx.moveTo(m.x + r * 0.82, m.y + 1.0);
        ctx.quadraticCurveTo(m.x + r + 7, m.y - 2.5, m.x + r + 16, m.y - 8.0);
        ctx.stroke();
        ctx.restore();
    }

    _drawSnowmanFace(ctx, g) {
        const h = g.balls[g.balls.length - 1];
        if (!h) return;
        const r = h.r;
        const f = Math.max(0.72, r / 8.7);
        ctx.save();
        ctx.fillStyle = "#26313f";
        for (const ex of [-r * 0.42, -r * 0.10]) {
            ctx.beginPath();
            ctx.arc(h.x + ex, h.y - r * 0.16, 1.3 * f, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = "#ff8a2a";
        ctx.beginPath();
        ctx.moveTo(h.x - r * 0.34, h.y + r * 0.04);
        ctx.lineTo(h.x - r * 2.05, h.y + r * 0.30);
        ctx.lineTo(h.x - r * 0.30, h.y + r * 0.40);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    _drawSnowmanButtons(ctx, g, stage) {
        const topIndex = stage >= 4 ? g.balls.length - 1 : g.balls.length;
        ctx.save();
        ctx.fillStyle = "#2a3544";
        for (let i = 1; i < topIndex; i++) {
            const b = g.balls[i];
            if (!b) continue;
            const s = Math.max(0.75, b.r / 11);
            const pts = [
                [b.x, b.y - b.r * 0.15, 1.45 * s],
                [b.x, b.y + b.r * 0.30, 1.40 * s]
            ];
            for (const [px, py, pr] of pts) {
                ctx.beginPath();
                ctx.arc(px, py, pr, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    _rollerCenter(rl) {
        const r = rl.r;
        const x = this._clamp(rl.x, 0, this.width);
        const surf = ZONE_H - this._heightAt(x);
        const followY = rl.y - r * 0.28;
        const restY = surf + 5 - r;
        return { x: rl.x, y: Math.min(followY, restY), surf };
    }

    _drawRollerBall(ctx) {
        const rl = this.roller;
        if (!rl || !rl.visible) return;
        const fade = this.dragging ? 1 : this._clamp(rl.fade, 0, 1);
        if (fade <= 0.01) return;
        const pos = this._rollerCenter(rl);
        const r = rl.r * (0.84 + 0.16 * fade);
        ctx.save();
        ctx.globalAlpha = fade;
        this._drawSnowBall(ctx, pos.x, pos.y, r, 1);
        this._drawBallTexture(ctx, pos.x, pos.y, r, rl.rot);
        ctx.restore();
    }

    _drawSnowman(ctx) {
        if (this.snowmanStage <= 0 && this.puddleT <= 0) return;
        const g = this._snowmanGeometry();
        if (this.puddleT > 0) {
            const k = this._clamp(this.puddleT, 0, 1);
            ctx.save();
            ctx.globalAlpha = Math.min(1, k) * 0.58;
            ctx.fillStyle = "rgba(150,205,255,0.75)";
            ctx.beginPath();
            ctx.ellipse(g.sx, g.surf + 4.5, 24 + (1 - k) * 15, 4.6 + (1 - k) * 1.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        if (this.snowmanStage <= 0) return;
        const stage = Math.min(MAX_SNOWMAN_BALLS, this.snowmanStage);
        const pop = this._easeOutBack(this._clamp(this.popT, 0, 1));
        let alpha = 1, scaleX = 1, scaleY = 1;
        if (this.melting) {
            const m = this._clamp(this.meltT, 0, 1);
            scaleY = Math.max(0.06, m);
            scaleX = 1 + (1 - m) * 0.34;
            alpha = Math.min(1, m * 1.55);
        }
        ctx.save();
        ctx.translate(g.sx, g.anchorY);
        ctx.scale(scaleX, scaleY);
        ctx.translate(-g.sx, -g.anchorY);
        ctx.globalAlpha = alpha;
        const ballScale = (index) => (index === stage - 1 ? pop : 1);
        for (let i = 0; i < stage; i++) {
            const b = g.balls[i];
            if (!b) break;
            if (i === 2 && stage >= 3) this._drawTwigArms(ctx, g);
            this._drawSnowBall(ctx, b.x, b.y, b.r, ballScale(i));
        }
        if (stage >= 4) this._drawSnowmanFace(ctx, g);
        if (stage >= 2) this._drawSnowmanButtons(ctx, g, stage);
        ctx.restore();
    }

    _resizeSnowCanvas() {
        if (!this.snowCanvas || !this.snowCtx) return;
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.snowCanvas.width = Math.round(w * dpr);
        this.snowCanvas.height = Math.round(h * dpr);
        this.snowWidth = w;
        this.snowHeight = h;
        this.snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this._syncSnowCount();
    }

    _syncSnowCount() {
        if (!this.snowWidth || !this.snowHeight) return;
        if (!this.settings.snowEnabled) {
            this.flakes.length = 0;
            return;
        }
        const target = DENSITY_COUNTS[this.settings.snowDensity] || 110;
        while (this.flakes.length < target) this.flakes.push(this._createFlake(true));
        if (this.flakes.length > target) this.flakes.length = target;
    }

    _createFlake(randomY) {
        const roll = Math.random();
        let layer = 0, r = 2.2 + Math.random() * 1.8, speed = 22 + Math.random() * 16, swayAmp = 6 + Math.random() * 8, alpha = 0.35 + Math.random() * 0.25, isCrystal = false;
        if (roll >= 0.48 && roll < 0.82) {
            layer = 1; r = 4.2 + Math.random() * 2.4; speed = 40 + Math.random() * 24; swayAmp = 10 + Math.random() * 10; alpha = 0.55 + Math.random() * 0.25; isCrystal = Math.random() < 0.5;
        } else if (roll >= 0.82) {
            layer = 2; r = 7.0 + Math.random() * 4.2; speed = 65 + Math.random() * 32; swayAmp = 15 + Math.random() * 14; alpha = 0.70 + Math.random() * 0.25; isCrystal = true;
        }
        return {
            baseX: Math.random() * this.snowWidth, y: randomY ? Math.random() * this.snowHeight : -24 - Math.random() * 24,
            layer, r, speed, swayAmp, swaySpeed: 0.6 + Math.random() * 1.1, phase: Math.random() * Math.PI * 2, phase2: Math.random() * Math.PI * 2,
            alpha, angle: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 1.3, twinklePhase: Math.random() * Math.PI * 2,
            twinkleSpeed: 1.5 + Math.random() * 1.7, variant: Math.floor(Math.random() * 3), isCrystal
        };
    }

    _drawSnowfall(dt) {
        const ctx = this.snowCtx;
        if (!ctx || !this.snowWidth || !this.snowHeight) return;
        const w = this.snowWidth, h = this.snowHeight, t = this.time, span = w + 60;
        ctx.clearRect(0, 0, w, h);
        if (this.settings.snowEnabled && this.flakes.length) {
            const speedMul = SPEED_MULTIPLIERS[this.settings.snowSpeed] || 1.0;
            const windBase = WIND_STRENGTHS[this.settings.snowWind] || 0;
            const sizeMul = SIZE_MULTIPLIERS[this.settings.snowSize] || 1.0;
            const opacityMul = OPACITY_MULTIPLIERS[this.settings.snowOpacity] || 1.0;
            const style = this.settings.snowStyle;
            const windGust = windBase > 0 ? windBase * (0.65 + 0.35 * Math.sin(t * 0.45) + 0.15 * Math.sin(t * 1.15)) : 0;
            const topFade = h * 0.07, botStart = h * 0.88, botLen = Math.max(1, h - botStart);
            for (const p of this.flakes) {
                const layerWind = windGust * (0.42 + 0.34 * p.layer);
                const sway = (Math.sin(t * p.swaySpeed + p.phase) + 0.42 * Math.sin(t * p.swaySpeed * 1.7 + p.phase2)) * p.swayAmp;
                p.y += p.speed * speedMul * dt;
                p.baseX += (layerWind + sway * 0.45) * dt;
                p.angle += p.spin * dt;
                if (p.y > h + 28) { p.y = -20 - Math.random() * 18; p.baseX = Math.random() * span - 30; }
                if (p.baseX > w + 30) p.baseX -= span; else if (p.baseX < -30) p.baseX += span;
                let edgeFactor = 1;
                if (p.y < topFade) edgeFactor = Math.max(0, p.y / topFade);
                else if (p.y > botStart) edgeFactor = Math.max(0, 1 - (p.y - botStart) / botLen);
                const shimmer = 0.86 + 0.14 * Math.sin(t * p.twinkleSpeed + p.twinklePhase);
                const alpha = this._clamp(p.alpha * edgeFactor * shimmer * opacityMul, 0, 1);
                if (alpha <= 0.015) continue;
                const useCrystal = (style === "crystals" && p.layer >= 1) || (style === "mixed" && p.isCrystal);
                ctx.globalAlpha = alpha;
                if (useCrystal && this.sprites.crystals) {
                    const size = p.r * 2.7 * sizeMul;
                    ctx.save();
                    ctx.translate(p.baseX, p.y);
                    ctx.rotate(p.angle);
                    ctx.drawImage(this.sprites.crystals[p.variant], -size / 2, -size / 2, size, size);
                    ctx.restore();
                } else {
                    const sprite = (style === "bokeh" && p.layer >= 1) ? this.sprites.bokeh : this.sprites.grain;
                    const size = p.r * (p.layer >= 1 ? 2.5 : 1.9) * sizeMul;
                    if (sprite) ctx.drawImage(sprite, p.baseX - size / 2, p.y - size / 2, size, size);
                }
            }
        }
        if (this.spray.length) {
            for (const p of this.spray) {
                const k = this._clamp(p.life / p.maxLife, 0, 1);
                ctx.globalAlpha = Math.min(1, k * 1.7) * 0.9;
                ctx.fillStyle = `rgb(${p.color})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * (0.55 + 0.45 * k), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
    }

    _tick(now) {
        if (!this.running) return;
        this._raf = requestAnimationFrame(this._boundFrame);
        let dt = (now - this._lastTime) / 1000;
        this._lastTime = now;
        if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
        if (dt > 0.05) dt = 0.05;
        this.time += dt;

        this._updateAnchor(now);
        if (this.visible && this._isDriftActive()) {
            this._updateDrift(dt);
            this._drawDrift();
        }
        this._updateSpray(dt);
        this._drawSnowfall(dt);

        try {
            if (this.settings.topGarlandEnabled && this.garlandCanvas && (!Array.isArray(this.garlandNodes) || this.garlandNodes.length < 2)) {
                this._resizeGarlandCanvas();
            }
            this._updateGarland(dt);
            if (this._isTopGarlandActive()) {
                this._drawGarland();
            }
        } catch (err) {
            console.error("[WinterSnowdrift] garland error:", err);
        }
    }

    _clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
    _fract(v) { return v - Math.floor(v); }
    _smoothstep(a, b, x) { const t = this._clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
    _easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1, u = this._clamp(t, 0, 1) - 1; return 1 + c3 * u * u * u + c1 * u * u; }
};
