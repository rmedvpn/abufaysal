const SiteTopBarIcons = {
    back: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
    member: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    home: '<path d="m3 10 9-7 9 7v11H3z"/><path d="M9 21v-8h6v8"/>',
    notifications: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 1 1 16.1-3.8Z"/>',
    faq: '<path d="M9.1 9a3 3 0 1 1 5.8 1c-.7 1.4-2.9 1.7-2.9 4m0 4h.01"/>'
};

const SiteTopBarButtons = {
    member: {
        title: "אזור אישי",
        action: function (bar) {
            if (bar.dataset.signedIn === "true") {
                sbload("BottomUp", "Caller?p1=MemberInfo");
            } else {
                location.assign(bar.dataset.loginUrl);
            }
        }
    },
    notifications: {
        title: "מעקב ועדכונים",
        action: function (bar) {
            if (bar.dataset.signedIn === "true") {
                sbload("MainSb", "Caller?p1=OrderUpdates");
            } else {
                location.assign(bar.dataset.loginUrl);
            }
        }
    },
    contact: {
        title: "יצירת קשר",
        action: function (bar) {
            sbload(GetStorefrontChildSidebar() || "MainSb", bar.dataset.homeUrl.replace(/\/?$/, "/") + "Contact");
        }
    },
    home: { title: "דף הבית", action: function (bar) { location.assign(bar.dataset.homeUrl); } },
    back: { title: "חזרה", action: function () { if (!CloseProductReviews() && !CloseProductStrainInfo() && !CloseBundleProductInfo() && !CloseCatalogBundle()) ControlButton(); } }
};

const SiteTopBarConfig = {
    default: { right: ["member"], center: [], left: ["home"] },
    home: { right: [], center: [], left: ["notifications"] },
    "thank-you": { right: [], center: [], left: [] },
    checkout: { right: ["back"], center: [], left: [] },
    backWithContact: { right: ["back"], center: [], left: ["contact"] },
    custom: { right: ["back"], center: [], left: ["contact"] },
    builder: { right: ["back"], center: [], left: ["notifications"] },
    StorefrontSb: { right: ["back"], center: [], left: ["notifications"] },
    feedback: { right: ["back"], center: [], left: [] },
    sidebar: { right: ["back"], center: [], left: ["home"] }
};

const SiteBottomBarConfig = {
    default: {
        title: "הזמנה חדשה",
        showShortcuts: true,
        action: function () { PageLoad("ORDERS"); }
    },
    sidebar: { title: "סגירה", showShortcuts: false, action: CloseSiteBarSidebar }
};

function CloseSiteBarSidebar() {
    ControlButton();
}

function SiteTopBarSvg(icon) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        SiteTopBarIcons[icon] + '</svg>';
}

function UpdateSiteTopBar(sidebar) {
    const bar = document.getElementById("SiteTopBar");
    let view = "default";
    if (sidebar) {
        view = "sidebar";
    } else if (document.getElementById("AbuHomeScreen")) {
        view = "home";
    } else if (document.querySelector("#MainBodyContent #CalcItemCostForm")) {
        view = "builder";
    }

    const content = document.getElementById(sidebar ? sidebar + "Content" : "MainBodyContent");
    const orderView = content?.querySelector("[data-order-view]");
    if (orderView?.dataset.orderView === "thank-you") view = "thank-you";
    else if (!sidebar && orderView) view = "builder";
    const accountView = content?.querySelector("[data-account-view]");
    const checkoutView = orderView?.dataset.orderView === "checkout" || orderView?.dataset.orderView === "review";
    let config = SiteTopBarConfig[sidebar] || SiteTopBarConfig[view];
    if (orderView?.dataset.orderView === "feedback") config = SiteTopBarConfig.feedback;
    else if (checkoutView) config = SiteTopBarConfig.checkout;
    else if (accountView || orderView?.dataset.orderView === "cart" || content?.querySelector(".abuOrderHistory")) {
        config = SiteTopBarConfig.backWithContact;
    }
    else if (orderView?.dataset.orderView === "custom") config = SiteTopBarConfig.custom;

    for (const position of ["Right", "Center", "Left"]) {
        const group = document.getElementById("SiteTopBar" + position);
        group.replaceChildren();

        for (const key of config[position.toLowerCase()]) {
            const item = SiteTopBarButtons[key];
            const button = document.createElement("button");
            button.type = "button";
            button.className = "siteTopBarButton";
            button.title = key === "member" && bar.dataset.signedIn !== "true" ? "התחברות" : item.title;
            button.setAttribute("aria-label", button.title);
            button.innerHTML = SiteTopBarSvg(key === "contact" ? "notifications" : key);
            button.onclick = function () { item.action(bar); };
            group.appendChild(button);
        }
    }
}

const AbuMoneyNumberFormat = new Intl.NumberFormat("he-IL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

function FormatAbuMoney(amount) {
    // Keep the shekel sign on the left inside RTL containers.
    return "\u2066₪ " + AbuMoneyNumberFormat.format(amount) + "\u2069";
}
const VisitedCatalogBars = new WeakSet();
const CatalogSummaryRevisions = new WeakMap();
let activeCatalogBar = null;
let catalogBundlePicker = null;
let activeCustomBuilder = null;
let builderPriceObserver = null;
let activeCartItems = null;
let checkoutDraftCart = null;

function OpenCartCheckout(cart) {
    const topBar = document.getElementById("SiteTopBar");
    if (topBar.dataset.signedIn !== "true") {
        const login = new URL(topBar.dataset.loginUrl, location.href);
        const home = new URL(topBar.dataset.homeUrl, location.href);
        home.searchParams.set("checkout", "1");
        login.searchParams.set("ReturnUrl", home.pathname + home.search);
        location.assign(login);
        return;
    }

    const sidebar = "CheckoutSb";
    const content = document.getElementById(sidebar + "Content");
    if (SiteSidebarRequests.has(sidebar)) return;

    if (checkoutDraftCart === cart && content.querySelector("#AbuCartCheckoutForm")) {
        OpenSiteSidebar(sidebar);
        return;
    }

    checkoutDraftCart = cart;
    content.replaceChildren();
    sbload(sidebar, "Caller?p1=CartCheckout", "MainLoader", "", true);
}

function OpenCartReview() {
    const sidebar = GetStorefrontChildSidebar();
    if (!sidebar || SiteSidebarRequests.has(sidebar)) return;

    document.getElementById("CheckoutFormError").replaceChildren();
    sbload(sidebar, "Caller?p1=OrderReview&p2=cart", "MainLoader", "AbuCartCheckoutForm", true);
}
let cartItemsObserver = null;
const BuilderQuoteRequests = new WeakMap();
const BuilderFields = ["quan", "strain", "paper", "MixturePotency", "mixture"];

async function RefreshBuilderCart(builder) {
    const request = new AbortController();
    BuilderCartRequests.get(builder)?.abort();
    BuilderCartRequests.set(builder, request);
    try {
        const homeUrl = document.getElementById("SiteTopBar").dataset.homeUrl;
        const url = new URL("CatalogCart", new URL(homeUrl, location.href));
        const response = await fetch(url, {
            cache: "no-store",
            signal: request.signal,
            headers: { Accept: "application/json" }
        });
        if (!response.ok || request.signal.aborted || !builder.isConnected) return;
        const count = response.headers.get("X-Abu-Cart-Count");
        const total = response.headers.get("X-Abu-Cart-Total");
        if (count === null || total === null || !Number.isFinite(Number(count)) || !Number.isFinite(Number(total))) return;
        builder.dataset.cartCount = count;
        builder.dataset.cartTotal = total;
        builder.querySelector("#cartItemsCnt").value = count;
        if (activeCustomBuilder === builder) UpdateSiteBottomBar(controller.getActiveSlidebar());
    } catch {
        // The cart button still opens the current cart when the summary is unavailable.
    }
}

const BuilderCartRequests = new WeakMap();

function StartNewBuilderProduct(builder) {
    const form = builder.querySelector("#CalcItemCostForm");
    UpdateBuilderMixture(builder, form, false);
    for (const key of BuilderFields) form.elements.namedItem(key).value = "";
    form.elements.namedItem("paper_color").value = "";
    form.elements.namedItem("paperColor").value = "0";
    for (const option of builder.querySelectorAll("[data-builder-key]")) {
        option.classList.remove("is-selected");
        option.style.removeProperty("background-color");
        option.querySelector(".SelectedPropTitle").replaceChildren();
        option.querySelector(".abuBuilderOptionGraphic").replaceChildren();
    }
    delete builder.dataset.addedToCart;
    RequestBuilderQuote(builder);
    const firstOption = builder.querySelector("[data-builder-key]");
    firstOption?.focus();
    firstOption?.scrollIntoView({ block: "center" });
}

function UpdateSiteBottomBar(sidebar) {
    const content = document.getElementById(sidebar ? sidebar + "Content" : "MainBodyContent");
    const cart = content?.querySelector('[data-order-view="cart"]') || null;
    const thankYou = content?.querySelector('[data-order-view="thank-you"]');
    const checkout = content?.querySelector('[data-order-view="checkout"]');
    const review = content?.querySelector('[data-order-view="review"]');
    const cartSource = checkout || review ? checkoutDraftCart : cart;
    const cartItems = cartSource?.isConnected ? cartSource.querySelector("#CheckoutItemsDiv") : null;
    if (activeCartItems !== cartItems) {
        cartItemsObserver?.disconnect();
        activeCartItems = cartItems;
        if (cartItems) {
            cartItemsObserver = new MutationObserver(() => UpdateSiteBottomBar(controller.getActiveSlidebar()));
            cartItemsObserver.observe(cartItems, { childList: true });
        }
    }
    const catalog = content?.querySelector('[data-order-view="catalog"]') || null;
    const builder = content?.querySelector('[data-order-view="custom"][data-price-url]') || null;
    if (catalogBundlePicker &&
        (catalogBundlePicker.builder ? catalogBundlePicker.builder !== builder : catalogBundlePicker.catalog !== catalog)) {
        CloseCatalogBundle(false);
    }

    if (activeCustomBuilder !== builder) {
        builderPriceObserver?.disconnect();
        activeCustomBuilder = builder;
        if (builder) {
            if (builder.dataset.addedToCart) RefreshBuilderCart(builder);
            builderPriceObserver = new MutationObserver(function () {
                if (activeCustomBuilder === builder) UpdateSiteBottomBar(controller.getActiveSlidebar());
            });
            builderPriceObserver.observe(builder.querySelector("#ItemCostReturnContainer"), {
                childList: true, characterData: true, subtree: true
            });
        }
    }

    if (catalog && activeCatalogBar !== catalog) {
        if (VisitedCatalogBars.has(catalog)) RefreshCatalogBar(catalog);
        VisitedCatalogBars.add(catalog);
    }
    activeCatalogBar = catalog;

    const config = SiteBottomBarConfig[sidebar] ||
        (sidebar ? SiteBottomBarConfig.sidebar : SiteBottomBarConfig.default);
    const hasParent = Boolean(sidebar && SiteSidebarParents.get(sidebar));
    const label = document.getElementById("SiteBottomBarActionLabel");
    const summary = document.getElementById("SiteBottomBarCartSummary");
    const shipping = document.getElementById("SiteBottomBarShipping");
    shipping.hidden = true;
    shipping.textContent = "";

    const action = document.getElementById("SiteBottomBarAction");
    action.disabled = false;

    const accountView = content?.querySelector("[data-account-view]");
    label.textContent = accountView ? "→ חזרה" : catalog ? "לסל ולתשלום" : hasParent ? "חזרה" : config.title;
    const count = Number(catalog?.dataset.cartCount);
    const catalogHasItems = count > 0;
    const checkoutAmount = document.getElementById("SiteBottomBarCheckoutAmount");
    const checkoutTotal = document.getElementById("SiteBottomBarCheckoutTotal");
    action.classList.toggle("siteBottomBarCatalogCheckout", catalogHasItems);
    checkoutAmount.hidden = !catalogHasItems;
    summary.hidden = !catalogHasItems;
    if (catalogHasItems) {
        checkoutTotal.textContent = FormatAbuMoney(Number(catalog.dataset.cartTotal));
        summary.textContent = count === 1 ? "פריט אחד בהזמנה" : count + " פריטים בהזמנה";
    }

    action.onclick = accountView ? CloseSiteBarSidebar : catalog ? () => PageLoad("CART") : config.action;

    const newBuilder = document.getElementById("SiteBottomBarNewBuilder");
    const builderAdded = builder?.dataset.addedToCart === "true";
    newBuilder.hidden = !builderAdded;
    newBuilder.onclick = builderAdded ? () => StartNewBuilderProduct(builder) : null;
    const stepper = document.getElementById("SiteBottomBarBuilderQuantity");
    let showBuilderQuantity = false;
    stepper.onclick = null;
    if (builderAdded) {
        const builderCartCount = Number(builder.dataset.cartCount);
        const builderCartTotal = Number(builder.dataset.cartTotal);
        const hasSummary = builderCartCount > 0 && Number.isFinite(builderCartTotal);
        label.textContent = "לסל ולתשלום";
        summary.hidden = !hasSummary;
        checkoutAmount.hidden = !hasSummary;
        if (hasSummary) {
            summary.textContent = builderCartCount === 1 ? "פריט אחד בהזמנה" : builderCartCount + " פריטים בהזמנה";
            checkoutTotal.textContent = FormatAbuMoney(builderCartTotal);
        }
        action.classList.toggle("siteBottomBarCatalogCheckout", hasSummary);
        action.onclick = () => PageLoad("CART");
    } else if (builder) {
        const price = builder.querySelector("#CartPriceLabel");
        const loading = builder.dataset.quoteState === "loading";
        const failed = builder.dataset.quoteState === "error";
        const ready = Boolean(price && !loading && !failed);
        label.textContent = ready ? "הוספה לסל" : loading ? "מחשב מחיר…" :
            failed ? "לחישוב מחיר מחדש" : "לקבלת מחיר, נא לבחור את כל האפשרויות";
        summary.hidden = !ready;
        if (ready) {
            summary.textContent = price.textContent.trim();
            const packages = builder.querySelector("#quanOfPackages");
            if (packages) {
                const quantity = stepper.querySelector("span");
                const decrease = stepper.querySelector('[data-builder-quantity="-1"]');
                quantity.textContent = packages.value;
                decrease.disabled = Number(packages.value) <= 1;
                showBuilderQuantity = true;
                stepper.onclick = event => {
                    const button = event.target.closest("[data-builder-quantity]");
                    if (!button || button.disabled || builder.dataset.addingToCart) return;
                    CartChangeQuan(button.dataset.builderQuantity);
                };
            }
        }
        action.disabled = Boolean(builder.dataset.addingToCart) || (!ready && !failed);
        action.onclick = ready
            ? () => AjaxActions("AddToCart", "", "MainLoader", "CalcItemCostForm")
            : failed ? () => RequestBuilderQuote(builder) : null;
    }
    stepper.hidden = !showBuilderQuantity;
    const reset = document.getElementById("SiteBottomBarCartReset");
    const hasCartItems = Boolean(cartItems?.querySelector('[data-cart-has-items="true"]'));
    action.classList.toggle("siteBottomBarCartCheckout", hasCartItems);
    if (hasCartItems) {
        const details = cartItems.querySelector("[data-cart-grand-total]")?.dataset;
        const grandTotal = details?.cartGrandTotal;
        shipping.textContent = details?.cartShippingLabel || "";
        shipping.hidden = !shipping.textContent;
        checkoutAmount.hidden = grandTotal == null || !Number.isFinite(Number(grandTotal));
        checkoutTotal.textContent = checkoutAmount.hidden ? "" : FormatAbuMoney(Number(grandTotal));
    }
    const canReset = Boolean(cart && hasCartItems);
    reset.hidden = !canReset;
    reset.onclick = canReset ? () => AjaxActions("ClearCart", "", "MainLoader", "") : null;

    if (cart) {
        const home = document.getElementById("AbuHomeScreen");
        if (home?.dataset.checkoutResume) {
            const resume = home.dataset.checkoutResume;
            delete home.dataset.checkoutResume;
            if (resume === "delivery" && hasCartItems)
                queueMicrotask(() => OpenCartCheckout(cart));
        }
    }

    if (cart && hasCartItems) {
        label.textContent = "להשלמת ההזמנה ←";
        action.onclick = () => OpenCartCheckout(cart);
    } else if (checkout && hasCartItems) {
        label.textContent = "המשך לאישור ההזמנה ←";
        action.onclick = OpenCartReview;
    } else if (review && hasCartItems) {
        const form = review.querySelector("#ReviewOrderForm");
        label.textContent = "לחיצה אחרונה לאישור ←";
        action.disabled = !form || review.dataset.submitting === "true";
        action.onclick = () => {
            if (!form || review.dataset.submitting === "true") return;
            review.dataset.submitting = "true";
            action.disabled = true;
            AjaxActions("PlaceOrder", form.dataset.orderSession, "MainLoader", form.id);
        };
    }
    if ((catalog && !catalogHasItems) || ((cart || checkout || review) && !hasCartItems)) {
        label.textContent = "אין עדיין פריטים בהזמנה";
        summary.hidden = true;
        action.disabled = true;
        action.onclick = null;
    }

    if (thankYou) {
        const topBar = document.getElementById("SiteTopBar");
        label.textContent = thankYou.dataset.homeLabel;
        action.onclick = () => SiteTopBarButtons.home.action(topBar);
    }

    document.getElementById("SiteBottomBarMember").hidden = Boolean(accountView || catalog || builder || cart || checkout || review || thankYou) || !config.showShortcuts;
    document.getElementById("SiteBottomBarFaq").hidden = Boolean(accountView || catalog || builder || cart || checkout || review || thankYou) || !config.showShortcuts;

    const feedbackView = content?.querySelector('[data-order-view="feedback"]');
    if (feedbackView) {
        const form = feedbackView.querySelector("#OrderFbForm");
        const submitting = form?.dataset.submitting === "true";
        label.textContent = submitting ? "שולח משוב…" : "שליחת משוב";
        action.disabled = !form || submitting;
        action.onclick = form ? () => AjaxActions("SubmitFeedback", "", "MainLoader", form.id) : null;
        document.getElementById("SiteBottomBarMember").hidden = true;
        document.getElementById("SiteBottomBarFaq").hidden = true;
    }

}

function ApplyCatalogBarSummary(catalog, response, quantities) {
    const count = response.headers.get("X-Abu-Cart-Count");
    const total = response.headers.get("X-Abu-Cart-Total");
    if (count === null || total === null || !Number.isFinite(Number(count)) || !Number.isFinite(Number(total))) return;

    catalog.dataset.cartCount = count;
    catalog.dataset.cartTotal = total;
    CatalogSummaryRevisions.set(catalog, (CatalogSummaryRevisions.get(catalog) || 0) + 1);

    for (const label of catalog.querySelectorAll("[data-catalog-quantity]")) {
        const quantity = quantities?.[label.dataset.catalogQuantity] ?? 0;
        label.textContent = quantity + " יח' בהזמנה";
        label.hidden = !(quantity > 0);
    }
    if (catalog === activeCatalogBar) UpdateSiteBottomBar(controller.getActiveSlidebar());
}

async function RefreshCatalogBar(catalog) {
    const revision = CatalogSummaryRevisions.get(catalog);
    try {
        const response = await fetch(catalog.dataset.catalogCartUrl, {
            cache: "no-store",
            headers: { Accept: "application/json" }
        });
        if (!response.ok || !response.headers.get("Content-Type")?.includes("application/json")) return;

        const quantities = await response.json();
        if (catalog === activeCatalogBar && revision === CatalogSummaryRevisions.get(catalog)) {
            ApplyCatalogBarSummary(catalog, response, quantities);
        }
    } catch {
        // Keep the current total when a background refresh fails.
    }
}

async function OpenCatalogBundle(trigger, showDetails = false) {
    const catalog = trigger.closest('[data-order-view="catalog"]');
    const url = showDetails ? trigger.dataset.infoUrl : trigger.dataset.url;
    if (!catalog || !url) return;
    const card = trigger.closest(".abuCatalogCard");
    const itemTitle = card?.querySelector(".abuCatalogDetails strong")?.textContent.trim();

    CloseCatalogBundle(false);
    const picker = { catalog, trigger, itemTitle, request: new AbortController() };
    catalogBundlePicker = picker;

    const panel = document.getElementById("CatalogBundlePanel");
    const content = document.getElementById("CatalogBundleContent");
    document.getElementById("CatalogBundlePanelTitle").textContent = showDetails ? (itemTitle || "פרטים") : "בחירת מוצרים לחבילה";
    const status = document.createElement("div");
    status.className = "catalogBundleBody";
    status.setAttribute("role", "status");
    status.textContent = "טוען…";
    content.replaceChildren(status);
    document.getElementById("SiteBottomBarStandard").hidden = true;
    panel.hidden = false;
    document.getElementById("CatalogBundleClose").focus({ preventScroll: true });

    try {
        const response = await fetch(url, {
            signal: picker.request.signal,
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (FollowAbuLogin(response.status, response.headers.get("X-Abu-Login"))) return;
        if (!response.ok) throw new Error("Bundle could not load.");
        const html = await response.text();
        if (catalogBundlePicker !== picker) return;

        if (showDetails) {
            status.removeAttribute("role");
            status.classList.add("abuCatalogBarInfo");
            status.classList.toggle("abuCatalogProductInfo", trigger.dataset.url === trigger.dataset.infoUrl);
            status.innerHTML = html;
            const template = card?.querySelector(".abuCatalogInfoAction");
            if (template && status.querySelector(".abuInfo h1")) {
                content.appendChild(template.content.cloneNode(true));
                const choose = content.querySelector("[data-choose-bundle]");
                if (choose) choose.onclick = () => OpenCatalogBundle(trigger);
            }
            MountProductStrainInfo(status, picker);
            MountProductReviewsToggle(status);
        } else {
            content.innerHTML = html;
            const title = content.querySelector("[data-bundle-picker-title]")?.dataset.bundlePickerTitle;
            if (title) document.getElementById("CatalogBundlePanelTitle").textContent = title;
        }
    } catch {
        if (catalogBundlePicker === picker) status.textContent = "לא ניתן לטעון את הפרטים. נא לנסות שוב.";
    }
}

async function OpenBundleProductInfo(trigger) {
    const picker = catalogBundlePicker;
    const form = trigger.closest("[data-catalog-bundle]");
    if (!picker || picker.productInfo || !form || !trigger.dataset.url) return;

    const header = document.getElementById("CatalogBundlePanelTitle");
    const body = form.querySelector(".catalogBundleBody");
    const view = document.createElement("div");
    view.className = "catalogBundleBody abuBundleProductDetails";
    view.tabIndex = -1;
    view.textContent = "טוען פרטי מוצר…";

    const request = new AbortController();
    const info = { form, trigger, view, body, scrollTop: body.scrollTop, title: header.textContent, request };
    picker.productInfo = info;
    form.style.display = "none";
    form.after(view);
    header.textContent = "פרטי המוצר";
    view.focus({ preventScroll: true });

    try {
        const response = await fetch(trigger.dataset.url, {
            signal: request.signal,
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("Product info could not load.");
        const html = await response.text();
        if (catalogBundlePicker === picker && picker.productInfo === info) {
            view.innerHTML = html;
            const productName = view.querySelector(".abuInfo h1")?.textContent.trim();
            if (productName) {
                header.textContent = productName;
                view.classList.add("abuCatalogProductInfo");
            }
            MountProductStrainInfo(view, picker);
            MountProductReviewsToggle(view);
        }
    } catch {
        if (catalogBundlePicker === picker && picker.productInfo === info) {
            view.textContent = "לא ניתן לטעון את פרטי המוצר.";
        }
    }
}

function MountProductReviewsToggle(view) {
    const template = view.querySelector("template[data-product-reviews]");
    const rating = template?.dataset.rating?.trim();
    if (!rating || rating === "—" || rating === "–" || rating === "-") return;

    const title = document.getElementById("CatalogBundlePanelTitle");
    const productTitle = title.textContent;
    const strainName = template.dataset.strainName?.trim();
    const reviewsTitle = strainName ? "חוות דעת על " + strainName : "חוות דעת";
    const panel = document.getElementById("CatalogBundlePanel");
    const content = document.getElementById("CatalogBundleContent");
    const button = document.createElement("button");
    const reviewContent = template.content.firstElementChild;
    if (!reviewContent) return;
    const reviews = reviewContent.cloneNode(true);
    const returnButton = document.createElement("button");
    returnButton.type = "button";
    returnButton.className = "abuInlineReviewsButton abuInlineReviewsReturn";
    returnButton.dataset.closeProductReviews = "";
    returnButton.textContent = "חזרה לפרטים";
    reviews.id = "AbuProductReviews";
    button.type = "button";
    button.className = "abuInlineReviewsButton";
    const badge = document.createElement("span");
    badge.className = "abuInlineReviewScore";
    badge.setAttribute("aria-hidden", "true");

    const star = document.createElement("span");
    star.className = "abuInlineReviewStar";
    star.textContent = "★";

    const score = document.createElement("bdi");
    score.dir = "ltr";
    score.textContent = rating;
    badge.append(star, score);
    button.appendChild(badge);
    button.setAttribute("aria-label", "חוות דעת על הזן, דירוג " + rating);
    button.setAttribute("aria-controls", reviews.id);
    button.setAttribute("aria-expanded", "false");

    const strainButton = view.querySelector(".abuProductStrainSpec [data-strain-info-url]");
    if (strainButton) {
        const actions = document.createElement("span");
        actions.className = "abuInlineReviewActions";
        strainButton.before(actions);
        actions.append(strainButton, button);
    } else {
        const card = view.querySelector(".abuProductStrainSpec, .abuBuilderStrainHeading, .abuStrainProfile, .abuBuilderStrainDetails, .abuInfoCard, .abuInfo") || view;
        const actions = document.createElement("div");
        actions.className = "abuInlineReviewActions";
        actions.appendChild(button);
        const categoryHeading = card.matches(".abuStrainProfile") ? card.querySelector("h1") : null;
        if (categoryHeading) {
            const headingRow = document.createElement("div");
            headingRow.className = "abuInlineReviewHeading";
            categoryHeading.before(headingRow);
            headingRow.append(categoryHeading, actions);
        } else {
            card.appendChild(actions);
        }
    }

    const original = [...view.children].filter(element => element.tagName !== "STYLE");
    const footer = [...content.children].filter(element => element !== view);
    const displays = [...original, ...footer].map(element => [element, element.style.display]);
    let open = false;
    let switching = false;
    let scrollTop = 0;

    async function animate(frames) {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !panel.animate) return;
        await panel.animate(frames, { duration: 150, easing: "ease-in-out" }).finished.catch(() => { });
    }

    button.onclick = returnButton.onclick = async () => {
        if (switching) return;
        switching = true;
        await animate([{ transform: "translateY(0)" }, { transform: "translateY(110%)" }]);
        if (!button.isConnected || !view.isConnected) return;

        open = !open;
        title.textContent = open ? reviewsTitle : productTitle;
        button.setAttribute("aria-expanded", String(open));
        if (open) {
            scrollTop = view.scrollTop;
            for (const [element] of displays) element.style.display = "none";
            view.append(reviews, returnButton);
            view.scrollTop = 0;
            document.getElementById("CatalogBundleClose").focus({ preventScroll: true });
        } else {
            reviews.remove();
            returnButton.remove();
            for (const [element, display] of displays) element.style.display = display;
            view.scrollTop = scrollTop;
            button.focus({ preventScroll: true });
        }

        await animate([{ transform: "translateY(110%)" }, { transform: "translateY(0)" }]);
        switching = false;
    };
}

function CloseProductReviews() {
    const returnButton = document.querySelector('#CatalogBundlePanel:not([hidden]) [data-close-product-reviews]');
    if (!returnButton) return false;

    returnButton.click();
    return true;
}

function MountProductStrainInfo(view, picker) {
    const button = view.querySelector("[data-strain-info-url]");
    if (!button?.dataset.strainInfoUrl) return;

    const content = view.parentElement;
    const footer = content.querySelector(".abuCatalogInfoFooter");

    button.onclick = () => OpenStrainDetails(picker, view, button, footer);
}

async function OpenStrainDetails(picker, view, button, footer, selectStrain) {
    if (catalogBundlePicker !== picker || picker.strainInfo) return;

    const title = document.getElementById("CatalogBundlePanelTitle");
    const titleNodes = [...title.childNodes];
    const request = new AbortController();
    const details = document.createElement("div");
    details.className = "catalogBundleBody abuStrainInfoSheet";
    if (selectStrain) details.classList.add("abuBuilderStrainSheet");
    details.textContent = "טוען פרטי זן…";

    const back = document.createElement("button");
    back.type = "button";
    back.className = "catalogBundleSubmit";
    back.textContent = selectStrain ? "בחירת זן" : "חזרה למוצר";
    back.disabled = Boolean(selectStrain);
    back.onclick = selectStrain || CloseProductStrainInfo;

    picker.strainInfo = {
        request, title, titleNodes, view, footer, details, back, button, scrollTop: view.scrollTop
    };
    view.style.display = "none";
    if (footer) footer.style.display = "none";
    title.textContent = button.dataset.strainTitle || button.dataset.optionTitle || "מידע על הזן";
    view.parentElement.append(details, back);
    (selectStrain ? document.getElementById("CatalogBundleClose") : back).focus({ preventScroll: true });

    try {
        const response = await fetch(button.dataset.strainInfoUrl, {
            signal: request.signal,
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("Strain details could not load.");
        const html = await response.text();
        if (catalogBundlePicker !== picker || picker.strainInfo?.request !== request) return;

        details.innerHTML = html;
        if (selectStrain) {
            if (!details.querySelector("[data-builder-strain-details]")) {
                throw new Error("Strain details were missing.");
            }
            back.disabled = false;
        }
        MountProductReviewsToggle(details);
    } catch {
        if (!request.signal.aborted) details.textContent = "לא ניתן לטעון את פרטי הזן.";
    }
}

function OpenCatalogGalleryPhoto(button) {
    const picker = catalogBundlePicker;
    const view = button.closest(".catalogBundleBody");
    const source = button.querySelector("img");
    if (!picker || picker.strainInfo || !view || !source) return;

    const content = view.parentElement;
    const footer = content.querySelector(".abuCatalogInfoFooter, [data-choose-bundle]");
    const title = document.getElementById("CatalogBundlePanelTitle");
    const titleNodes = [...title.childNodes];
    const scrollTop = view.scrollTop;

    const details = document.createElement("div");
    details.className = "catalogBundleBody abuGalleryZoomView";

    const image = document.createElement("img");
    image.src = source.currentSrc || source.src;
    image.alt = button.dataset.photoTitle || "";
    details.appendChild(image);

    const back = document.createElement("button");
    back.type = "button";
    back.className = "catalogBundleSubmit";
    back.textContent = "חזרה";
    back.onclick = CloseProductStrainInfo;

    picker.strainInfo = {
        request: new AbortController(),
        title, titleNodes, view, footer, details, back, button, scrollTop
    };

    view.style.display = "none";
    if (footer) footer.style.display = "none";
    title.textContent = button.dataset.photoTitle || "תמונה";
    content.append(details, back);
    back.focus({ preventScroll: true });
}
function CloseProductStrainInfo() {
    const picker = catalogBundlePicker;
    const info = picker?.strainInfo;
    if (!info) return false;

    picker.strainInfo = null;
    info.request.abort();
    info.details.remove();
    info.back.remove();
    info.title.replaceChildren(...info.titleNodes);
    info.view.style.removeProperty("display");
    info.footer?.style.removeProperty("display");
    if (info.scrollTop !== undefined) info.view.scrollTop = info.scrollTop;
    info.button.focus({ preventScroll: true });
    return true;
}

function CloseBundleProductInfo() {
    const picker = catalogBundlePicker;
    const info = picker?.productInfo;
    if (!info) return false;

    picker.productInfo = null;
    info.request.abort();
    info.view.remove();
    info.form.style.removeProperty("display");
    info.body.scrollTop = info.scrollTop;
    document.getElementById("CatalogBundlePanelTitle").textContent = info.title;
    info.trigger.focus({ preventScroll: true });
    return true;
}

function CloseCatalogBundle(restoreFocus = true) {
    if (!catalogBundlePicker) return false;

    const picker = catalogBundlePicker;
    catalogBundlePicker = null;
    picker.request?.abort();
    picker.strainInfo?.request.abort();
    picker.productInfo?.request.abort();
    if (picker.builder) picker.trigger.setAttribute("aria-expanded", "false");
    document.getElementById("CatalogBundlePanel").hidden = true;
    document.getElementById("CatalogBundleContent").replaceChildren();
    document.getElementById("SiteBottomBarStandard").hidden = false;
    if (restoreFocus && picker.trigger.isConnected) picker.trigger.focus({ preventScroll: true });
    return true;
}

async function SubmitCatalogBarItem(form) {
    const picker = form.closest("#CatalogBundleContent") ? catalogBundlePicker : null;
    const catalog = picker?.catalog ?? form.closest('[data-order-view="catalog"]');
    const itemTitle = picker?.itemTitle ??
        form.closest(".abuCatalogCard")?.querySelector(".abuCatalogDetails strong")?.textContent.trim();
    const button = form.querySelector('button[type="submit"]');
    if (!catalog || button.disabled) return;
    const status = form.querySelector("[data-catalog-status]");
    const data = new FormData(form);

    for (const slot of form.querySelectorAll("[data-bundle-slot]")) {
        const choice = slot.querySelector("input:checked");
        if (!choice) return;
        data.delete(choice.name);
        data.append("productIds", choice.value);
    }

    button.disabled = true;
    status.textContent = "";
    try {
        const response = await fetch(form.action, {
            method: "POST",
            body: data,
            headers: { "X-Requested-With": "XMLHttpRequest", Accept: "application/json" }
        });
        if (FollowAbuLogin(response.status, response.headers.get("X-Abu-Login"))) return;
        if (!response.ok) throw new Error("Catalog add failed.");

        const result = (await response.text()).trim();
        if (result.startsWith("!$!")) {
            status.textContent = result.slice(3);
            return;
        }
        if (!response.headers.get("Content-Type")?.includes("application/json")) {
            throw new Error("Unexpected catalog response.");
        }

        ApplyCatalogBarSummary(catalog, response, JSON.parse(result));
        if (picker && catalogBundlePicker === picker) CloseCatalogBundle();
        BarNotify(itemTitle ? `${itemTitle} התווסף להזמנה` : "הפריט התווסף להזמנה", 1);
    } catch {
        status.textContent = "לא התקבל אישור מהשרת. בדקו את הסל לפני ניסיון נוסף.";
    } finally {
        button.disabled = false;
    }
}

function UpdateBuilderMixture(builder, form, isPure) {
    const button = builder.querySelector('[data-builder-key="mixture"]');
    if (button.disabled === isPure) return;

    const mixture = form.elements.namedItem("mixture");
    if (isPure) {
        // Pricing still requires an active mixture ID even when its weight is zero.
        mixture.dataset.previousSelection = mixture.value;
        mixture.value = mixture.value || builder.dataset.fallbackMixtureId || "";
    } else {
        mixture.value = mixture.dataset.previousSelection || "";
        delete mixture.dataset.previousSelection;
    }

    button.disabled = isPure;
    button.querySelector(".abuBuilderNoMixture").hidden = !isPure;
}

function OpenBuilderPicker(trigger) {
    const builder = trigger.closest('[data-order-view="custom"]');
    const key = trigger.dataset.builderKey;
    if (!builder || trigger.disabled || builder.dataset.addingToCart ||
        builder.dataset.addedToCart || !BuilderFields.includes(key)) return;

    const template = builder.querySelector('[data-builder-options="' + key + '"]');
    if (!template) return;

    CloseCatalogBundle(false);
    const picker = { builder, trigger, key };
    catalogBundlePicker = picker;
    trigger.setAttribute("aria-expanded", "true");

    const form = builder.querySelector("#CalcItemCostForm");
    const body = document.createElement("div");
    body.className = "catalogBundleBody abuBuilderPickerBody";
    body.appendChild(template.content.cloneNode(true));
    const selected = form.elements.namedItem(key).value;

    for (const button of body.querySelectorAll("[data-option-id]")) {
        const state = key === "strain" ? "aria-current" : "aria-pressed";
        button.setAttribute(state, String(button.dataset.optionId === selected));
    }
    const paperColors = body.querySelector("template[data-paper-colors]");
    if (!body.querySelector("[data-option-id]")) {
        const empty = document.createElement("p");
        empty.textContent = "אין אפשרויות זמינות";
        body.appendChild(empty);
    }

    function selectChoice(choice, colorOption) {
        if (catalogBundlePicker !== picker) return;

        form.elements.namedItem(key).value = choice.dataset.optionId;
        const title = choice.dataset.optionTitle || choice.textContent.trim();
        let subtitleText = choice.dataset.optionSubtitle?.trim();
        if (colorOption) {
            const colorTitle = colorOption.dataset.colorTitle || "";
            form.elements.namedItem("paperColor").value = colorOption.dataset.colorValue;
            form.elements.namedItem("paper_color").value = colorTitle;
            subtitleText = colorTitle || colorOption.textContent.trim();
        }
        const selectedTitle = trigger.querySelector(".SelectedPropTitle");
        selectedTitle.textContent = title;
        if (subtitleText) {
            const subtitle = document.createElement("small");
            subtitle.className = "abuBuilderOptionSubtitle";
            subtitle.dir = "auto";
            subtitle.textContent = subtitleText;
            selectedTitle.appendChild(subtitle);
        }
        const graphic = trigger.querySelector(".abuBuilderOptionGraphic");
        const thumbnail = choice.querySelector("img");
        if (thumbnail) {
            const image = document.createElement("img");
            image.alt = "";
            image.addEventListener("error", () => {
                image.src = builder.dataset.thumbnailPlaceholder;
            }, { once: true });
            image.src = thumbnail.src;
            graphic.replaceChildren(image);
        } else {
            graphic.textContent = choice.dataset.optionGraphic ?? "";
        }
        trigger.classList.add("is-selected");
        if (key === "MixturePotency") {
            trigger.style.backgroundColor = choice.style.backgroundColor;
            UpdateBuilderMixture(builder, form, choice.dataset.isPure === "true");
        }
        CloseCatalogBundle();
        RequestBuilderQuote(builder);
    }

    body.onclick = function (event) {
        const choice = event.target.closest("[data-option-id]");
        if (!choice || catalogBundlePicker !== picker) return;

        if (key === "strain") {
            OpenStrainDetails(picker, body, choice, null, () => selectChoice(choice));
        } else if (paperColors) {
            document.getElementById("CatalogBundlePanelTitle").textContent = "נא לבחור את צבע הנייר";
            body.replaceChildren(paperColors.content.cloneNode(true));
            body.onclick = colorEvent => {
                const colorOption = colorEvent.target.closest("[data-color-value]");
                if (colorOption) selectChoice(choice, colorOption);
            };
            body.scrollTop = 0;
            body.firstElementChild?.focus({ preventScroll: true });
        } else {
            selectChoice(choice);
        }
    };

    document.getElementById("CatalogBundlePanelTitle").textContent = trigger.dataset.builderTitle;
    document.getElementById("CatalogBundleContent").replaceChildren(body);
    document.getElementById("SiteBottomBarStandard").hidden = true;
    document.getElementById("CatalogBundlePanel").hidden = false;
    document.getElementById("CatalogBundleClose").focus({ preventScroll: true });
}

async function RequestBuilderQuote(builder) {
    BuilderQuoteRequests.get(builder)?.abort();
    BuilderQuoteRequests.delete(builder);

    const form = builder.querySelector("#CalcItemCostForm");
    const result = builder.querySelector("#ItemCostReturnContainer");
    builder.querySelector("#AddToCartErr").style.display = "none";
    result.replaceChildren();

    if (!BuilderFields.every(key => Number(form.elements.namedItem(key).value) > 0)) {
        delete builder.dataset.quoteState;
        UpdateSiteBottomBar(controller.getActiveSlidebar());
        return;
    }

    const request = new AbortController();
    BuilderQuoteRequests.set(builder, request);
    builder.dataset.quoteState = "loading";
    UpdateSiteBottomBar(controller.getActiveSlidebar());

    try {
        const data = new FormData(form);
        data.set("theAction", "CalcItemCost");
        data.set("param1", form.id);
        data.set("param2", builder.querySelector("#cartItemsCnt").value);

        const response = await fetch(builder.dataset.priceUrl, {
            method: "POST", body: data, signal: request.signal,
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        const html = await response.text();
        if (BuilderQuoteRequests.get(builder) !== request || !builder.isConnected) return;
        if (FollowAbuLogin(response.status, response.headers.get("X-Abu-Login"))) return;
        if (!response.ok) throw new Error("Could not calculate price.");

        const fragment = document.createElement("template");
        fragment.innerHTML = html;
        if (!fragment.content.querySelector("#CartPriceLabel")) {
            throw new Error("No price was returned.");
        }

        result.replaceChildren(fragment.content);
        delete builder.dataset.quoteState;
    } catch {
        if (BuilderQuoteRequests.get(builder) !== request || !builder.isConnected) return;
        builder.dataset.quoteState = "error";
        result.textContent = "לא התקבל מחיר. אפשר לשנות בחירה או לנסות שוב.";
    } finally {
        if (BuilderQuoteRequests.get(builder) === request) {
            BuilderQuoteRequests.delete(builder);
            if (builder.isConnected && activeCustomBuilder === builder) {
                UpdateSiteBottomBar(controller.getActiveSlidebar());
            }
        }
    }
}

let siteBarTransitionCount = 0;
let siteBarRevealFrame = 0;
const SiteBarContentLoads = new Set();

function UpdateSiteBarsVisibility() {
    cancelAnimationFrame(siteBarRevealFrame);
    const busy = () => siteBarTransitionCount > 0 || SiteSidebarRequests.size > 0 || SiteBarContentLoads.size > 0;
    if (busy()) {
        document.body.classList.add("siteBarsBusy");
        return;
    }

    // A close event can be followed immediately by the next sidebar's opening event.
    siteBarRevealFrame = requestAnimationFrame(() => {
        if (!busy()) document.body.classList.remove("siteBarsBusy");
    });
}

function InitSiteBars() {
    const home = document.getElementById("AbuHomeScreen");
    if (home?.dataset.checkoutResume) {
        const url = new URL(location.href);
        url.searchParams.delete("checkout");
        history.replaceState(history.state, "", url);
        setTimeout(() => sbload("StorefrontSb", "Scripts/AjaxHandler?theAction=Cart"), 0);
    }
    const member = document.getElementById("SiteBottomBarMember");
    const faq = document.getElementById("SiteBottomBarFaq");
    const topBar = document.getElementById("SiteTopBar");
    member.innerHTML = SiteTopBarSvg("member");
    member.setAttribute("aria-label", topBar.dataset.signedIn === "true" ? "אזור אישי" : "התחברות");
    faq.innerHTML = SiteTopBarSvg("faq");
    member.onclick = function () { SiteTopBarButtons.member.action(topBar); };
    faq.onclick = function () { sbload("BottomUp", "Caller?p1=FAQ"); };
    document.getElementById("CatalogBundleClose").onclick = function () { if (!CloseProductReviews() && !CloseProductStrainInfo() && !CloseBundleProductInfo()) CloseCatalogBundle(); };
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && (CloseProductReviews() || CloseProductStrainInfo() || CloseBundleProductInfo() || CloseCatalogBundle())) event.preventDefault();
    });

    function refresh(sidebar) {
        document.body.classList.toggle("siteBarSidebarOpen", Boolean(sidebar));
        UpdateSiteTopBar(sidebar);
        UpdateSiteBottomBar(sidebar);
    }

    function updateActiveBars() {
        refresh(controller.getActiveSlidebar());
    }

    function hideBarsBeforeAction(event) {
        const button = event.target.closest("button");
        if (!button || button.disabled || button.closest("#CatalogBundlePanel, #SiteBottomBarBuilderQuantity")) return;

        // Let the click handler run normally. If it starts a sidebar load or
        // transition, the shared lifecycle keeps the bars hidden.
        document.body.classList.add("siteBarsBusy");
        UpdateSiteBarsVisibility();
    }

    document.getElementById("TopActionBar")?.addEventListener("click", hideBarsBeforeAction, true);
    document.getElementById("SiteBottomBar")?.addEventListener("click", hideBarsBeforeAction, true);

    $(controller.events).on("opening closing", function () {
        siteBarTransitionCount++;
        UpdateSiteBarsVisibility();
    });
    $(controller.events).on("opened closed", function () {
        siteBarTransitionCount = Math.max(0, siteBarTransitionCount - 1);
        updateActiveBars();
        UpdateSiteBarsVisibility();
    });

    const observer = new MutationObserver(updateActiveBars);
    observer.observe(document.getElementById("MainBodyContent"), { childList: true });
    document.querySelectorAll("[off-canvas] > [id$='Content']").forEach(function (content) {
        observer.observe(content, { childList: true });
    });

    updateActiveBars();
}