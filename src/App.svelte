<script lang="ts">
  import GIF from 'gif.js';
  import { mount, onMount } from "svelte";

  import DiffusionInput from "./lib/DiffusionInput.svelte";
  import { DitherMode, ImageDitherer } from "./lib/dither";

  import floyd from './presets/floyd.json';

  let activation_input = 'return x';
  let quantization_input = 'return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]'
  let dither_mode = 'diffusion';

  let file_input: FileList;
  let images: HTMLImageElement[] = [];
  let file_selected = 0;
  let img_src = '';

  let custom_preset = true;
  let preset_selected: number;

  export let canvasElement: HTMLCanvasElement;
  export let presets = [floyd];

  const d = new ImageDitherer();

  function update_activation() {
    try {
      d.activation_function = new Function('x', ...d.parameters.map((s) => s.name), activation_input) as (x: number, ...args: number[]) => number;
      d.update();
      if (custom_preset) document.getElementById('compilation-error-message')!.style.display = 'none';
    } catch {
      console.log('activation compilation error');
      if (custom_preset) document.getElementById('compilation-error-message')!.style.display = 'block';
    }
  }

  function update_quantization() {
    try {
      d.quantization_function = new Function('c', ...d.parameters.map((s) => s.name), quantization_input) as (c: [number, number, number], ...args: number[]) => [number, number, number];
      d.update();
      if (custom_preset) document.getElementById('quantization-error-message')!.style.display = 'none';
    } catch {
      console.log('quantization compilation error')
      if (custom_preset) document.getElementById('quantization-error-message')!.style.display = 'block';
    }
  }

  function update_diff_mat(size: number) {
    if (size < 1 || size > 4) return
    d.update_diffusion_matrix(size)

    document.getElementById('diffusion-mat')!.removeChild(document.getElementById('diff-tbody')!);

    const new_tbody = document.createElement('tbody');
    new_tbody.id = 'diff-tbody';

    for (let i = 0; i < d.diffusion_mat_size*2+1; i++) {
      const row = document.createElement('tr');
      for (let j = 0; j < d.diffusion_mat_size*2+1; j++) {
        const item = document.createElement('td');
        item.style = 'border: solid 3px aliceblue; font-size: 1em; text-align: center; width: 2em; height: 2em;'
        if (i < d.diffusion_mat_size || i == d.diffusion_mat_size && j < d.diffusion_mat_size) item.textContent = '_';
        else if (i == d.diffusion_mat_size && j == d.diffusion_mat_size) item.textContent = '*';
        else {
          mount(DiffusionInput, {
            target: item,
            props: {
              v: d.diffusion_mat,
              i: i,
              j: j,
              update: () => {d.update()}
            }
          })
        };
        row.appendChild(item);
      }

      new_tbody.appendChild(row)
    }

    document.getElementById('diffusion-mat')!.appendChild(new_tbody)
  }

  function upload_image() {
    images = [];
    file_selected = 0;
    for (let i = 0; i < file_input.length; i++) {
      const file = file_input[i];
      const file_reader = new FileReader();
      file_reader.onload = () => {
        const img = new Image();
        if (i === 0) img.onload = () => {load_image(); img_src = (file_input && images[file_selected] ? images[file_selected].src : ''); }
        img.src = file_reader.result as string;
        images.push(img);
      }
      file_reader.readAsDataURL(file);
    }
  }

  function save_image() {
    d.update();
    const image = canvasElement.toDataURL('image/png');
    const download_link = document.createElement('a');
    download_link.href = image;
    download_link.download = 'dithered_image.png';
    document.body.appendChild(download_link);
    download_link.click();
    document.body.removeChild(download_link);
  }

  function load_preset(preset: any) {
    dither_mode = preset.settings.mode;
    d.diffusion_mat_size = preset.settings.size;
    d.diffusion_mat = preset.settings.matrix;
    activation_input = preset.settings.activation;
    quantization_input = preset.settings.quantization;

    for (let slider of preset.sliders) {
      d.parameters.push({
        value: slider.default,
        min: slider.min,
        max: slider.max,
        step: slider.step,
        alias: slider.alias,
        name: slider.name
      })
    }

    update_activation();
    update_quantization();
  }

  async function save_gif() {
    const gif = new GIF({
      workers: 2,
      quality: 10,
      width: images[0].width,
      height: images[0].height,
      workerScript: '/gif.worker.js'
    });

    for (let i = 0; i < images.length; i++) {
      const output_canvas = document.createElement('canvas') as HTMLCanvasElement;
      output_canvas.width = d.options.image_width;
      output_canvas.height = d.options.image_height;
      const ctx = output_canvas.getContext('2d')!;

      file_selected = i;
      load_image();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0,0,output_canvas.width, output_canvas.height)
      ctx.drawImage(d.c!.element, 0, 0);

      gif.addFrame(output_canvas, {delay: 150});
    }

    gif.on('finished', (blob) => {
      window.open(URL.createObjectURL(blob));
    });

    gif.render();
  }

  function load_image() {
    const image = images[file_selected]
    d.init(image.width, image.height, canvasElement);
    d.load_image(image);
    d.update();
  }

  onMount(() => {
    const original_image = document.getElementById('original-image')! as HTMLImageElement;
    original_image.onload = () => {
      d.init(original_image.width, original_image.height, canvasElement);
      d.load_image(original_image);
      d.update()
    }
  })

</script>

<main>
  <div id="title-card">
    <h1>HALFT0NE</h1>
    <p>Free app for easy dithering & creation of glitchy effects! </p>
  </div>
  <span id="preset-select">
    <h3>Select Preset:</h3>
    <select bind:value={preset_selected} on:change={() => {
      console.log(preset_selected)
      if (preset_selected == -1) {
        custom_preset = true;
      } else {
        custom_preset = false;
        load_preset(presets[preset_selected])
      }
    }}>
      <option value=-1>Custom</option>
      {#each presets as preset, i}
        <option value={i}>{preset.settings.name}</option>
      {/each}
    </select>
  </span>
  <span id="preset-editor">
  {#if custom_preset == true}
    <span id="matrix-input">
      {#if d.dither_mode == DitherMode.Diffusion}
        <table id="diffusion-mat">
          <tbody id="diff-tbody">
            {#each d.diffusion_mat as row, i}
              <tr>
              {#each row as cell, j}
                {#if i*(d.diffusion_mat_size*2+1)+j < Math.floor((d.diffusion_mat_size*2+1)**2/2)}
                  <td>_</td>
                {:else if i*(d.diffusion_mat_size*2+1)+j == Math.floor((d.diffusion_mat_size*2+1)**2/2)}
                  <td>*</td>
                {:else}
                  <td>
                    <input type="text" value={d.diffusion_mat[i][j]} on:input={(e) => {d.diffusion_mat[i][j] = e.target!.value; d.update()}}/>
                  </td>
                {/if}
              {/each}
              </tr>
            {/each}
          </tbody>
        </table>
        <span id="diffusion-mat-buttons">
          <button id="increase-size-button" on:click={()=>{update_diff_mat(d.diffusion_mat_size+1)}}>+</button>
          <button id="decrease-size-button" on:click={()=>{update_diff_mat(d.diffusion_mat_size-1)}}>-</button>
        </span>
      {/if}

      {#if d.dither_mode == DitherMode.Ordered}
        <table id="threshold-mat">
          <tbody id="threshold-tbody">
            {#each d.threshold_mat as row}
              <tr>
                {#each row as cell}
                  <td>
                    <input type="text" value={cell} on:input={(e) => {cell = e.target!.value; d.update()}}/>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      </span>

      <div id="activation">
        <p>Activation Function:</p>
        <p>(x: number) => number</p>
        <textarea id="activation-input" bind:value={activation_input} on:input={update_activation} on:keydown={(e) => {if(e.key == 'Tab') {e.preventDefault()}}}></textarea>
        <p style="display: none; color: red;" id="compilation-error-message">function compilation error</p>
      </div>

      <div id="quantization">
        <p>Quantization Function:</p>
        <p>(c: [number, number, number]) => [number, number, number]</p>
        <textarea id="quantization-input" tabindex="-1" bind:value={quantization_input} on:input={update_quantization} on:keydown={(e) => {if(e.key == 'Tab') {e.preventDefault()}}}></textarea>
        <p style="display: none; color: red;" id="quantization-error-message">function compilation error</p>
      </div>

      <div id="selection">
        <p>Dithering Method:</p>
        <select id="select-method" on:input={(e) => {
          switch(e.target!.value) {
            case 'diffusion':
              d.dither_mode = DitherMode.Diffusion
              break;
            case 'ordered':
              d.dither_mode = DitherMode.Ordered
              break;
            case 'function':
              d.dither_mode = DitherMode.Function
              break;
          }
          d.update();
        }}>
          <option value="diffusion">Error Diffusion</option>
          <option value="ordered">Ordered</option>
          <option value="function">Function</option>
        </select>
      </div>
  {:else}
    <span id="slider-editor">
      {#each d.parameters as slider}
        <p>{slider.alias}</p>
        <input type="number"                                on:change={()=>{d.update()}} bind:value={slider.value}/>
        <input type="range" min={slider.min} max={slider.max} step={slider.step} on:change={()=>{d.update()}} bind:value={slider.value}/>
      {/each}
    </span>
  {/if}
  </span>
  
  <span id="image-display">
    <div id="image-settings">
      <input id="file-input" type="file" bind:files={file_input} on:change={upload_image} multiple accept="image/png image/jpeg">
      {#if file_input}
        <span id="file-scan">
          <button on:click = {
            () => { if (file_selected > 0) file_selected--; load_image(); img_src = (file_input && images[file_selected] ? images[file_selected].src : ''); }
          }>{'<'}</button>
          <input type="text" style="width: 3em;" bind:value={file_selected}/>
          <button on:click = {
            () => { if (file_selected < file_input.length-1) file_selected++; load_image(); img_src = (file_input && images[file_selected] ? images[file_selected].src : ''); }
          }>{'>'}</button>
        </span>
        <button on:click={save_image}>Download image</button>
        <button on:click={save_gif}>Download all (GIF)</button>
      {/if}
    </div>
    <img id="original-image" src={img_src} alt="Original Image" />
    <canvas id = "dither-canvas" bind:this={canvasElement}></canvas>
  </span>
</main>

<style>
  #title-card {
    width: 100%;
    background-color: #082626;
    align-items: center;
    padding-top: 1em;
    padding-bottom: 1em;
  }

  #diffusion-mat {
    margin: 3px;
  }

  #diffusion-mat-buttons {
    width: 3em;
  }

  #diffusion-mat-buttons button {
    width: 3em;
    height: 3em;
  }

  table {
    border:solid 3px aliceblue;
  }

  td {
    border: solid 3px aliceblue;
    font-size: 1em;
    text-align: center;
  }

  td input {
    margin: auto;
    color: aliceblue;
    background-color: #072323;
    border: none;
    width: 2em;
    height: 2em;
  }

  #preset-editor {
    display: flex;
    background-color: #072323;
    flex-direction: row;
  }

  #slider-input {
    width: 20em;
  }

  #matrix-input {
    border: solid 3px aliceblue;
    margin: 3px;
  }

  #file-input {
    width: 9em;
  }

  #activation {
    border: solid 3px aliceblue;
    margin: 3px;
    padding-left: 1em;
    padding-right: 1em;
    text-align: center;
  }

  #quantization-input {
    width: 90%;
    height: 10em;
    resize: none;
  }

  #activation-input {
    width: 90%;
    height: 10em;
    resize: none;
  }

  #quantization {
    border: solid 3px aliceblue;
    margin: 3px;
    padding-left: 1em;
    padding-right: 1em;
    text-align: center;
  }

  #selection {
    border: solid 3px aliceblue;
    margin: 3px;
    padding-left: 1em;
    padding-right: 1em;
  }

  #dither-canvas {
    image-rendering: pixelated;
  }

  #quantization input {
    width: 100%;
  }

  #original-image {
    max-width: 45vw;
  }

  #dither-canvas {
    max-width: 45vw;
  }

  #image-display {
    margin: 0;
    display: block;
    display: flex;
    flex-direction: row;
    width: 100%;
  }

  #image-settings {
    border: solid 3px aliceblue;
    padding: 1em;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1em;
  }

  #file-scan {
    display: flex;
    flex-direction: row;
    gap: 0.5em;
  }
</style>
