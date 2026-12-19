/* Opens the one shared Color Diary (apps/macro-diary) as an overlay inside any app. */
(function(){
  const BASE = document.currentScript.src.replace(/embed\.js[^/]*$/, '');
  const KEYS = { desktop:'desktop.diary', chroma:'chroma.diary', echo:'echo-trail.diary', rld:'rld.diary' };
  const MAX = 100;
  let overlay = null, frame = null, onPick = null, onClose = null, closeOnPick = true;

  function injectStyle(){
    if(document.getElementById('shared-diary-style')) return;
    const st = document.createElement('style');
    st.id = 'shared-diary-style';
    st.textContent =
      '#shared-diary-overlay{position:fixed;inset:0;z-index:100000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);}' +
      '#shared-diary-overlay.show{display:flex;}' +
      '#shared-diary-box{display:flex;flex-direction:column;width:min(480px,94vw);height:min(600px,92vh);background:#c0c0c0;padding:3px;' +
        'box-shadow:inset -1px -1px 0 #000,inset 1px 1px 0 #fff,inset -2px -2px 0 #808080,inset 2px 2px 0 #dfdfdf;}' +
      '#shared-diary-title{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(90deg,#3b1c54,#cebade);color:#fff;font:bold 13px Tahoma,Arial,sans-serif;padding:3px 4px 3px 6px;flex:0 0 auto;}' +
      '#shared-diary-close{width:22px;height:20px;line-height:18px;text-align:center;background:#c0c0c0;color:#000;cursor:pointer;' +
        'box-shadow:inset -1px -1px 0 #000,inset 1px 1px 0 #fff;}' +
      '#shared-diary-frame{flex:1;min-height:0;width:100%;border:0;background:#c0c0c0;}';
    document.head.appendChild(st);
  }

  function build(){
    if(overlay) return;
    injectStyle();
    overlay = document.createElement('div');
    overlay.id = 'shared-diary-overlay';
    overlay.innerHTML = '<div id="shared-diary-box"><div id="shared-diary-title"><span>Color Diary</span>' +
      '<div id="shared-diary-close" title="Close">&times;</div></div><iframe id="shared-diary-frame" title="Color Diary"></iframe></div>';
    document.body.appendChild(overlay);
    frame = overlay.querySelector('iframe');
    overlay.addEventListener('mousedown', e => { if(e.target === overlay) api.close(); });
    overlay.querySelector('#shared-diary-close').addEventListener('click', () => api.close());
    window.addEventListener('message', e => {
      if(e.origin !== window.location.origin || !frame || e.source !== frame.contentWindow || !e.data) return;
      if(e.data.type === 'macro-diary-close') api.close();
      else if(e.data.type === 'macro-diary-save-to-desktop'){
        if(window.self === window.top){
          alert('Export to Desktop is only available inside the virtual desktop.');
          return;
        }
        window.parent.postMessage(e.data, window.location.origin);
      }
      else if(e.data.type === 'macro-diary-use' && onPick){
        onPick(e.data.hex);
        if(closeOnPick) api.close();
      }
    });
  }

  const api = {
    // opts: { app: 'rld'|'echo'|'chroma'|'desktop', onPick(hex), onClose(), closeOnPick }
    open(opts){
      opts = opts || {};
      build();
      onPick = typeof opts.onPick === 'function' ? opts.onPick : null;
      onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
      closeOnPick = opts.closeOnPick !== false;
      frame.src = BASE + 'index.html?app=' + encodeURIComponent(opts.app || 'desktop');
      overlay.classList.add('show');
    },
    close(){
      if(!overlay) return;
      overlay.classList.remove('show');
      frame.src = 'about:blank';
      const cb = onClose;
      onPick = null; onClose = null;
      if(cb) cb();
    },
    isOpen(){ return !!overlay && overlay.classList.contains('show'); },
    // Appends a color to an app's list in the shared diary. Returns false if the list is full.
    add(app, color){
      const key = KEYS[app] || KEYS.desktop;
      let arr;
      try { arr = JSON.parse(localStorage.getItem(key)) || []; } catch(e){ arr = []; }
      if(arr.length >= MAX){ alert('Diary is full (' + MAX + ' colors max). Delete some to add more.'); return false; }
      arr.push({ hex:color.hex, r:color.r, g:color.g, b:color.b });
      localStorage.setItem(key, JSON.stringify(arr));
      return true;
    }
  };
  window.SharedDiary = api;
})();
