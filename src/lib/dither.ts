import fsrc from '../assets/shaders/frag.glsl?raw';
import vsrc from '../assets/shaders/vert.glsl?raw';
import { Canvas } from "./canvas";

export enum DitherMode { Diffusion, Ordered, Function }

export class ImageDitherer {
    c: Canvas | undefined

    image_loaded: boolean
    options: {
        image_width: number
        image_height: number
    }

    diffusion_mat: number[][]
    diffusion_mat_size: number

    threshold_mat: number[][]
    threshold_mat_size: [number, number]

    parameters: Preset[]

    quantization_function: (c: [number, number, number], ...args: number[]) => [number, number, number];
    activation_function: (x: number, ...args: number[]) => number;

    dither_mode: DitherMode;
    
    dummy_canvas: HTMLCanvasElement
    dc_ctx: CanvasRenderingContext2D
    img: HTMLImageElement

    img_pos_data: number[]
    img_color_data: number[]

    constructor() {
        this.c;

        this.image_loaded = false

        this.options = {
            image_width: 512,
            image_height: 512
        }

        // Error Diffusion matrix and Threshold Matrix
        this.diffusion_mat_size = 2;
        this.diffusion_mat = [[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0.5,0.5],[0.5,0.5,0.5,0.5,0.5],[0.5,0.5,0.5,0.5,0.5]];

        this.threshold_mat = [[0, 8/16, 2/16, 10/16], [12/16, 4/16, 14/16, 6/16], [3/16, 11/16, 1/16, 9/16], [15/16, 7/16, 13/16, 5/16]];
        this.threshold_mat_size = [4,4];

        this.parameters = []

        // Quantization and Activation Functions for dithering
        this.quantization_function = (c: [number, number, number]) => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
        this.activation_function = (x: number) => x;

        this.dither_mode = DitherMode.Diffusion

        // Dummy Canvas for extracting ImageData
        this.dummy_canvas = document.createElement('canvas');
        this.dc_ctx = this.dummy_canvas.getContext('2d')!;
        this.img = new Image();

        // Shader Information
        this.img_pos_data = []
        this.img_color_data = []

    }

    init(canvas_width: number, canvas_height: number, element: HTMLCanvasElement) {
        this.c = new Canvas(element, canvas_width, canvas_height);
        this.c.compileProgram('pixel', vsrc, fsrc)
        this.c.addAttribute('vertexPosition', 'pixel', 2, this.c.gl.FLOAT, false, 0, 0, this.c.gl.ARRAY_BUFFER, true)
        this.c.addAttribute('vertexColor',    'pixel', 4, this.c.gl.FLOAT, false, 0, 0, this.c.gl.ARRAY_BUFFER, false)
    }

    load_image(img: HTMLImageElement) {
        const img_load = () => {
            this.options.image_width = img.width;
            this.options.image_height = img.height;
            this.dummy_canvas.width = this.options.image_width;
            this.dummy_canvas.height = this.options.image_height;
            this.dc_ctx.drawImage(img, 0, 0, this.options.image_width, this.options.image_height);

            const img_data = this.dc_ctx.getImageData(0,0,this.options.image_width,this.options.image_height);

            this.img_pos_data = []
            this.img_color_data = []
            for (let i = 0; i < this.options.image_height; i++) {
                for (let j = 0; j < this.options.image_width; j++) {
                    this.img_pos_data.push(j/this.options.image_width*2-1, 1-i/this.options.image_height*2);
                    this.img_color_data.push(
                        img_data.data[(i*this.options.image_width+j)*4+0]/255,
                        img_data.data[(i*this.options.image_width+j)*4+1]/255,
                        img_data.data[(i*this.options.image_width+j)*4+2]/255,
                        img_data.data[(i*this.options.image_width+j)*4+3]/255
                    )
                }
            }
        }
        

        if (img.complete) {
            img_load()
        }
        img.onload = img_load;

        this.img = img;
        this.image_loaded = true;
    }

    resize_image() {
        this.dummy_canvas.width = this.options.image_width;
        this.dummy_canvas.height = this.options.image_height;
        this.dc_ctx.drawImage(this.img, 0, 0, this.options.image_width, this.options.image_height);

        const img_data = this.dc_ctx.getImageData(0,0,this.options.image_width,this.options.image_height);

        this.img_pos_data = []
        this.img_color_data = []
        for (let i = 0; i < this.options.image_width; i++) {
            for (let j = 0; j < this.options.image_height; j++) {
                this.img_pos_data.push(j/this.options.image_width/2-1, 1-i/this.options.image_height/2);
                this.img_color_data.push(
                    img_data.data[(i*this.options.image_width+j)*4+0]/255,
                    img_data.data[(i*this.options.image_width+j)*4+1]/255,
                    img_data.data[(i*this.options.image_width+j)*4+2]/255,
                    img_data.data[(i*this.options.image_width+j)*4+3]/255,
                )
            }
        }
    }

    update_diffusion_matrix(size: number) {
        // Create empty matrix
        const new_matrix: number[][] = [];

        for (let i = 0; i < size*2+1; i++) {
            new_matrix.push([])
            for (let j = 0; j < size*2+1; j++) {
                new_matrix[i].push(0)
            }
        }

        // Set new matrix's values to old
        const size_difference = size - this.diffusion_mat_size; //uwu
        for (let i = 0; i < this.diffusion_mat.length; i++) {
            for (let j = 0; j < this.diffusion_mat[i].length; j++) {
                if (i >= -size_difference && i < this.diffusion_mat.length + size_difference
                    && j >= -size_difference && j < this.diffusion_mat[0].length + size_difference) {
                    new_matrix[i+size_difference][j+size_difference] = this.diffusion_mat[i][j]
                }
            }
        }

        this.diffusion_mat = new_matrix;
        this.diffusion_mat_size = size;
    }

    error_diffusion(vertex_position_data: number[], vertex_color_data: number[]): [number[], number[]] {
        for (let i = 0; i < this.options.image_width*this.options.image_height; i++) {
            const q_color: number[] = this.quantization_function([
                vertex_color_data[i*4+0],
                vertex_color_data[i*4+1],
                vertex_color_data[i*4+2]
            ], ...this.parameters.map(p => p.value))
            const q_error: number[] = [
                this.activation_function(vertex_color_data[i*4+0]-q_color[0], ...this.parameters.map(p => p.value)),
                this.activation_function(vertex_color_data[i*4+1]-q_color[1], ...this.parameters.map(p => p.value)),
                this.activation_function(vertex_color_data[i*4+2]-q_color[2], ...this.parameters.map(p => p.value))
            ]
            vertex_color_data[i*4+0] = q_color[0];
            vertex_color_data[i*4+1] = q_color[1];
            vertex_color_data[i*4+2] = q_color[2];

            const x = i % this.options.image_width;
            const y = Math.floor(i / this.options.image_width);

            for (let j = 0; j < this.diffusion_mat.length; j++) {
                for (let k = 0; k  < this.diffusion_mat[0].length; k++) {
                    if (j < this.diffusion_mat_size || j == this.diffusion_mat_size && k <= this.diffusion_mat_size) continue;
                    if (this.diffusion_mat[j][k] == 0) continue;

                    const x_offset = k - this.diffusion_mat_size;
                    const y_offset = j - this.diffusion_mat_size;

                    if (x + x_offset < this.options.image_width && x + x_offset >= 0 && y + y_offset >= 0 && y + y_offset < this.options.image_height) {
                        vertex_color_data[i*4 + (x_offset*4) + (y_offset*this.options.image_width*4) + 0] += q_error[0]*this.diffusion_mat[j][k];
                        vertex_color_data[i*4 + (x_offset*4) + (y_offset*this.options.image_width*4) + 1] += q_error[1]*this.diffusion_mat[j][k];
                        vertex_color_data[i*4 + (x_offset*4) + (y_offset*this.options.image_width*4) + 2] += q_error[2]*this.diffusion_mat[j][k];
                    }
                }
            }
        }
        return [vertex_position_data, vertex_color_data]
    }

    ordered(vertex_position_data: number[], vertex_color_data: number[]): [number[], number[]] {
        for (let i = 0; i < this.options.image_width*this.options.image_height; i++) {
            const x = i % this.options.image_width;
            const y = Math.floor(i / this.options.image_width);

            const q_color: number[] = this.quantization_function([
                this.activation_function(this.threshold_mat[y % this.threshold_mat_size[1]][x % this.threshold_mat_size[0]], ...this.parameters.map(p => p.value)) + vertex_color_data[i*4+0],
                this.activation_function(this.threshold_mat[y % this.threshold_mat_size[1]][x % this.threshold_mat_size[0]], ...this.parameters.map(p => p.value)) + vertex_color_data[i*4+1],
                this.activation_function(this.threshold_mat[y % this.threshold_mat_size[1]][x % this.threshold_mat_size[0]], ...this.parameters.map(p => p.value)) + vertex_color_data[i*4+2]
            ], ...this.parameters.map(p => p.value))
            vertex_color_data[i*4+0] = q_color[0];
            vertex_color_data[i*4+1] = q_color[1];
            vertex_color_data[i*4+2] = q_color[2];
        }
        return [vertex_position_data, vertex_color_data]
    }

    update() {
        if (!this.image_loaded) return;
        this.c!.clearDrawCalls();
        let vertex_position_data: number[] = [], vertex_color_data: number[] = [];

        switch(this.dither_mode) {
            case DitherMode.Diffusion:
                [vertex_position_data, vertex_color_data] = this.error_diffusion([...this.img_pos_data], [...this.img_color_data])
                break;
            case DitherMode.Ordered:
                [vertex_position_data, vertex_color_data] = this.ordered([...this.img_pos_data], [...this.img_color_data])
                break;
            case DitherMode.Function:
                break;
        }
        

        this.c!.attributeData('vertexPosition', 'pixel', new Float32Array(vertex_position_data))
        this.c!.attributeData('vertexColor', 'pixel', new Float32Array(vertex_color_data))
        this.c!.addDrawCall('pixel', this.options.image_width*this.options.image_height, 0, 0)

        this.c!.render();
    }
}

interface Preset {
    value: number,
    min: number,
    max: number,
    step: number,
    alias: string,
    name: string
}