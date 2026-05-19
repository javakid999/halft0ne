#version 300 es

precision highp float;

in vec4 vColor;
out vec4 fragColor;

void main() {
    if (vColor.w < 0.5) discard;
    fragColor = vColor;
}