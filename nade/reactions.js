const ellipse=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<1;
export function contactReaction(character,pose,x,y,rough=false){
  // Citrin dislikes only the tail; rough strokes elsewhere no longer trigger refusal.
  if(character==='real')return x>1180?'bad':'good';
  if(rough)return 'bad';
  if(character==='dog')return 'good';
  const groin=pose==='belly'&&ellipse(x,y,889,256,40,83);
  if(groin)return character==='a'?'blush':'bad';
  const feet=ellipse(x,y,885,115,70,60)||ellipse(x,y,885,400,70,60)||(pose==='back'&&(ellipse(x,y,570,105,46,48)||ellipse(x,y,570,405,46,48)));
  return character==='a'&&feet?'bad':'good';
}
export class StrokeMeter{
  constructor(){this.reset()}
  reset(){this.last=null;this.speed=0;this.load=0}
  sample(x,y,time,bodyLength){
    if(this.last){const dt=Math.max(.008,Math.min(.15,(time-this.last.t)/1000));const speed=Math.hypot(x-this.last.x,y-this.last.y)/dt/bodyLength;this.speed+=(Math.min(12,speed)-this.speed)*(1-Math.exp(-dt*16));this.load=Math.max(0,Math.min(.5,this.load+dt*(this.speed>2.5?1:-2)));}
    this.last={x,y,t:time};return this.load>.075;
  }
}
export const reactionText=(character,kind)=>character==='a'?(kind==='bad'?'そこじゃない':'そこそこ'):character==='b'?(kind==='bad'?'そこじゃないよお':'いいねえ'):character==='real'?(kind==='bad'?'シャー！':'ごろごろ…'):(kind==='bad'?'わふっ！':'ふさふさ、きもちいい');

// Padding is supplied in sprite coordinates, derived from CSS pixels by the caller.
export function paddedHit(sample,x,y,radius){
 if(sample(x,y)>24)return true;
 for(const scale of [.5,1])for(let i=0;i<12;i++){const a=i*Math.PI/6;if(sample(x+Math.cos(a)*radius*scale,y+Math.sin(a)*radius*scale)>40)return true;}
 return false;
}

