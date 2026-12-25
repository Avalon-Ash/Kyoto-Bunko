import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lookAt,multiply,ortho,project,groundPoint} from '../src/studies/toji/geometry.js';
import {EYE, TARGET, NEAR, FAR} from '../src/studies/toji/plate/camera.js';
import {BASE_HALF,HOME_RISE,LEAST_HALF_H,ROOM_ASPECT,PIXEL_CAP,boxFraction,handOnScreen,baseHalf,viewBox,clampPan,panLimit,rubberBand,planePoint,anchorPan,dragPan,renderDpr,isZoomed,clampZoom,isDoubleTap,ZOOM_MAX,ZOOM_STEP} from '../src/studies/toji/view.js';

const VIEW=lookAt(EYE,TARGET);
const camera=(aspect,zoom=1,cx=0,cy=0)=>{const v=viewBox(aspect,zoom,cx,cy);return multiply(ortho(v.left,v.right,v.bottom,v.top,NEAR,FAR),VIEW);};
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

test('zoom 1 with no pan is the home framing, centred HOME_RISE over the box',()=>{
  for(const aspect of [390/550,1,1440/700]){
    const halfW=Math.max(BASE_HALF.w,BASE_HALF.h*aspect),v=viewBox(aspect,1,0,0);
    assert.deepEqual([v.left,v.right,v.bottom,v.top],[-halfW,halfW,HOME_RISE-halfW/aspect,HOME_RISE+halfW/aspect]);
  }
});
test('an ultrawide stage sees no further to the sides than the picture of the room, until the box would no longer fit',()=>{
  const widest=BASE_HALF.h*ROOM_ASPECT.max;
  close(baseHalf(ROOM_ASPECT.max).halfW,widest);close(baseHalf(ROOM_ASPECT.max*1.05).halfW,widest);
  for(const aspect of [2.6,3,3.2,4])assert.ok(baseHalf(aspect).halfH>=LEAST_HALF_H-1e-9,`${aspect}`);
  let last=0;for(let aspect=2.4;aspect<3.2;aspect+=.05){const {halfW}=baseHalf(aspect);assert.ok(halfW>=last-1e-9&&halfW<=widest+1e-9,`${aspect}`);last=halfW;}
});
test('a zoom from the keys starts from the middle of the box',()=>{
  for(const aspect of [.5,1.78]){const [x,y]=planePoint(aspect,1,0,0,...boxFraction(aspect));close(x,0);close(y,0);}
});
test('zoom shrinks the view box around its centre',()=>{
  const v=viewBox(1,2,30,-20),b=baseHalf(1);
  close(v.halfW,b.halfW/2);close((v.left+v.right)/2,30);close((v.bottom+v.top)/2,HOME_RISE-20);
});
test('pan stays inside the original frame and is zero at zoom 1',()=>{
  assert.deepEqual(panLimit(1,1),{x:0,y:0});
  for(const zoom of [1.3,2,ZOOM_MAX]){
    const [cx,cy]=clampPan(.7,zoom,1e5,-1e5),v=viewBox(.7,zoom,cx,cy),b=baseHalf(.7);
    assert.ok(v.right<=b.halfW+1e-9&&v.bottom>=HOME_RISE-b.halfH-1e-9);
  }
});
test('rubber band resists but never reverses or jumps',()=>{
  assert.equal(rubberBand(50,100,300),50);
  let last=100;
  for(const value of [120,200,600,5000]){const r=rubberBand(value,100,300);assert.ok(r>last&&r<100+300);last=r;}
  assert.ok(rubberBand(-600,100,300)<-100);
});
test('the closest look and a double tap come as near the gold as they did when it was judged, however wide the home view is',()=>{
  // Half the width of the page in plate units, as the gold's flakes and the double tap were judged (a home view 475 wide to each side, 3 and 1.4 squared).
  for(const aspect of [.53,1.78]){
    const wide=Math.max(1,aspect*340/475);
    assert.ok(Math.abs(viewBox(aspect,ZOOM_MAX).halfW/(475/3*wide)-1)<.002,`closest at ${aspect}`);
    assert.ok(Math.abs(viewBox(aspect,ZOOM_STEP**2).halfW/(475/1.4**2*wide)-1)<.002,`double tap at ${aspect}`);
  }
});
test('at rest the hand is at the middle of the box, not of the stage, and so is the light it holds',()=>{
  for(const aspect of [.5,1,1.78,2.9]){
    const [x,y]=project(camera(aspect),TARGET),[hx,hy]=handOnScreen(aspect,0,0);
    close(x,hx,1e-6);close(y,hy,1e-6);assert.ok(hy<0);
  }
  const renderer=readFileSync(new URL('../src/studies/toji/plate/three-renderer.js',import.meta.url),'utf8');
  assert.doesNotMatch(renderer,/groundPoint\([^)]*f\.px, *-/,'nothing takes the hand from the middle of the stage');
});
test('pinch anchor keeps the point under the fingers fixed',()=>{
  const aspect=.7,p=planePoint(aspect,1,0,0,.3,.6),[cx,cy]=anchorPan(aspect,2.4,p,.3,.6),q=planePoint(aspect,2.4,cx,cy,.3,.6);
  close(p[0],q[0]);close(p[1],q[1]);
});
test('a lid tap still lands on the lid after zoom and pan',()=>{
  // Project a ground point through the zoomed camera, then invert it as the tap handler does.
  for(const [zoom,cx,cy] of [[1,0,0],[2.2,80,-40],[3,-150,90]]){
    const m=camera(.7,zoom,cx,cy),world=[120,0,-60];
    const sx=m[0]*world[0]+m[4]*world[1]+m[8]*world[2]+m[12],sy=m[1]*world[0]+m[5]*world[1]+m[9]*world[2]+m[13];
    const [x,z]=groundPoint(m,sx,sy);close(x,world[0],1e-6);close(z,world[2],1e-6);
  }
});
test('one-finger drag moves the box with the finger',()=>{
  const [dx,dy]=dragPan(1,2,100,50,400,400),v=viewBox(1,2);
  close(dx,-100/400*2*v.halfW);close(dy,50/400*2*v.halfH);
});
test('only a real close-up switches the drag to panning',()=>{
  assert.equal(isZoomed(1),false);assert.equal(isZoomed(1.02),false);assert.equal(isZoomed(1.2),true);
  assert.equal(clampZoom(.5),1);assert.equal(clampZoom(99),ZOOM_MAX);
});
test('close-up resolution rises but stays within the canvas budget',()=>{
  assert.equal(renderDpr(3,1,390,550),1.5);
  assert.equal(renderDpr(3,2,390,550),2);
  const big=renderDpr(3,2,1440,900);assert.ok(1440*900*big*big<=PIXEL_CAP+1||big===1.5);
});
test('double tap needs two quick taps in the same place',()=>{
  const a={x:100,y:100,time:0};
  assert.ok(isDoubleTap(a,{x:110,y:104,time:250}));
  assert.ok(!isDoubleTap(a,{x:110,y:104,time:400}));
  assert.ok(!isDoubleTap(a,{x:180,y:100,time:200}));
  assert.ok(!isDoubleTap(null,a));
});
