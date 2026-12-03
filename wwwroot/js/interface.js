var currentlyOpenSidebar = "";
var sbRefresh = "";

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
function showElement(id) {
        var e = document.getElementById(id);

        e.style.display = 'block';
      
    }
function hideElement(id) {
        var e = document.getElementById(id);

        e.style.display = 'none';
    }
function toggle_visibility(id) {
        var e = document.getElementById(id);
        if (e.style.display == 'block')
            e.style.display = 'none';
        else
            e.style.display = 'block';
    }
function clearContent(id) {
        var e = document.getElementById(id);
            e.innerHTML = '';
    }
function EliminateElement(id) {
        var e = document.getElementById(id);
            e.outerHTML = '';
    }
function selectElementContents(el) {
        var body = document.body, range, sel;
        if (document.createRange && window.getSelection) {
            range = document.createRange();
            sel = window.getSelection();
            sel.removeAllRanges();
            try {
                range.selectNodeContents(el);
                sel.addRange(range);
            } catch (e) {
                range.selectNode(el);
                sel.addRange(range);
            }
            document.execCommand("copy");

        } else if (body.createTextRange) {
            range = body.createTextRange();
            range.moveToElementText(el);
            range.select();
            range.execCommand("Copy");
        }
        //alert('copied');
    }
function AjaxLoad(url, is_animate,afterAction) {
        is_animate = is_animate || "1";
        afterAction = afterAction || "";
        showElement('MainContentContainer');
        if(is_animate=="1"){
        showElement('ContentLoader');
        }

        if(currentlyOpenSidebar!=""){
            controller.close(currentlyOpenSidebar);
           AdjustMainView('right','CLOSE');
        }

        var xmlhttp = new XMLHttpRequest();
        xmlhttp.onreadystatechange = function () {
            if (this.readyState == 4 && this.status == 200) {
                
                
                document.getElementById("MainContentDiv").innerHTML = this.responseText;
                if(is_animate=="1"){
                hideElement('ContentLoader');
                      }
            if(afterAction=="ROUNDMONITOR"){
                StartRoundMonitor();
            }
                      
            }  console.log(this.responseText);
        };

        xmlhttp.open("GET", url, true);
        xmlhttp.send();
    }
function Notify(msg, msg_type) {
    msg_type = parseInt(msg_type || 1);

    var msg_color = "var(--background)";
    var msg_txt_color = "var(--green)";
    var msg_border_color = "var(--green)";
    var msg_border = "5px solid " + msg_border_color;
    var msg_border_radius = "10px";
    var showDuration = 3000;

    if (msg_type === 3) {
        msg_color = "var(--green)";
        msg_txt_color = "var(--background)";
    }
    else if (msg_type === 4) {
        msg_color = "#ffffcc";
        showDuration = 8000;
    }

    var myToast = Toastify({
        text: msg,
        duration: showDuration,
        gravity: "top",
        backgroundColor: msg_color
    });

    myToast.showToast();

    // This Toastify version inserts the new toast at the start of document.body.
    var toast = document.body.firstElementChild;

    if (toast && toast.classList.contains("toastify")) {
        toast.style.setProperty("color", msg_txt_color, "important");
        toast.style.setProperty("background", msg_color, "important");
        toast.style.setProperty("background-color", msg_color, "important");
        toast.style.setProperty("background-image", "none", "important");
        toast.style.setProperty("border", msg_border, "important");
        toast.style.setProperty("border-radius", msg_border_radius, "important");
        toast.style.setProperty("width", "80%", "important");
        toast.style.setProperty("max-width", "80%", "important");
        toast.style.setProperty("left", "50%", "important");
        toast.style.setProperty("right", "auto", "important");
        toast.style.setProperty("transform", "translateX(-50%)", "important");
        toast.style.setProperty("box-sizing", "border-box", "important");
        toast.style.setProperty("text-align", "center", "important");
    }
}

function BarNotify(msg, msg_type, standalone = false) {
    const message = String(msg ?? "").trim();
    if (!message) return;

    const type = Number.parseInt(msg_type, 10) || 1;
    const isError = type === 3;
    const duration = type === 4 ? 8000 : 3000;

    clearTimeout(BarNotify.timer);
    BarNotify.notice?.remove();

    const bar = document.getElementById("SiteBottomBar");
    const hasBar = !standalone && bar && !bar.hidden && bar.getClientRects().length > 0;
    const notice = document.createElement("div");

    notice.dir = "auto";
    notice.setAttribute("role", isError ? "alert" : "status");
    notice.textContent = message;

    Object.assign(notice.style, {
        position: hasBar ? "absolute" : "fixed",
        bottom: hasBar
            ? "calc(100% - 2px)"
            : standalone
                ? "var(--site-bottom-bar-space, calc(82px + env(safe-area-inset-bottom, 0px)))"
                : "calc(10px + env(safe-area-inset-bottom, 0px))",
        insetInline: "0",
        marginInline: "auto",
        width: "min(calc(100% - 24px), 600px)",
        boxSizing: "border-box",
        maxHeight: "40vh",
        overflowY: "auto",
        overflowWrap: "anywhere",
        whiteSpace: "pre-line",
        padding: "12px 16px",
        borderRadius: "14px",
        background: isError
            ? "var(--green, #104b3c)"
            : type === 4 ? "#ffffcc" : "var(--abu-soft, #f0f6f2)",
        color: isError ? "#fff" : "var(--green, #104b3c)",
        fontWeight: "600",
        lineHeight: "1.4",
        textAlign: "center",
        boxShadow: "0 4px 16px rgba(0, 0, 0, .18)",
        pointerEvents: "auto",
        zIndex: hasBar ? "2" : "1000000"
    });

    (hasBar ? bar : document.body).appendChild(notice);
    BarNotify.notice = notice;

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        notice.animate?.([
            { opacity: 0, transform: "translateY(12px)" },
            { opacity: 1, transform: "translateY(0)" }
        ], { duration: 180, easing: "ease-out" });
    }

    BarNotify.timer = setTimeout(() => {
        notice.remove();
        BarNotify.notice = null;
    }, duration);
}
function GoSlider(sliding_element,is_autoClose,theDelay,keepContent,justClose) {
    is_autoClose = is_autoClose || 1;
    theDelay = theDelay || 4000;
    keepContent = keepContent || 1;
    justClose = justClose || 0;

    if(justClose!=0)
    {
        SlideOut(sliding_element,keepContent);
    }
    else
    {
        showElement(sliding_element);
        SlideIn(sliding_element);

        if(is_autoClose==1)
        {
            setTimeout(function () { SlideOut(sliding_element,keepContent); }, theDelay);
        }    
    }
    
    }
function isHidden(el){
    return (el.offsetParent === null)
    }
function reOpenPanel(btn_id) {
        var btn = document.getElementById(btn_id);
        btn.click();
        setTimeout(btn.click(), 500);
        console.log(btn_id);
        
}
function Accordionize(elem){
    var acc = document.getElementById(elem);
    acc.classList.toggle("active");
    var panel = acc.nextElementSibling;
    if (panel.style.maxHeight){
      panel.style.maxHeight = null;
    } else {
      panel.style.maxHeight = panel.scrollHeight + "px";
    }
    console.log("ACCING: " + elem);
}
function Accordionize2(elem){
    var acc = document.getElementById(elem);
    acc.onclick = function() {
    this.classList.toggle("active");
    var panel = this.nextElementSibling;
    if (panel.style.maxHeight){
      panel.style.maxHeight = null;
    } else {
      panel.style.maxHeight = panel.scrollHeight + "px";
    } 
  }
}
function IsAccordion(elem)    {
    var acc = document.getElementById(elem);
    var panel = acc.nextElementSibling;
    if(panel.style.maxHeight!=null && panel.style.maxHeight!=0){
        console.log('t');
        return true;
    }
    else{
        console.log('f');
        return false;

    }
    }
function reOpenAccordion(accElem){
        
            Accordionize(accElem);
            setTimeout(function () { Accordionize(accElem); }, 500);    
        

    }
function reOpenSideBar(sbElem){
    controller.close(sbElem);
    
    currentlyOpenSidebar = "";
        setTimeout(function () { controller.open(sbElem); currentlyOpenSidebar = sbElem;}, 500);

}
const SiteSidebarParents = new Map();
const SiteSidebarRequests = new Map();

function OpenSiteSidebar(sidebar) {
    const active = controller.getActiveSlidebar();
    if (active === sidebar) return;

    const ancestors = GetSiteSidebarPath(active);
    if (!ancestors.includes(sidebar)) {
        SiteSidebarParents.set(sidebar, active || "");
    }
    controller.open(sidebar);
    currentlyOpenSidebar = sidebar;
}

function GetSiteSidebarPath(sidebar) {
    const path = [];
    while (sidebar && !path.includes(sidebar)) {
        path.push(sidebar);
        sidebar = SiteSidebarParents.get(sidebar);
    }
    return path;
}

function CancelSiteSidebarRequest(sidebar) {
    const request = SiteSidebarRequests.get(sidebar);
    if (!request) return;

    SiteSidebarRequests.delete(sidebar);
    if (request.loader) request.loader.style.display = "none";
    request.xhr.abort();
    if (typeof UpdateSiteBarsVisibility === "function") UpdateSiteBarsVisibility();
}

function FollowAbuLogin(status, loginUrl) {
    if (status !== 401 || !loginUrl) return false;
    const target = new URL(loginUrl, location.href);
    if (target.origin !== location.origin) return false;
    location.assign(target.href);
    return true;
}

function sbload(sideBar, url, loader_element, form_name, open_after_load) {
    const content = document.getElementById(sideBar + "Content");
    if (!content) return;

    const loader = document.getElementById(loader_element || sideBar + "Loader");
    const form = form_name && document.getElementById(form_name);
    const origin = controller.getActiveSlidebar();
    const xhr = new XMLHttpRequest();

    CancelSiteSidebarRequest(sideBar);
    SiteSidebarRequests.set(sideBar, { xhr, loader });
    if (typeof UpdateSiteBarsVisibility === "function") UpdateSiteBarsVisibility();

    if (!open_after_load) {
        if (origin !== sideBar) content.replaceChildren();
        OpenSiteSidebar(sideBar);
    }
    if (loader) loader.style.display = "block";

    xhr.onloadend = function () {
        if (SiteSidebarRequests.get(sideBar)?.xhr !== xhr) return;

        SiteSidebarRequests.delete(sideBar);
        if (loader) loader.style.display = "none";
        if (typeof UpdateSiteBarsVisibility === "function") UpdateSiteBarsVisibility();

        const active = controller.getActiveSlidebar();
        if (open_after_load ? active !== origin : active !== sideBar && currentlyOpenSidebar !== sideBar)
            return;

        if (FollowAbuLogin(xhr.status, xhr.getResponseHeader("X-Abu-Login"))) return;
        if (xhr.status !== 200) {
            Notify("לא ניתן לטעון את העמוד. נא לנסות שוב.", 3);
            return;
        }

        if (xhr.responseText.startsWith("!$!")) {
            const errorMessage = xhr.responseText.slice(3);
            const checkoutError = origin === "CheckoutSb" && document.getElementById("CheckoutFormError");
            const errorContainer = checkoutError || document.getElementById("ErrorMsgDiv");
            if (errorContainer) {
                errorContainer.innerHTML = errorMessage;
                if (checkoutError) checkoutError.scrollIntoView({ block: "nearest" });
            } else Notify(errorMessage, 3);
            return;
        }

        content.innerHTML = xhr.responseText;
        content.scrollTop = 0;
        if (open_after_load) OpenSiteSidebar(sideBar);
    };

    xhr.open(form_name ? "POST" : "GET", url, true);
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    xhr.send(form_name ? (form ? new FormData(form) : new FormData()) : null);
}

    function FixAccordion(elem){
    var acc = document.getElementById(elem);
    var panel = acc.nextElementSibling;
    setTimeout(function () { panel.style.maxHeight = panel.scrollHeight + "px"; }, 500);

}

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
