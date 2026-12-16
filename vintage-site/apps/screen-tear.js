function applyScreenTear(data,width,height,amount,shiftPercent,position,density,shiftVariance,asymmetry=0,lineweight=1,average=50){
  if(amount<=0 || shiftPercent<=0 || width<=0 || height<=0) return;
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const copy = new Uint8ClampedArray(data);
  const bandCount = clamp(Math.round(density), 1, 12);
  // average 50 keeps the original thickness; each 20 steps doubles or halves it
  const averageScale = Math.pow(2, (clamp(average,0,100)-50)/20);
  const baseBandHeight = Math.max(2, Math.round(height*(0.005+(amount/100)*0.035)*averageScale));
  const centerY = (clamp(position, 0, 100)/100)*(height-1);
  const spacing = bandCount === 1 ? 0 : Math.min(height*0.045, Math.max(0, (height-baseBandHeight)/(bandCount-1)));
  const variance = clamp(shiftVariance, 0, 100)/100;
  const asymmetryAmount = clamp(asymmetry, 0, 100)/100;
  // the base height is the thinnest band; at full asymmetry a band can be up to 8x thicker
  const seamGapPad = 4;
  const heights = [];
  for(let t=0;t<bandCount;t++){
    heights.push(Math.min(height, Math.max(2, Math.round(baseBandHeight*(1+Math.random()*asymmetryAmount*7)))));
  }
  const offsets = [0];
  for(let t=1;t<bandCount;t++){
    const randomGap = spacing*(1+(Math.random()*2-1)*asymmetryAmount*0.75);
    // thick bands push their neighbours apart so they never merge
    const gap = Math.max(randomGap, (heights[t-1]+heights[t])/2+seamGapPad);
    offsets.push(offsets[t-1]+gap);
  }
  const groupSpread = offsets[bandCount-1];
  const groupTop = clamp(centerY-groupSpread/2, 0, Math.max(0, height-1-groupSpread));
  const seamHeight = clamp(Math.round(lineweight), 0, 4);
  const drawSeam = y => {
    for(let s=0;s<seamHeight && y+s<height;s++){
      for(let x=0;x<width;x++){
        if(Math.random()<0.7){
          const idx=((y+s)*width+x)*4;
          const bright = 195+Math.random()*60;
          data[idx]=bright; data[idx+1]=bright; data[idx+2]=bright;
        }
      }
    }
  };

  for(let t=0;t<bandCount;t++){
    const bandHeight = heights[t];
    const startY = clamp(Math.round(groupTop+offsets[t]-bandHeight/2), 0, Math.max(0, height-bandHeight));
    const bandFactor = bandCount === 1 ? 1 : 1+((t/(bandCount-1))*2-1)*variance;
    const shiftPx = Math.round(width*(shiftPercent/100)*bandFactor);
    const rowShift = (t%2===0 ? 1 : -1)*shiftPx;
    for(let dy=0;dy<bandHeight && startY+dy<height;dy++){
      const y = startY+dy;
      for(let x=0;x<width;x++){
        const srcX = clamp(x-rowShift,0,width-1);
        const srcIdx=(y*width+srcX)*4;
        const idx=(y*width+x)*4;
        data[idx]   = copy[srcIdx];
        data[idx+1] = copy[srcIdx+1];
        data[idx+2] = copy[srcIdx+2];
      }
    }
    drawSeam(startY);
    drawSeam(startY+bandHeight);
  }
}

function randomizeScreenTear(setRowActive){
  const active = Math.random()<0.2;
  const values = {
    'scan-tear': 10+Math.floor(Math.random()*60),
    'scan-tear-shift': 15+Math.floor(Math.random()*40),
    'scan-tear-position': 10+Math.floor(Math.random()*81),
    'scan-tear-density': 1+Math.floor(Math.random()*12),
    'scan-tear-variance': Math.floor(Math.random()*101),
    'scan-tear-asymmetry': Math.floor(Math.random()*101),
    'scan-tear-lineweight': Math.floor(Math.random()*5),
    'scan-tear-average': 20+Math.floor(Math.random()*61)
  };
  Object.entries(values).forEach(([id,value])=>{
    document.getElementById(id).value = value;
    setRowActive(id, active);
  });
}
