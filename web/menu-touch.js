// Coordinates are in the native 128 × 128 LCD, not CSS pixels.
// Compare glyph shapes locally; no text dictionary or ROM assets needed.
export function menuFrame(data) {
  const pixel = (x,y,test) => {
    const i = (y*128+x)*4;
    return test(data[i],data[i+1],data[i+2]);
  };
  const ink = (r,g,b) => r<72 && g<72 && b>74 && b>r+42;
  const white = (r,g,b) => r>230 && g>230 && b>230;
  const arrow = (r,g,b) => r>225 && g<160 && b>215;
  function line(y,test) {
    let count=0;
    for(let x=8;x<120;x++) if(pixel(x,y,test)) count++;
    return count;
  }
  // Compact menus have a moving pink cursor instead of a centred selection.
  const entries=[];
  let selected=-1;
  for(let i=0;i<4;i++) {
    const y=7+i*28;
    if(line(y, (r,g,b)=>r<115 && g>100 && g<165 && b>155)<95 ||
       line(y+3,white)<98 || line(y+21,ink)<98 || line(y+22,ink)<98) break;
    if(pixel(4,y+10,arrow)) selected=i;
    const bits=[];
    for(let v=3;v<21;v++) for(let x=12;x<122;x++) {
      if(pixel(x,y+v,ink)) bits.push(v*128+x);
    }
    entries.push(bits.join(','));
  }
  if(entries.length>=2 && selected>=0) return {type:'cursor',selected,entries};
  if (![45,46,81,82].every(y=>line(y,ink)>100) ||
      line(44,(r,g,b)=>r<150 && g>170 && b>200)<95 ||
      line(85,(r,g,b)=>r>190 && g<155 && b>180)<95) return null;
  function glyph(cy) {
    const points=[];
    let left=128,top=128;
    for(let y=cy-13;y<cy+13;y++) for(let x=6;x<122;x++) {
      if (!pixel(x,y,ink)) continue;
      points.push(y*128+x);
      left=Math.min(left,x);
      top=Math.min(top,y);
    }
    // Normalise the small horizontal and vertical shift on selection.
    return points.length<15 ? null : points.map(i=>i-top*128-left).join(',');
  }
  return {type:'list', rows:[glyph(27),glyph(65),glyph(103)]};
}

export function menuTap(frame,y) {
  if (!frame) return null;
  if (frame.type==='cursor') {
    const index=Math.floor((y-7)/28);
    if(index<0 || index>=frame.entries.length || (y-7)%28>=23) return 'ignore';
    if (!frame.entries[index]) return 'disabled';
    // Two-row prompts include the boot menu with the erase-data option.
    if(frame.entries.length===2) {
      if(index!==frame.selected) return 'a';
      return index===0 ? 'b' : 'ignore';
    }
    if(index===frame.selected) return 'b';
    const direction=Math.sign(index-frame.selected);
    return {direction,index,expected:frame.selected+direction,entries:frame.entries};
  }
  if(y<7 || y>=122) return 'ignore';
  const index=y<44 ? 0 : y<86 ? 1 : 2;
  const target=frame.rows[index];
  if(!target) return 'disabled';
  if(index===1) return 'b';
  const direction=index-1;
  if(frame.rows[1]===target) return direction;
  return {direction,target};
}
