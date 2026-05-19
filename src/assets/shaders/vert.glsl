#version 300 es

in vec2 vertexPosition;
in vec4 vertexColor;
out vec4 vColor;

void main() {
    gl_Position = vec4(vertexPosition, 0.0, 1.0);
    gl_PointSize = 2.0;
    vColor = vertexColor;
}