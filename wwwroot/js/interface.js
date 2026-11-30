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
function Notify(msg, msg_type){
      msg_type = msg_type || 1;
        var bgColors = [
    "linear-gradient(to right, #00b09b, #96c93d)",
    "linear-gradient(to right, #ff5f6d, #ffc371)"
],
    i = 0;

// Options for the toast
var options = {
    text: msg,
    duration: 2500,
    callback: function () {
        this.remove();
        Toastify.reposition();
    },
    close: true,
    backgroundColor: "linear-gradient(to right, #00b09b, #96c93d)"
};

// Initializing the toast
var myToast = Toastify(options);

// Toast after delay
/*setTimeout(function () {
    myToast.showToast();
}, 3000);

setTimeout(function () {
    Toastify({
        text: "Highly customizable",
        gravity: "bottom",
        positionLeft: true,
        close: true,
        backgroundColor: "linear-gradient(to right, #ff5f6d, #ffc371)"
    }).showToast();
}, 2000);
*/

/*
Toastify({
    text: "Pure JavaScript Toasts",
    gravity: "bottom",
    positionLeft: false,
    backgroundColor: "#0f3443"
}).showToast();

// Displaying toast on manual action `Try`
document.getElementById('new-toast').addEventListener('click', function () {
    Toastify({
        text: "This is a toast",
        duration: 3000,
        backgroundColor: bgColors[i]
    }).showToast();
    i = i ? 0 : 1;
});

*/

Toastify({
    text: msg,
    duration: 4500,
    destination: 'https://github.com/apvarun/toastify-js',
    newWindow: true,
    gravity: "top",
    positionLeft: true
}).showToast();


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

    if (!open_after_load) {
        if (origin !== sideBar) content.replaceChildren();
        OpenSiteSidebar(sideBar);
    }
    if (loader) loader.style.display = "block";

    xhr.onloadend = function () {
        if (SiteSidebarRequests.get(sideBar)?.xhr !== xhr) return;

        SiteSidebarRequests.delete(sideBar);
        if (loader) loader.style.display = "none";

        const active = controller.getActiveSlidebar();
        if (open_after_load ? active !== origin : active !== sideBar && currentlyOpenSidebar !== sideBar)
            return;

        if (xhr.status !== 200) {
            Notify("לא ניתן לטעון את העמוד. נא לנסות שוב.", 3);
            return;
        }

        if (xhr.responseText.startsWith("!$!")) {
            const errorMessage = xhr.responseText.slice(3);
            const errorContainer = document.getElementById("ErrorMsgDiv");
            if (errorContainer) errorContainer.innerHTML = errorMessage;
            else Notify(errorMessage, 3);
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
