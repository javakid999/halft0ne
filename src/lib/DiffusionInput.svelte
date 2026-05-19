<script lang="ts">
    export let v: number[][];
    export let i: number, j: number;
    export let update;
</script>

<input id="diffusion-input" type="text" value={v[i][j]} on:input={(e)=>{v[i][j] = e.target!.value; update()}}/>

<style>
    #diffusion-input {
        margin: auto;
        color: aliceblue;
        background-color: #072323;
        border: none;
        width: 2em;
        height: 2em;
    }
</style>