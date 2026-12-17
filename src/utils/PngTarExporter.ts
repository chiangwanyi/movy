import TarWriter from './tar';

export default class PngTarExporter {
  private tar = new TarWriter();

  private frameCount = 0;

  async addFrame(canvas: HTMLCanvasElement): Promise<void> {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Failed to encode PNG frame.'));
        }
      }, 'image/png');
    });
    const data = new Uint8Array(await blob.arrayBuffer());
    const filename = `${String(this.frameCount).padStart(7, '0')}.png`;
    this.tar.addFile(filename, data);
    this.frameCount += 1;
  }

  async finish(): Promise<Blob> {
    return this.tar.finish();
  }
}