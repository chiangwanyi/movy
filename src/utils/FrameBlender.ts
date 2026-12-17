export default class FrameBlender {
  private width: number;

  private height: number;

  private samples: number;

  private canvas: HTMLCanvasElement;

  private ctx: CanvasRenderingContext2D;

  private accum: Float32Array;

  private imageData: ImageData;

  constructor(width: number, height: number, samples: number) {
    this.width = width;
    this.height = height;
    this.samples = samples;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.accum = new Float32Array(width * height * 3);
    this.imageData = this.ctx.createImageData(width, height);
    this.imageData.data.fill(255);
  }

  accumulate(source: HTMLCanvasElement) {
    this.ctx.drawImage(source, 0, 0, this.width, this.height);
    const { data } = this.ctx.getImageData(0, 0, this.width, this.height);
    const accum = this.accum;
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      accum[j] += data[i];
      accum[j + 1] += data[i + 1];
      accum[j + 2] += data[i + 2];
    }
  }

  average(): HTMLCanvasElement {
    const { data } = this.imageData;
    const accum = this.accum;
    const scale = 1 / this.samples;
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      data[i] = accum[j] * scale;
      data[i + 1] = accum[j + 1] * scale;
      data[i + 2] = accum[j + 2] * scale;
      data[i + 3] = 255;
      accum[j] = 0;
      accum[j + 1] = 0;
      accum[j + 2] = 0;
    }
    this.ctx.putImageData(this.imageData, 0, 0);
    return this.canvas;
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) {
      return;
    }
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.accum = new Float32Array(width * height * 3);
    this.imageData = this.ctx.createImageData(width, height);
    this.imageData.data.fill(255);
  }
}