import { verticalFov } from './panorama-math.mjs';

export async function createPanoramaGraphics(canvas, url, signal) {
  const response = await fetch(url, { signal: signal, cache: "force-cache" });
  if (!response.ok) throw new Error("Panorama unavailable");
  const bitmap = await createImageBitmap(await response.blob());
  if (signal.aborted) { bitmap.close(); signal.throwIfAborted(); }
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) { bitmap.close(); throw new Error("WebGL unavailable"); }
  const shaders = [];
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const release = () => { gl.deleteTexture(texture); gl.deleteBuffer(buffer); gl.deleteProgram(program); shaders.forEach((shader) => gl.deleteShader(shader)); };
  const compile = (type, source) => {
    const shader = gl.createShader(type); shaders.push(shader);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error("Panorama shader unavailable");
    gl.attachShader(program, shader);
  };
  try {
    compile(gl.VERTEX_SHADER, `attribute vec2 position; varying vec2 screen; void main(){screen=position;gl_Position=vec4(position,0.0,1.0);}`);
    compile(gl.FRAGMENT_SHADER, `precision highp float;
      varying vec2 screen; uniform sampler2D panorama; uniform float aspect; uniform float tangent; uniform float yaw; uniform float pitch;
      const float PI=3.141592653589793;
      void main(){
        vec3 r=vec3(-screen.x*tangent*aspect,screen.y*tangent,1.0);
        float y=cos(pitch)*r.y+sin(pitch)*r.z;
        float z=-sin(pitch)*r.y+cos(pitch)*r.z;
        vec3 direction=normalize(vec3(cos(yaw)*r.x-sin(yaw)*z,y,sin(yaw)*r.x+cos(yaw)*z));
        vec2 uv=vec2(fract(0.5+atan(-direction.x,direction.z)/(2.0*PI)),0.5-asin(clamp(direction.y,-1.0,1.0))/PI);
        gl_FragColor=texture2D(panorama,uv);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Panorama program unavailable");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const powerOfTwo = (bitmap.width & (bitmap.width - 1)) === 0 && (bitmap.height & (bitmap.height - 1)) === 0;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, powerOfTwo ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    bitmap.close();
  } catch (error) { bitmap.close(); release(); throw error; }
  const uniforms = Object.fromEntries(["aspect", "tangent", "yaw", "pitch"].map((name) => [name, gl.getUniformLocation(program, name)]));

  return { render(view) {
    if (canvas.width !== view.width || canvas.height !== view.height) { canvas.width = view.width; canvas.height = view.height; }
    gl.viewport(0, 0, view.width, view.height);
    gl.uniform1f(uniforms.aspect, view.width / view.height); gl.uniform1f(uniforms.tangent, Math.tan(verticalFov(view.zoom) * Math.PI / 360));
    gl.uniform1f(uniforms.yaw, view.yaw); gl.uniform1f(uniforms.pitch, view.pitch); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.flush?.();
  }, destroy: release };
}
