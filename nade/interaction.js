export function touchOffset(height){return Math.max(64,Math.min(104,height*.17));}
export function mapContact(point,mode,offset){return{x:point.x,y:point.y-(mode==='offset'?offset:0),fingerX:point.x,fingerY:point.y};}
export function headPoint(x,y,{cx,cy=256,grip,dx,dy,time,bodyX=0,bodyY=0,reduced=false,width=1}){
  const g=reduced?0:grip;
  const angle=g*(Math.sin(time*.011)*.055+Math.max(-.055,Math.min(.055,dy*.003)));
  const px=x-cx,py=y-cy,c=Math.cos(angle),s=Math.sin(angle);
  const leanX=g*(-7+Math.max(-8,Math.min(8,dx*.2))),leanY=g*Math.sin(time*.008)*3;
  const xx=cx+px*c-py*s+bodyX*.25+leanX;
  const yy=cy+px*s+py*c+bodyY*.25+leanY;
  return[xx,256+(yy-256)*width];
}
