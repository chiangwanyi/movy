import { Color } from "three";

// three r152+ 默认启用 ColorManagement：`new Color(color)` 已把 sRGB 输入转换到
// 线性工作空间，这里不能再手动 convertSRGBToLinear()（否则会双重 gamma，颜色变暗）。
export function toThreeColor(color?: string | number): Color {
  return color === undefined ? new Color(0xffffff) : new Color(color);
}
