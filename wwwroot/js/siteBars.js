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
    home: { title: "דף הבית", action: function (bar) { location.assign(bar.dataset.homeUrl); } },
    back: { title: "חזרה", action: ControlButton }
};

const SiteTopBarConfig = {
    default: { right: ["member"], center: [], left: ["home"] },
    home: { right: [], center: [], left: ["notifications"] },
    builder: { right: ["back"], center: [], left: ["notifications"] },
    StorefrontSb: { right: ["back"], center: [], left: ["notifications"] },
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
    if (!sidebar && orderView) view = "builder";
    const config = SiteTopBarConfig[sidebar] || SiteTopBarConfig[view];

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
            button.innerHTML = SiteTopBarSvg(key);
            button.onclick = function () { item.action(bar); };
            group.appendChild(button);
        }
    }
}

function UpdateSiteBottomBar(sidebar) {
    const config = SiteBottomBarConfig[sidebar] ||
        (sidebar ? SiteBottomBarConfig.sidebar : SiteBottomBarConfig.default);

    const hasParent = Boolean(sidebar && SiteSidebarParents.get(sidebar));
    document.getElementById("SiteBottomBarActionLabel").textContent = hasParent ? "חזרה" : config.title;
    document.getElementById("SiteBottomBarAction").onclick = config.action;
    document.getElementById("SiteBottomBarMember").hidden = !config.showShortcuts;
    document.getElementById("SiteBottomBarFaq").hidden = !config.showShortcuts;
}

function InitSiteBars() {
    const member = document.getElementById("SiteBottomBarMember");
    const faq = document.getElementById("SiteBottomBarFaq");
    const topBar = document.getElementById("SiteTopBar");
    member.innerHTML = SiteTopBarSvg("member");
    member.setAttribute("aria-label", topBar.dataset.signedIn === "true" ? "אזור אישי" : "התחברות");
    faq.innerHTML = SiteTopBarSvg("faq");
    member.onclick = function () { SiteTopBarButtons.member.action(topBar); };
    faq.onclick = function () { sbload("BottomUp", "Caller?p1=FAQ"); };

    function refresh(sidebar) {
        document.body.classList.toggle("siteBarSidebarOpen", Boolean(sidebar));
        UpdateSiteTopBar(sidebar);
        UpdateSiteBottomBar(sidebar);
    }

    function updateActiveBars() {
        refresh(controller.getActiveSlidebar());
    }

    $(controller.events).on("opening", function (event, sidebar) { refresh(sidebar); });
    $(controller.events).on("opened closed", updateActiveBars);

    const observer = new MutationObserver(updateActiveBars);
    observer.observe(document.getElementById("MainBodyContent"), { childList: true });
    document.querySelectorAll("[off-canvas] > [id$='Content']").forEach(function (content) {
        observer.observe(content, { childList: true });
    });

    updateActiveBars();
}
