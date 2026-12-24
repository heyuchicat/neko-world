export class CatRenderer {
  constructor(canvas){
    this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
    if(!this.gl){this.ctx=canvas.getContext('2d');return;}
    this.init();canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;});canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.init();});
  }
  init(){
    const gl=this.gl;
    const shader=(type,source)=>{const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
    const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 position; attribute vec2 uv; attribute float shade; varying vec2 tex; varying float light; void main(){gl_Position=vec4(position,0.0,1.0);tex=uv;light=shade;}'));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec2 tex; varying float light; uniform sampler2D photo; uniform float opacity; void main(){vec4 c=texture2D(photo,tex);gl_FragColor=vec4(c.rgb*light,c.a*opacity);}'));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));gl.useProgram(program);this.program=program;
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(const [name,size,offset]of [['position',2,0],['uv',2,8],['shade',1,16]]){const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,20,offset);}
    this.textures=new WeakMap();
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.opacity=gl.getUniformLocation(program,'opacity');
    const indices=[];for(let y=0;y<16;y++)for(let x=0;x<48;x++){const i=y*49+x;indices.push(i,i+1,i+49,i+1,i+50,i+49);}this.indexCount=indices.length;const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);this.vertices=new Float32Array(49*17*5);
  }
  draw(image,viewport,size,warp,shade,night,clear=true){
    const gl=this.gl;if(!gl||this.lost)return;
    let texture=this.textures.get(image);
    if(!texture){texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);this.textures.set(image,texture);}else gl.bindTexture(gl.TEXTURE_2D,texture);
    const {width,height,scale,angle}=viewport,s=scale*size/100,c=Math.cos(angle),sn=Math.sin(angle),a=this.vertices;
    for(let y=0;y<=16;y++)for(let x=0;x<=48;x++){
      const px=x*32,py=y*32,[wx,wy]=warp(px,py),i=(y*49+x)*5,dx=(wx-768)*s,dy=(wy-256)*s;
      a[i]=2*(dx*c-dy*sn)/width;a[i+1]=-2*(dx*sn+dy*c+(viewport.centerY??height/2)-height/2)/height;a[i+2]=px/1536;a[i+3]=py/512;a[i+4]=shade(px,py);
    }
    // Darken the final composited canvas in CSS, preserving opaque face/body overlap.
    gl.viewport(0,0,this.canvas.width,this.canvas.height);if(clear){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}gl.uniform1f(this.opacity,1);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,a,gl.DYNAMIC_DRAW);gl.drawElements(gl.TRIANGLES,this.indexCount,gl.UNSIGNED_SHORT,0);
  }
}
