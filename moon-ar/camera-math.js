'use strict';
const SkyCameraMath = (() => {
  const radians = Math.PI / 180;
  const dot = (a,b) => a.reduce((sum,value,index) => sum + value*b[index],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const normal = vector => {
    const length = Math.hypot(...vector);
    return vector.map(value => value/length);
  };
  const multiply = (a,b) => a.map(row => b[0].map((_,i) => dot(row,b.map(other => other[i]))));
  function orientation(alpha,beta,gamma,screenAngle) {
    const [a,b,g,s] = [alpha,beta,gamma,screenAngle].map(value => value*radians);
    const yaw = [[Math.cos(a),-Math.sin(a),0],[Math.sin(a),Math.cos(a),0],[0,0,1]];
    const pitch = [[1,0,0],[0,Math.cos(b),-Math.sin(b)],[0,Math.sin(b),Math.cos(b)]];
    const roll = [[Math.cos(g),0,Math.sin(g)],[0,1,0],[-Math.sin(g),0,Math.cos(g)]];
    const screen = [[Math.cos(s),-Math.sin(s),0],[Math.sin(s),Math.cos(s),0],[0,0,-1]];
    const matrix = multiply(multiply(multiply(yaw,pitch),roll),screen);
    return [0,1,2].map(column => matrix.map(row => row[column]));
  }
  function direction(azimuth,altitude) {
    const az = azimuth*radians, alt = altitude*radians;
    return [Math.cos(alt)*Math.sin(az),Math.cos(alt)*Math.cos(az),Math.sin(alt)];
  }
  function viewport(width,height,videoWidth,videoHeight) {
    const scale = Math.min(width/videoWidth,height/videoHeight);
    const w = videoWidth*scale, h = videoHeight*scale;
    // Nominal 65-degree long-edge FOV. The browser does not expose camera intrinsics.
    const focal = Math.max(w,h)/(2*Math.tan(32.5*radians));
    return {w,h,x:(width-w)/2,y:(height-h)/2,cx:width/2,cy:height/2,focal};
  }
  function ray(basis,x,y,view) {
    const [right,up,forward] = basis;
    const dx = (x-view.cx)/view.focal, dy = (view.cy-y)/view.focal;
    return normal(forward.map((value,i) => value + dx*right[i] + dy*up[i]));
  }
  function alignment(from,to) {
    const rawAxis = cross(from,to);
    const sine = Math.hypot(...rawAxis), cosine = dot(from,to);
    if (sine < 1e-8 && cosine > 0) return vector => vector;
    const fallback = Math.abs(from[0]) < .8 ? [1,0,0] : [0,1,0];
    const axis = normal(sine < 1e-8 ? cross(from,fallback) : rawAxis);
    return vector => {
      const perpendicular = cross(axis,vector);
      const parallel = dot(axis,vector);
      return vector.map((value,i) => value*cosine + perpendicular[i]*sine + axis[i]*parallel*(1-cosine));
    };
  }
  function project(basis,target,view) {
    const [right,up,forward] = basis;
    const horizontal = dot(right,target), vertical = -dot(up,target), depth = dot(forward,target);
    let dx = view.focal*horizontal/Math.max(.001,depth), dy = view.focal*vertical/Math.max(.001,depth);
    const edge = Math.max(Math.abs(dx)/Math.max(1,view.w/2-24),Math.abs(dy)/Math.max(1,view.h/2-24));
    if (depth > 0 && edge <= 1) return {visible:true,x:view.cx+dx,y:view.cy+dy};
    if (edge < .001) dx = view.w/2-24;
    else { dx /= edge; dy /= edge; }
    return {visible:false,x:view.cx+dx,y:view.cy+dy,angle:Math.atan2(dx,-dy)/radians};
  }
  return {orientation,direction,viewport,ray,alignment,project};
})();
if (typeof module === 'object') module.exports = SkyCameraMath;
