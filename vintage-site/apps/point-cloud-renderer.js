function paintPointCloud(data, width, height, points, dotSize = 1){
  const size = Math.min(2, Math.max(1, Math.round(dotSize)));
  data.fill(0);
  for(let i = 3; i < data.length; i += 4) data[i] = 255;
  for(let i = 0; i < points.length; i += 5){
    const x = Math.floor(points[i] * width - (size - 1) / 2);
    const y = Math.floor(points[i + 1] * height - (size - 1) / 2);
    for(let py = Math.max(0, y); py < Math.min(height, y + size); py++){
      for(let px = Math.max(0, x); px < Math.min(width, x + size); px++){
        const offset = (py * width + px) * 4;
        data[offset] = points[i + 2];
        data[offset + 1] = points[i + 3];
        data[offset + 2] = points[i + 4];
      }
    }
  }
}

function createPointCloudRenderer(buildPoints, getDepthState){
  const cache = new Map();
  let sourceCanvas, sampleCanvas;
  const samePixels = (a, b) => {
    if(a.length !== b.length) return false;
    for(let i = 0; i < a.length; i++) if(a[i] !== b[i]) return false;
    return true;
  };
  return (data, width, height, options, cacheKey = 'default', reuseGeometry = false) => {
    if(options.density <= 0) return;
    const signature = JSON.stringify([options.density, options.rotH, options.rotV, options.panX, options.panY, options.zoom]);
    const depth = getDepthState();
    let entry = cache.get(cacheKey);
    const matches = entry && entry.signature === signature && entry.depthMap === depth.map && entry.depthKey === depth.key;
    if(!reuseGeometry || !matches){
      let pixels = data, sampleWidth = width, sampleHeight = height;
      if(Math.max(width, height) > 700){
        if(!sourceCanvas){
          sourceCanvas = document.createElement('canvas');
          sampleCanvas = document.createElement('canvas');
        }
        const scale = 700 / Math.max(width, height);
        sampleWidth = Math.max(1, Math.round(width * scale));
        sampleHeight = Math.max(1, Math.round(height * scale));
        if(sourceCanvas.width !== width || sourceCanvas.height !== height){
          sourceCanvas.width = width; sourceCanvas.height = height;
        }
        sourceCanvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
        if(sampleCanvas.width !== sampleWidth || sampleCanvas.height !== sampleHeight){
          sampleCanvas.width = sampleWidth; sampleCanvas.height = sampleHeight;
        }
        const ctx = sampleCanvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, sampleWidth, sampleHeight);
        ctx.drawImage(sourceCanvas, 0, 0, sampleWidth, sampleHeight);
        pixels = ctx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      }
      const samePixelsAsEntry = entry && entry.width === sampleWidth && entry.height === sampleHeight && samePixels(entry.pixels, pixels);
      if(!matches || !samePixelsAsEntry){
        // The base cache holds rotation-independent work; it only survives while the sampled pixels are unchanged.
        const baseCache = samePixelsAsEntry ? entry.baseCache : {};
        const built = buildPoints(pixels, sampleWidth, sampleHeight, options.density,
          options.rotH, options.rotV, options.panX, options.panY, options.zoom, baseCache);
        const points = new Float32Array(built.length * 5);
        built.forEach((point, i) => {
          points[i * 5] = point.x / sampleWidth;
          points[i * 5 + 1] = point.y / sampleHeight;
          points[i * 5 + 2] = point.r;
          points[i * 5 + 3] = point.g;
          points[i * 5 + 4] = point.b;
        });
        entry = { signature, points, pixels: samePixelsAsEntry ? entry.pixels : new Uint8ClampedArray(pixels),
          width: sampleWidth, height: sampleHeight, baseCache, depthMap: depth.map, depthKey: depth.key };
        cache.set(cacheKey, entry);
        if(cache.size > 8) cache.delete(cache.keys().next().value);
      }
    }
    paintPointCloud(data, width, height, entry.points, options.dotSize);
  };
}
