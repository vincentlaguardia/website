(function (root) {
  'use strict';
  function clamp(v,min,max){ return v<min?min:(v>max?max:v); }
  const TOPO_PALETTES = {
    survey: {
      stops: [[188,190,232],[120,140,220],[214,44,24],[255,214,0],[18,16,14]],
      line: [230,40,10]
    },
    classic: {
      stops: [[20,60,40],[70,120,50],[170,180,70],[150,110,60],[250,250,245]],
      line: [70,45,20]
    },
    thermal: {
      stops: [[10,10,90],[110,10,160],[220,30,90],[255,140,20],[255,240,60]],
      line: [255,255,255]
    },
    mono: {
      stops: [[250,250,248],[205,205,200],[150,150,146],[90,90,88],[15,15,15]],
      line: [0,0,0]
    }
  };

  // Per-pixel luma softened with a small separable box blur, so photo noise doesn't
  // flip pixels between bands or contour lines (which reads as speckle).
  function smoothedLuma(data,w,h){
    const n=w*h, R=4;
    let a=new Float32Array(n), b=new Float32Array(n);
    for(let i=0;i<n;i++) a[i]=0.299*data[i*4]+0.587*data[i*4+1]+0.114*data[i*4+2];
    for(let y=0;y<h;y++){
      const row=y*w;
      for(let x=0;x<w;x++){
        let sum=0,c=0;
        for(let k=-R;k<=R;k++){ const xx=x+k; if(xx>=0&&xx<w){ sum+=a[row+xx]; c++; } }
        b[row+x]=sum/c;
      }
    }
    for(let x=0;x<w;x++){
      for(let y=0;y<h;y++){
        let sum=0,c=0;
        for(let k=-R;k<=R;k++){ const yy=y+k; if(yy>=0&&yy<h){ sum+=b[yy*w+x]; c++; } }
        a[y*w+x]=sum/c;
      }
    }
    return a;
  }

  function applyTopographic(data,width,height,opts){
    const { levels, spacing, thickness, strength, paletteName } = opts;
    const s = clamp(strength/100,0,1);
    if(s<=0) return;
    const palette = TOPO_PALETTES[paletteName] || TOPO_PALETTES.survey;
    const stops = palette.stops;
    const [lr,lg,lb] = palette.line;
    const lumMap = smoothedLuma(data,width,height);
    for(let i=0;i<data.length;i+=4){
      const r=data[i], g=data[i+1], b=data[i+2];
      const lum = lumMap[i>>2];
      const band = clamp(Math.floor(lum/256*levels),0,levels-1);
      const stopIdx = Math.min(stops.length-1, Math.floor(band/levels*stops.length));
      let nr=stops[stopIdx][0], ng=stops[stopIdx][1], nb=stops[stopIdx][2];
      const modv = Math.floor(lum) % spacing;
      if(modv < thickness){ nr=lr; ng=lg; nb=lb; }
      data[i]   = r*(1-s)+nr*s;
      data[i+1] = g*(1-s)+ng*s;
      data[i+2] = b*(1-s)+nb*s;
    }
  }

  // Technochrome: mirrors the Technochrome app's photo mode. Colors are grouped by (blurred) hue and lightness, and
  // each group gets a stable pseudo-random hue anomaly and a pastel-or-neon flip. A sets how strongly saturation and
  // lightness move toward those pastel/neon targets; B widens the hue anomalies and how many groups turn pastel.
  // Worked out from a lightly blurred copy so compression noise is not amplified, then applied as a delta to each
  // original pixel, keeping its fine detail.
  function applyTechnochrome(data, w, h, aVal, bVal){
    const tA = Math.max(0, Math.min(100, aVal)) / 100, wB = Math.max(0, Math.min(180, bVal)) / 100;
    const smooth = (e0, e1, v) => { const u = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return u * u * (3 - 2 * u); };
    const hue2 = (p, q, tt) => {
      tt = (tt + 1) % 1;
      if(tt < 1/6) return p + (q - p) * 6 * tt;
      if(tt < 1/2) return q;
      if(tt < 2/3) return p + (q - p) * (2/3 - tt) * 6;
      return p;
    };
    const toHSL = (r, g, b) => {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      const l = (mx + mn) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      let hh = 0;
      if(d){
        if(mx === r) hh = ((g - b) / d + 6) % 6; else if(mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4;
        hh *= 60;
      }
      return [hh, s, l];
    };
    // Separable box blur of the colors (radius covers an 8px compression block).
    const r = Math.max(3, Math.round(Math.max(w, h) / 120));
    const n = 2 * r + 1, px = w * h;
    let cur = new Float32Array(px * 3);
    for(let p = 0; p < px; p++){ cur[p*3] = data[p*4]; cur[p*3+1] = data[p*4+1]; cur[p*3+2] = data[p*4+2]; }
    for(let pass = 0; pass < 2; pass++){
      const out = new Float32Array(px * 3);
      const horiz = pass === 0, len = horiz ? w : h, lines = horiz ? h : w;
      for(let ln = 0; ln < lines; ln++){
        for(let c = 0; c < 3; c++){
          const at = k => { const q = Math.min(len - 1, Math.max(0, k)); return cur[((horiz ? ln * w + q : q * w + ln)) * 3 + c]; };
          let sum = 0;
          for(let k = -r; k <= r; k++) sum += at(k);
          for(let k = 0; k < len; k++){
            out[((horiz ? ln * w + k : k * w + ln)) * 3 + c] = sum / n;
            sum += at(k + r + 1) - at(k - r);
          }
        }
      }
      cur = out;
    }
    const hashN = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
    // Smooth value noise over (hue, lightness) so similar colors move together without hard bucket edges.
    const noise = (hx, ly, salt) => {
      const x0 = Math.floor(hx), y0 = Math.floor(ly), fx = smooth(0, 1, hx - x0), fy = smooth(0, 1, ly - y0);
      const g = (xi, yi) => hashN(((xi % 12) + 12) % 12 + salt, yi + salt * 0.37);
      const top = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * fx, bot = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * fx;
      return Math.min(1, Math.max(0, 0.5 + (top + (bot - top) * fy - 0.5) * 1.8));
    };
    for(let p = 0; p < px; p++){
      const [bh, bs, bl] = toHSL(cur[p*3] / 255, cur[p*3+1] / 255, cur[p*3+2] / 255);
      const sw = Math.min(1, bs * 4);
      const hx = bh / 30, ly = bl * 4;
      const jA = noise(hx, ly, 0), jB = noise(hx, ly, 101), jC = noise(hx, ly, 202);
      const jD = noise(hx, ly, 303), jE = noise(hx, ly, 404);
      const dHue = sw * (jC - 0.5) * (80 + wB * 220);
      const pastel = smooth(-0.05, 0.05, jD - (0.38 + jE * 0.24 * wB));
      const tSat = pastel * (50 + jA * 30) / 100 + (1 - pastel) * (92 + jA * 8) / 100;
      const tLight = pastel * (72 + jB * 16) / 100 + (1 - pastel) * (47 + jB * 20) / 100;
      const k = pastel * 0.72 + (1 - pastel) * 0.8;
      const newS = tSat * k * tA + bs * (1 - k * tA);
      const newL = tLight * k * tA + bl * (1 - k * tA);
      const i = p * 4;
      let [oh, os, ol] = toHSL(data[i] / 255, data[i+1] / 255, data[i+2] / 255);
      oh = (oh + dHue + 360) % 360;
      os = Math.max(0, Math.min(1, os + (newS - bs) * Math.max(sw, 0.35)));
      ol = Math.max(0, Math.min(1, ol + (newL - bl) * Math.max(sw, 0.35)));
      const q = ol < 0.5 ? ol * (1 + os) : ol + os - ol * os, pp = 2 * ol - q, hn = oh / 360;
      data[i]   = hue2(pp, q, hn + 1/3) * 255;
      data[i+1] = hue2(pp, q, hn) * 255;
      data[i+2] = hue2(pp, q, hn - 1/3) * 255;
    }
  }

  root.EchoColorEffects = { applyTopographic, applyTechnochrome };
})(globalThis);
