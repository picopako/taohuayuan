import {readCutouts,splitGround} from '../meshes.mjs?v=5';
import {Scene} from './scene.js?v=5';

function upload(gl,target,bytes,usage=gl.STATIC_DRAW){
  const x=gl.createBuffer();gl.bindBuffer(target,x);gl.bufferData(target,bytes,usage);return x;
}

// The packed 20-byte vertex shared by every mesh.
export function layoutVertex(gl){
  const attribute=(location,n,type,normalized,offset)=>{
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,n,type,normalized,20,offset);
  };
  attribute(0,4,gl.UNSIGNED_SHORT,false,0);
  attribute(1,4,gl.BYTE,true,8);
  attribute(2,4,gl.UNSIGNED_BYTE,true,12);
  attribute(3,2,gl.HALF_FLOAT,false,16);
}
// Keep independent buffers. One interleaved scene-sized ARRAY_BUFFER + EBO
// triggers costly, repeated index validation for many small VAOs on ANGLE.

function initGeometry(gl,items){
  for(const o of items){
    if(navigator.xr)splitGround(o);
    const {vertices,indices,n,morph}=o;
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    const sources=[upload(gl,gl.ARRAY_BUFFER,vertices)];
    layoutVertex(gl);
    const buffers=[];
    if(morph)for(let j=0;j<2;j++){
      buffers.push(upload(gl,gl.ARRAY_BUFFER,12*n,gl.DYNAMIC_DRAW));
      gl.enableVertexAttribArray(4+j);
      gl.vertexAttribPointer(4+j,3,gl.FLOAT,false,12,0);
    }

    sources.push(upload(gl,gl.ELEMENT_ARRAY_BUFFER,indices));
    o.buffers=buffers;
    o.type=o.long?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
    o.vao=vao;o.source=sources;
    o.indices=o.vertices=null;
  }
  gl.bindVertexArray(null);
}
export class World extends Scene {
  constructor(gl,data){
    super(data);
    this.gl=gl;
    if(navigator.xr)readCutouts(this.items,this.raw.material,data.textures);
    initGeometry(gl,this.items);
    this.table=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.table);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,1536,this.rows);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    this.material=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.material);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,this.raw.material.length/4,1,0,gl.RGBA,gl.FLOAT,this.raw.material);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  }

  uploadShape(o,positions=o.arrays[0],normals=o.arrays[1]){
    const {gl}=this;
    for(let q=0;q<2;q++){
      gl.bindBuffer(gl.ARRAY_BUFFER,o.buffers[q]);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,q===0?positions:normals);
    }
  }
  draw(program,pass,water=false){
    const {gl,mtx}=this;
    const {draws,matrix,cursor}=this.gather(pass,water);
    if(!cursor)return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.table);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1536,Math.ceil(cursor/6144),gl.RGBA,gl.FLOAT,mtx);
    gl.uniformMatrix4fv(program.vp,false,matrix.elements);
    for(const {o,count,first,range} of draws){
      gl.bindVertexArray(o.vao);
      gl.uniform4f(program.origin,...o.offset,first);
      gl.uniform4f(program.stepSize,...o.extent,+o.morph);
      gl.drawElementsInstanced(gl.TRIANGLES,range.len,o.type,range.at,count);
    }
    gl.bindVertexArray(null);
  }
}
