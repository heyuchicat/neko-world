import {localInfluence} from './deformation.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class SoftBody {
  constructor(cols=48,rows=16){
    this.cols=cols;this.rows=rows;this.count=(cols+1)*(rows+1);
    for(const k of ['sx','sy','svx','svy','fx','fy','fvx','fvy'])this[k]=new Float32Array(this.count);
    this.input={x:750,y:256,vx:0,vy:0,pressure:0};this.grip=0;this.gripVelocity=0;this.pressure=0;
  }
  reset(){for(const k of ['sx','sy','svx','svy','fx','fy','fvx','fvy'])this[k].fill(0);this.grip=0;this.gripVelocity=0;this.input.pressure=0;}
  touch(x,y,dx,dy,pressure=1){Object.assign(this.input,{x,y,vx:clamp(dx,-40,40),vy:clamp(dy,-40,40),pressure:clamp(pressure,0,1)});}
  step(elapsed,{contact=false,head=false,belly=false}={}){
    let remaining=clamp(elapsed,0,.05);
    while(remaining>0){const dt=Math.min(remaining,1/120);remaining-=dt;this.integrate(dt,contact,head,belly);}
  }
  integrate(dt,contact,head,belly){
    const input=this.input,pressure=contact?input.pressure:0;
    this.pressure+=(pressure-this.pressure)*(1-Math.exp(-dt*18));
    const targetGrip=head&&contact?1:0;
    this.gripVelocity+=((targetGrip-this.grip)*105-this.gripVelocity*17)*dt;
    this.grip+=this.gripVelocity*dt;
    const decay=Math.exp(-dt*9);input.vx*=decay;input.vy*=decay;
    const fatSpring=contact?42:28,fatDamping=contact?12:11;
    const stride=this.cols+1;
    for(let row=0;row<=this.rows;row++)for(let col=0;col<=this.cols;col++){
      const i=row*stride+col,x=col*1536/this.cols,y=row*512/this.rows;
      const body=Math.exp(-(((x-770)/530)**6+((y-256)/255)**8));
      const neck=1/(1+Math.exp(-(x-(this.neckX||410))/22));
      const mobility=head?Math.max(.7,body):body*neck;
      const dx=x-input.x,dy=y-input.y;
      const spot=Math.exp(-(dx*dx/14000+dy*dy/11000));
      const broad=Math.exp(-(dx*dx/54000+dy*dy/31000));
      const local=this.localRadius?localInfluence(dx,dy,this.localRadius):1;
      const p=this.pressure*mobility*(head?.65:1)*local;
      // Fast surface shear and slower subcutaneous mass have different spring rates.
      const tx=p*(input.vx*1.38*spot-dx*.13*spot),ty=p*(input.vy*1.38*spot-dy*.16*spot);
      const ftx=p*(input.vx*.84*broad-dx*.07*broad),fty=p*(input.vy*.84*broad-dy*(belly?.12:.09)*broad);
      let nx=0,ny=0,count=0;
      for(const n of [col>0?i-1:-1,col<this.cols?i+1:-1,row>0?i-stride:-1,row<this.rows?i+stride:-1])if(n>=0){nx+=this.fx[n];ny+=this.fy[n];count++;}
      this.svx[i]+=((tx-this.sx[i])*140-this.svx[i]*24)*dt;
      this.svy[i]+=((ty-this.sy[i])*140-this.svy[i]*24)*dt;
      this.fvx[i]+=((ftx-this.fx[i])*fatSpring-this.fvx[i]*fatDamping+(nx/count-this.fx[i])*72)*dt;
      this.fvy[i]+=((fty-this.fy[i])*fatSpring-this.fvy[i]*fatDamping+(ny/count-this.fy[i])*72)*dt;
      this.sx[i]=clamp(this.sx[i]+this.svx[i]*dt,-48,48);this.sy[i]=clamp(this.sy[i]+this.svy[i]*dt,-48,48);
      this.fx[i]=clamp(this.fx[i]+this.fvx[i]*dt,-32,32);this.fy[i]=clamp(this.fy[i]+this.fvy[i]*dt,-32,32);
    }
  }
  sample(x,y){
    const px=clamp(x/1536*this.cols,0,this.cols),py=clamp(y/512*this.rows,0,this.rows);
    const x0=Math.min(this.cols-1,Math.floor(px)),y0=Math.min(this.rows-1,Math.floor(py)),u=px-x0,v=py-y0,s=this.cols+1;
    const value=a=>a[y0*s+x0]*(1-u)*(1-v)+a[y0*s+x0+1]*u*(1-v)+a[(y0+1)*s+x0]*(1-u)*v+a[(y0+1)*s+x0+1]*u*v;
    const local=this.localRadius?localInfluence(x-this.input.x,y-this.input.y,this.localRadius):1;
    if(local===0)return[0,0];
    return[(value(this.sx)+value(this.fx))*local,(value(this.sy)+value(this.fy))*local];
  }
}
