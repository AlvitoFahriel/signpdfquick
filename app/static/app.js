(function(){
"use strict";
pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

var $=function(s){return document.querySelector(s)};

/* DOM */
var dropzone=$("#dropzone"),fileInput=$("#file-input"),
    uploadZone=$("#upload-zone"),pdfSection=$("#pdf-section"),sigSection=$("#sig-section"),dlSection=$("#download-section"),
    pdfCanvas=$("#pdf-canvas"),pdfCtx=pdfCanvas.getContext("2d"),
    sigCanvas=$("#sig-canvas"),sigCtx=sigCanvas.getContext("2d"),
    sigOverlay=$("#sig-overlay"),sigImg=$("#sig-img"),sigResize=$("#sig-resize"),sigRemoveBtn=$("#sig-remove"),
    prevPage=$("#prev-page"),nextPage=$("#next-page"),pageInfo=$("#page-info"),
    zoomIn=$("#zoom-in"),zoomOut=$("#zoom-out"),zoomFit=$("#zoom-fit"),
    btnChange=$("#btn-change"),btnClear=$("#btn-clear"),btnSaveSig=$("#btn-save-sig"),
    btnApply=$("#btn-apply"),btnDownload=$("#btn-download"),btnAnother=$("#btn-another"),
    penSize=$("#pen-size");

/* State */
var pdfDoc=null,pdfBytes=null,curPage=1,totalPages=1,scale=1,fitScale=1;
var MIN_SCALE=0.3;
var sigDataURL=null,sigSaved=false,sigPlaced=false,sigPage=1;
var sigColor="#000000",sigWidth=2.5;
var sigX=30,sigY=100,sigW=180,sigH=72;

/* ---------- helpers ---------- */
function show(el){el.style.display="";}
function hide(el){el.style.display="none";}
function sizeSigCanvas(){
    var w=$("#sig-pad-wrap");
    var rect=w.getBoundingClientRect();
    sigCanvas.width=rect.width;
    sigCanvas.height=Math.max(140,Math.min(rect.width*0.42,200));
}
function dataURLtoUint8(dataURL){
    var b64=dataURL.split(",")[1];
    var bin=atob(b64);
    var arr=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++){arr[i]=bin.charCodeAt(i);}
    return arr;
}

/* ---------- file input ---------- */
dropzone.addEventListener("click",function(){fileInput.click();});
dropzone.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" ")fileInput.click();});
dropzone.addEventListener("dragover",function(e){e.preventDefault();dropzone.classList.add("dragover");});
dropzone.addEventListener("dragleave",function(){dropzone.classList.remove("dragover");});
dropzone.addEventListener("drop",function(e){
    e.preventDefault();dropzone.classList.remove("dragover");
    var f=e.dataTransfer.files[0];
    if(f&&f.type==="application/pdf")loadFile(f);
});
fileInput.addEventListener("change",function(){if(fileInput.files[0])loadFile(fileInput.files[0]);});

function loadFile(file){
    var reader=new FileReader();
    reader.onload=function(e){
        /* Keep a clean copy — pdf.js may detach the original ArrayBuffer */
        var raw=new Uint8Array(e.target.result);
        pdfBytes=new Uint8Array(raw);
        openPdf(raw);
    };
    reader.readAsArrayBuffer(file);
}

/* ---------- PDF ---------- */
function calcFitScale(page){
    var vp=page.getViewport({scale:1});
    var container=pdfSection.querySelector(".pdf-scroll");
    var cw=container.clientWidth-20;
    return Math.max(MIN_SCALE,cw/vp.width);
}

function updateZoomBtns(){
    /* disable + when at or above fitScale (max), disable - when at or below MIN_SCALE */
    zoomIn.disabled=(scale>=fitScale-0.01);
    zoomOut.disabled=(scale<=MIN_SCALE+0.01);
}

async function openPdf(data){
    pdfDoc=await pdfjsLib.getDocument({data:data}).promise;
    totalPages=pdfDoc.numPages;curPage=1;
    sigPlaced=false;hide(sigOverlay);btnApply.disabled=true;
    /* compute fit scale */
    var page=await pdfDoc.getPage(1);
    fitScale=calcFitScale(page);
    scale=fitScale;
    renderPage(curPage);
    hide(uploadZone);show(pdfSection);show(sigSection);hide(dlSection);
    sizeSigCanvas();
}

async function renderPage(num){
    var page=await pdfDoc.getPage(num);
    var vp=page.getViewport({scale:scale});
    pdfCanvas.width=vp.width;pdfCanvas.height=vp.height;
    await page.render({canvasContext:pdfCtx,viewport:vp}).promise;
    pageInfo.textContent=num+" / "+totalPages;
    if(sigPlaced&&sigPage===curPage){show(sigOverlay);}else{hide(sigOverlay);}
    updateZoomBtns();
}

prevPage.addEventListener("click",function(){if(curPage>1){curPage--;renderPage(curPage);}});
nextPage.addEventListener("click",function(){if(curPage<totalPages){curPage++;renderPage(curPage);}});
zoomIn.addEventListener("click",function(){
    var next=Math.min(scale+0.15,fitScale);
    if(next<=scale)return;
    scale=next;renderPage(curPage);
});
zoomOut.addEventListener("click",function(){
    var next=Math.max(scale-0.15,MIN_SCALE);
    if(next>=scale)return;
    scale=next;renderPage(curPage);
});
zoomFit.addEventListener("click",async function(){
    if(!pdfDoc)return;
    var page=await pdfDoc.getPage(curPage);
    fitScale=calcFitScale(page);scale=fitScale;renderPage(curPage);
});
btnChange.addEventListener("click",function(){
    pdfDoc=null;pdfBytes=null;sigPlaced=false;hide(sigOverlay);
    fileInput.value="";hide(pdfSection);hide(sigSection);hide(dlSection);show(uploadZone);
});

/* ---------- signature pad ---------- */
var drawing=false,lastX=0,lastY=0;
function sigPos(e){
    var r=sigCanvas.getBoundingClientRect();
    var sx=sigCanvas.width/r.width,sy=sigCanvas.height/r.height;
    var t=e.touches?e.touches[0]:e;
    return[(t.clientX-r.left)*sx,(t.clientY-r.top)*sy];
}
function startDraw(e){e.preventDefault();drawing=true;var p=sigPos(e);lastX=p[0];lastY=p[1];}
function moveDraw(e){
    if(!drawing)return;e.preventDefault();
    var p=sigPos(e);
    sigCtx.strokeStyle=sigColor;sigCtx.lineWidth=sigWidth;
    sigCtx.lineCap="round";sigCtx.lineJoin="round";
    sigCtx.beginPath();sigCtx.moveTo(lastX,lastY);sigCtx.lineTo(p[0],p[1]);sigCtx.stroke();
    lastX=p[0];lastY=p[1];
}
function endDraw(){drawing=false;}

sigCanvas.addEventListener("mousedown",startDraw);
sigCanvas.addEventListener("mousemove",moveDraw);
sigCanvas.addEventListener("mouseup",endDraw);
sigCanvas.addEventListener("mouseleave",endDraw);
sigCanvas.addEventListener("touchstart",startDraw,{passive:false});
sigCanvas.addEventListener("touchmove",moveDraw,{passive:false});
sigCanvas.addEventListener("touchend",endDraw);

btnClear.addEventListener("click",function(){
    sigCtx.clearRect(0,0,sigCanvas.width,sigCanvas.height);
    sigDataURL=null;sigSaved=false;btnApply.disabled=true;
    hide(sigOverlay);sigPlaced=false;
});

/* colors */
document.querySelectorAll(".cswatch").forEach(function(b){
    b.addEventListener("click",function(){
        document.querySelectorAll(".cswatch").forEach(function(x){x.classList.remove("active");});
        b.classList.add("active");sigColor=b.dataset.c;
    });
});
penSize.addEventListener("input",function(){sigWidth=parseFloat(penSize.value);});

/* save signature */
btnSaveSig.addEventListener("click",function(){
    var d=sigCtx.getImageData(0,0,sigCanvas.width,sigCanvas.height);
    var hasContent=false;
    for(var i=3;i<d.data.length;i+=4){if(d.data[i]>0){hasContent=true;break;}}
    if(!hasContent){alert("Please draw your signature first.");return;}
    sigDataURL=sigCanvas.toDataURL("image/png");
    sigSaved=true;btnApply.disabled=false;
    /* flash feedback */
    btnSaveSig.textContent="Saved!";
    setTimeout(function(){btnSaveSig.textContent="Save Signature";},1200);
    /* increment signature counter on server */
    fetch("/stats/signature",{method:"POST"}).then(function(r){return r.json();}).then(applyStats).catch(function(){});
});

/* apply to pdf */
btnApply.addEventListener("click",function(){
    if(!sigSaved||!sigDataURL)return;
    sigImg.src=sigDataURL;
    sigPage=curPage;
    sigX=30;sigY=pdfCanvas.height-120;
    sigW=180;sigH=72;
    applySigPos();show(sigOverlay);sigPlaced=true;
});

function applySigPos(){
    sigOverlay.style.left=sigX+"px";sigOverlay.style.top=sigY+"px";
    sigOverlay.style.width=sigW+"px";sigOverlay.style.height=sigH+"px";
}

/* ---------- drag overlay ---------- */
var dragging=false,dOffX=0,dOffY=0;
sigOverlay.addEventListener("pointerdown",function(e){
    if(e.target===sigResize||e.target===sigRemoveBtn)return;
    dragging=true;
    var r=sigOverlay.getBoundingClientRect();
    dOffX=e.clientX-r.left;dOffY=e.clientY-r.top;
    sigOverlay.setPointerCapture(e.pointerId);e.preventDefault();
});
sigOverlay.addEventListener("pointermove",function(e){
    if(!dragging)return;e.preventDefault();
    var c=$("#pdf-wrapper").getBoundingClientRect();
    var nx=e.clientX-c.left-dOffX,ny=e.clientY-c.top-dOffY;
    nx=Math.max(0,Math.min(nx,pdfCanvas.width-sigW));
    ny=Math.max(0,Math.min(ny,pdfCanvas.height-sigH));
    sigX=nx;sigY=ny;applySigPos();
});
sigOverlay.addEventListener("pointerup",function(){dragging=false;});

/* resize */
var resizing=false,rsX=0,rsY=0,rsW=0,rsH=0;
sigResize.addEventListener("pointerdown",function(e){
    e.stopPropagation();resizing=true;
    rsX=e.clientX;rsY=e.clientY;rsW=sigW;rsH=sigH;
    sigResize.setPointerCapture(e.pointerId);
});
sigResize.addEventListener("pointermove",function(e){
    if(!resizing)return;e.preventDefault();
    sigW=Math.max(50,rsW+(e.clientX-rsX));
    sigH=Math.max(20,rsH+(e.clientY-rsY));
    applySigPos();
});
sigResize.addEventListener("pointerup",function(){resizing=false;});

sigRemoveBtn.addEventListener("click",function(e){
    e.stopPropagation();hide(sigOverlay);sigPlaced=false;
});

/* ---------- download ---------- */
/* show download section when sig is placed + user scrolls down to see it */
window._checkDownloadReady=function(){
    if(sigPlaced){show(dlSection);}
};
/* observe sig placement */
var origApply=btnApply.onclick;
btnApply.addEventListener("click",function(){show(dlSection);});

btnDownload.addEventListener("click",async function(){
    if(!pdfBytes||!sigDataURL){alert("Missing PDF or signature data.");return;}
    btnDownload.disabled=true;btnDownload.textContent="Preparing...";
    try{
        /* 1. Load original PDF from our clean copy */
        var doc=await PDFLib.PDFDocument.load(pdfBytes,{ignoreEncryption:true});

        /* 2. Convert signature data-URL to raw PNG bytes */
        var pngBytes=dataURLtoUint8(sigDataURL);

        /* 3. Embed PNG into PDF document */
        var img=await doc.embedPng(pngBytes);

        /* 4. Calculate PDF coordinates from canvas coordinates */
        var pg=doc.getPage(sigPage-1);
        var sz=pg.getSize();
        var cw=pdfCanvas.width,ch=pdfCanvas.height;

        var pdfX=(sigX/cw)*sz.width;
        var pdfW=(sigW/cw)*sz.width;
        var pdfH=(sigH/ch)*sz.height;
        /* PDF origin is bottom-left; canvas origin is top-left */
        var pdfY=sz.height-((sigY/ch)*sz.height)-pdfH;

        pg.drawImage(img,{x:pdfX,y:pdfY,width:pdfW,height:pdfH});

        /* 5. Save modified PDF */
        var out=await doc.save();

        /* 6. Trigger browser download */
        var blob=new Blob([out],{type:"application/pdf"});
        var url=URL.createObjectURL(blob);
        var a=document.createElement("a");
        a.href=url;
        a.download="signed-document.pdf";
        document.body.appendChild(a);
        a.click();
        /* Delay cleanup so the browser has time to start the download */
        setTimeout(function(){a.remove();URL.revokeObjectURL(url);},3000);

        /* increment pdf counter on server */
        fetch("/stats/pdf",{method:"POST"}).then(function(r){return r.json();}).then(applyStats).catch(function(){});
    }catch(err){
        console.error("PDF Download Error:",err);
        alert("Error creating signed PDF: "+err.message+"\nPlease try again.");
    }
    btnDownload.disabled=false;btnDownload.innerHTML="&#11015; Download Signed PDF";
});

btnAnother.addEventListener("click",function(){
    pdfDoc=null;pdfBytes=null;sigPlaced=false;sigSaved=false;sigDataURL=null;
    hide(sigOverlay);sigCtx.clearRect(0,0,sigCanvas.width,sigCanvas.height);
    fileInput.value="";btnApply.disabled=true;
    hide(pdfSection);hide(sigSection);hide(dlSection);show(uploadZone);
});

/* ---------- counters (server-backed) ---------- */
var lastNums={users:0,pdfs:0,signatures:0};

function animNum(el,from,to){
    if(from===to){el.textContent=to.toLocaleString();return;}
    var dur=900,t0=performance.now();
    function tick(now){
        var p=Math.min((now-t0)/dur,1);var e=1-Math.pow(1-p,3);
        el.textContent=Math.floor(from+(to-from)*e).toLocaleString();
        if(p<1)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

function applyStats(s){
    animNum($("#c-signed"),lastNums.pdfs,s.pdfs||0);
    animNum($("#c-users"),lastNums.users,s.users||0);
    animNum($("#c-sigs"),lastNums.signatures,s.signatures||0);
    lastNums={users:s.users||0,pdfs:s.pdfs||0,signatures:s.signatures||0};
}

function fetchStats(){
    fetch("/stats").then(function(r){return r.json();}).then(applyStats).catch(function(){});
}

function initCounters(){
    /* register visit */
    fetch("/stats/user",{method:"POST"}).then(function(r){return r.json();}).then(applyStats).catch(function(){fetchStats();});
    /* poll every 5 s */
    setInterval(fetchStats,5000);
}

/* ---------- resize handler ---------- */
window.addEventListener("resize",function(){
    if(sigSection.style.display!=="none")sizeSigCanvas();
    /* recalc fitScale on window resize so max zoom stays correct */
    if(pdfDoc){
        pdfDoc.getPage(curPage).then(function(page){
            fitScale=calcFitScale(page);
            if(scale>fitScale){scale=fitScale;}
            renderPage(curPage);
        });
    }
});

/* ---------- init ---------- */
initCounters();
})();
