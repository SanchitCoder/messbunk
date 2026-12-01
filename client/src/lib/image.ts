/** Resize an image file to ≤1280px on its longest side and return raw JPEG base64 (no data: prefix). */
export async function fileToResizedBase64(file: File, maxSide = 1280, quality = 0.82): Promise<{ base64: string; previewUrl: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image. Try a JPG or PNG photo.'));
      el.src = bitmapUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { base64: dataUrl.split(',')[1] ?? '', previewUrl: dataUrl };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/** Draws a fake mess menu chart so the demo works without a real photo (and gives real OCR something to read). */
export function makeSampleMenuImage(kind: 'weekly' | 'today'): { base64: string; previewUrl: string } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.textBaseline = 'middle';
  if (kind === 'weekly') {
    const rows = [
      ['DAY', 'BREAKFAST', 'LUNCH', 'DINNER'],
      ['Monday', 'Poha, Tea', 'Rajma, Rice, Roti', 'Lauki, Dal Tadka, Jeera Rice, Roti'],
      ['Tuesday', 'Aloo Paratha, Curd', 'Kadhi, Rice, Roti', 'Chole, Jeera Rice, Roti, Salad'],
      ['Wednesday', 'Idli, Sambar', 'Dal Fry, Mix Veg, Rice', 'Aloo Gobhi, Dal Tadka, Rice, Roti'],
      ['Thursday', 'Bread Omelette, Tea', 'Aloo Matar, Rice, Roti', 'Paneer Butter Masala, Rice, Naan, Gulab Jamun'],
      ['Friday', 'Upma, Banana', 'Chole, Rice, Roti', 'Lauki, Dal Tadka, Jeera Rice, Roti'],
      ['Saturday', 'Poori, Aloo Sabzi', 'Paneer Masala, Jeera Rice', 'Veg Biryani, Raita, Roti, Kheer'],
      ['Sunday', 'Chole Kulche, Lassi', 'Veg Pulao, Raita, Papad', 'Kadhi Pakoda, Rice, Roti, Papad'],
    ];
    canvas.width = 1400;
    canvas.height = 560;
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, 1400, 560);
    ctx.fillStyle = '#1C1410';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('SAMPLE · HOSTEL MESS WEEKLY MENU', 24, 30);
    const cols = [24, 190, 470, 790];
    rows.forEach((r, i) => {
      const y = 80 + i * 56;
      ctx.fillStyle = i === 0 ? '#FC8019' : i % 2 ? '#FFF1E2' : '#FFFDF8';
      ctx.fillRect(16, y - 26, 1368, 52);
      ctx.fillStyle = i === 0 ? '#fff' : '#1C1410';
      ctx.font = i === 0 ? 'bold 22px sans-serif' : '21px sans-serif';
      r.forEach((c, j) => ctx.fillText(c, cols[j], y));
    });
    ctx.strokeStyle = '#1C1410';
    ctx.lineWidth = 2;
    for (const x of [172, 452, 772]) {
      ctx.beginPath();
      ctx.moveTo(x, 54);
      ctx.lineTo(x, 506);
      ctx.stroke();
    }
  } else {
    canvas.width = 900;
    canvas.height = 520;
    ctx.fillStyle = '#1F3A2E';
    ctx.fillRect(0, 0, 900, 520);
    ctx.fillStyle = '#F5F0E1';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('TODAY’S DINNER', 60, 80);
    ctx.font = '36px sans-serif';
    ['Lauki', 'Dal', 'Rice', 'Roti'].forEach((d, i) => ctx.fillText(`• ${d}`, 90, 170 + i * 70));
    ctx.font = '22px sans-serif';
    ctx.fillText('(sample board — menu changed today)', 60, 480);
  }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return { base64: dataUrl.split(',')[1] ?? '', previewUrl: dataUrl };
}
