import qrcode from "qrcode-generator";

export const TAMANHO_QR = 2048;

export function criarQrConvite(url) {
  const qr = qrcode(0, "Q");
  qr.addData(url);
  qr.make();

  // Módulos em pixels inteiros e margem branca de pelo menos quatro módulos.
  const n = qr.getModuleCount();
  const passo = Math.floor(TAMANHO_QR / (n + 8));
  const margem = Math.floor((TAMANHO_QR - n * passo) / 2);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TAMANHO_QR;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, TAMANHO_QR, TAMANHO_QR);
  ctx.fillStyle = "#000";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) ctx.fillRect(margem + x * passo, margem + y * passo, passo, passo);
    }
  }
  return canvas.toDataURL("image/png");
}
