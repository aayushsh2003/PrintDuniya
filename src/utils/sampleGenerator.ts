/**
 * Generates realistic tilted sample ID card (Front + Back) and document photos
 * entirely offline on HTML5 Canvas so shop operators can test auto-corner detection,
 * shadow cleanup, and ID up-and-down stacking immediately without internet.
 */
async function renderTiltedCardBlob(
  title: string,
  subtitle: string,
  fields: Array<[string, string]>,
  angleDeg: number,
  isBack: boolean
): Promise<Blob> {
  const w = 1080;
  const h = 760;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Simulate dim wooden shop desk with subtle lighting gradient (shadow test)
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#5C4D42');
  bgGrad.addColorStop(0.55, '#463A32');
  bgGrad.addColorStop(1, '#332923');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((angleDeg * Math.PI) / 180);

  const cw = 720;
  const ch = 454;
  const x0 = -cw / 2;
  const y0 = -ch / 2;

  // Paper/card shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(x0 + 10, y0 + 12, cw, ch);

  // Off-white paper card surface with mild uneven lighting
  const cardGrad = ctx.createLinearGradient(x0, y0, x0 + cw, y0 + ch);
  cardGrad.addColorStop(0, '#EBE9E2');
  cardGrad.addColorStop(1, '#D6D2C7');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(x0, y0, cw, ch);

  // Top header stripe
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(x0, y0, cw, 62);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, x0 + 28, y0 + 40);

  ctx.fillStyle = '#334155';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(subtitle, x0 + 28, y0 + 96);

  if (!isBack) {
    // Portrait box
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x0 + 28, y0 + 122, 148, 184);
    ctx.fillStyle = '#64748B';
    ctx.beginPath();
    ctx.arc(x0 + 102, y0 + 188, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + 102, y0 + 286, 56, Math.PI, 0);
    ctx.fill();

    // Text fields
    let fy = y0 + 148;
    for (const [k, v] of fields) {
      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px sans-serif';
      ctx.fillText(k, x0 + 206, fy);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(v, x0 + 206, fy + 26);
      fy += 66;
    }
  } else {
    let fy = y0 + 148;
    for (const [k, v] of fields) {
      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px sans-serif';
      ctx.fillText(k, x0 + 28, fy);
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 21px sans-serif';
      ctx.fillText(v, x0 + 28, fy + 26);
      fy += 64;
    }
    // Barcode / QR graphic placeholder on back
    ctx.fillStyle = '#0F172A';
    for (let bx = 0; bx < 280; bx += 8) {
      const bw = bx % 16 === 0 ? 5 : 2;
      ctx.fillRect(x0 + 28 + bx, y0 + 365, bw, 46);
    }
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.9)
  );
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

export async function generateSampleIdPair(): Promise<Array<{ name: string; blob: Blob }>> {
  const front = await renderTiltedCardBlob(
    'NATIONAL IDENTITY CARD',
    'FRONT SIDE · CITIZEN RECORD',
    [
      ['FULL NAME', 'RAHUL VERMA'],
      ['DATE OF BIRTH', '14 / 08 / 1994'],
      ['ID NUMBER', '4829 1044 7721'],
    ],
    -4.5,
    false
  );

  const back = await renderTiltedCardBlob(
    'NATIONAL IDENTITY CARD',
    'BACK SIDE · ADDRESS & VERIFICATION',
    [
      ['RESIDENTIAL ADDRESS', '42 STATION ROAD, SECTOR 4, LUCKNOW - 226001'],
      ['ISSUED BY', 'REGIONAL VERIFICATION AUTHORITY'],
      ['VALIDITY', 'PERMANENT RECORD · DO NOT LAMINATE OVER SEAL'],
    ],
    3.8,
    true
  );

  return [
    { name: 'WA_Sample_ID_Front.jpg', blob: front },
    { name: 'WA_Sample_ID_Back.jpg', blob: back },
  ];
}
