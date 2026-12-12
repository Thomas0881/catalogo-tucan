"use client";

import { useEffect, useRef } from "react";
import styles from "./LiquidBackground.module.css";

// Animated monochrome "liquid" background: the shaders/liquid-mono.glsl fill
// of the pen.dev design (Fondo · Login animado), unchanged.
const FRAGMENT = `precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_light;
uniform vec3 u_dark;
uniform float u_speed;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.02;a*=0.5;}return v;}
void main(){
 vec2 uv=gl_FragCoord.xy/u_res;vec2 p=uv*vec2(u_res.x/u_res.y,1.0)*0.75;
 float t=u_time*u_speed;
 vec2 q=vec2(fbm(p+vec2(0.0,t)),fbm(p+vec2(5.2,1.3)-t*0.7));
 vec2 r=vec2(fbm(p+3.0*q+vec2(1.7,9.2)+t*0.4),fbm(p+3.0*q+vec2(8.3,2.8)-t*0.3));
 float f=fbm(p+3.5*r);
 float m=0.0;
 for(int i=0;i<4;i++){float fi=float(i);vec2 c=vec2(0.5+0.38*sin(t*0.9+fi*1.7),0.5+0.35*cos(t*0.7+fi*2.3));c.x*=u_res.x/u_res.y;m+=0.035/max(length(uv*vec2(u_res.x/u_res.y,1.0)-c),0.02);}
 float v=smoothstep(0.35,0.95,f*0.9+m*0.18);
 vec3 col=mix(u_light,u_dark,v*0.42);
 float rim=smoothstep(0.02,0.0,abs(v-0.55))*0.12;col+=rim;
 col+= (h(gl_FragCoord.xy+fract(u_time))-0.5)*0.02;
 gl_FragColor=vec4(col,1.0);
}`;

const VERTEX = `attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}`;

// [light, dark] per theme. Dark swaps them so the blobs glow on a black page.
const PALETTE: Record<string, [string, string]> = {
  light: ["#EFEFEF", "#0A0A0A"],
  dark: ["#0B0B0B", "#9A9A9A"],
};

// The noise is soft, so render below screen resolution and let CSS upscale.
const RENDER_SCALE = 0.5;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/**
 * `veil` (0–1) lays the page background over the shader to soften it,
 * e.g. behind app screens full of cards.
 */
export function LiquidBackground({ speed = 0.35, veil = 0 }: { speed?: number; veil?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!canvas || !gl) return; // No WebGL: the canvas keeps its CSS background.

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // One triangle that covers the screen.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const uRes = u("u_res");
    const uTime = u("u_time");
    gl.uniform1f(u("u_speed"), speed);

    const applyTheme = () => {
      const [light, dark] = PALETTE[document.documentElement.dataset.theme === "dark" ? "dark" : "light"];
      gl.uniform3fv(u("u_light"), rgb(light));
      gl.uniform3fv(u("u_dark"), rgb(dark));
    };
    const resize = () => {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * RENDER_SCALE));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * RENDER_SCALE));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    const draw = (seconds: number) => {
      gl.uniform1f(uTime, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    applyTheme();
    resize();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const start = performance.now();
    const loop = (now: number) => {
      draw((now - start) / 1000);
      frame = requestAnimationFrame(loop);
    };
    const play = () => {
      cancelAnimationFrame(frame);
      if (still) draw(8);
      else if (!document.hidden) frame = requestAnimationFrame(loop);
    };

    const themeObserver = new MutationObserver(() => {
      applyTheme();
      if (still) draw(8);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onResize = () => {
      resize();
      if (still) draw(8);
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", play);
    play();

    return () => {
      cancelAnimationFrame(frame);
      themeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", play);
      // Free GPU objects but keep the context: getContext() hands the same one
      // back on remount (Strict Mode), and a lost context would stay blank.
      gl.getAttachedShaders(program)?.forEach((shader) => gl.deleteShader(shader));
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, [speed]);

  return (
    <>
      <canvas ref={ref} className={styles.canvas} aria-hidden="true" />
      {veil > 0 && <div className={styles.veil} style={{ opacity: veil }} aria-hidden="true" />}
    </>
  );
}
